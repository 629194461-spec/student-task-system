import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { completeLegacyReading } from '../reading-auto-complete.mjs';

function fixture(t) {
  const dataDir = mkdtempSync(join(tmpdir(), 'reading-conversion-'));
  const db = new DatabaseSync(join(dataDir, 'learning-planet.db'));
  t.after(() => { db.close(); rmSync(dataDir, { recursive: true, force: true }); });
  db.exec(`CREATE TABLE reading_books(id INTEGER PRIMARY KEY,title TEXT,total_pages INTEGER);
    CREATE TABLE reading_plans(id INTEGER PRIMARY KEY,book_id INTEGER,needs_review INTEGER,current_page INTEGER,status TEXT,stars INTEGER,updated_at TEXT);
    CREATE TABLE reading_checkins(id INTEGER PRIMARY KEY,plan_id INTEGER,student_id INTEGER,checkin_date TEXT,end_page INTEGER,status TEXT,awarded_stars INTEGER,reviewed_at TEXT,reviewed_by INTEGER,updated_at TEXT,submitted_active_pet_id INTEGER,pet_business_date TEXT);
    CREATE TABLE rewards(id INTEGER PRIMARY KEY,student_id INTEGER,task_id INTEGER,reading_checkin_id INTEGER,stars INTEGER,message TEXT,created_at TEXT);
    CREATE TABLE pet_pending_events(event_id TEXT PRIMARY KEY,event_type TEXT,source_id TEXT,student_id INTEGER,pet_id INTEGER,business_date TEXT,payload TEXT,created_at TEXT,status TEXT DEFAULT 'pending');
    INSERT INTO reading_books VALUES(1,'阅读测试书',20);
    INSERT INTO reading_plans VALUES(1,1,1,10,'active',2,'old'),(2,1,1,20,'archived',3,'old'),(3,1,1,0,'active',1,'old');
    INSERT INTO reading_checkins VALUES
      (1,1,1,'2026-11-28',8,'pending_review',NULL,NULL,NULL,'old',7,'2026-11-28'),
      (2,1,1,'2026-11-30',14,'pending_review',NULL,NULL,NULL,'old',7,'2026-11-30'),
      (3,1,1,'2026-11-29',10,'completed',2,'old',1,'old',7,'2026-11-29'),
      (4,2,1,'2026-11-27',15,'pending_review',NULL,NULL,NULL,'old',NULL,NULL),
      (5,3,1,'2026-11-26',20,'pending_review',NULL,NULL,NULL,'old',7,'2026-11-26'),
      (6,3,1,'2026-11-25',4,'needs_more',NULL,'old',1,'old',7,'2026-11-25');
    INSERT INTO rewards VALUES(1,1,NULL,2,2,'existing','old'),(2,1,NULL,3,2,'existing','old');`);
  const events = [];
  const publishPetEvent = event => {
    events.push(event);
    db.prepare("UPDATE pet_pending_events SET status='done' WHERE source_id=?").run(event.sourceId);
  };
  return { db, dataDir, events, publishPetEvent, timestamp: '2026-12-01T02:00:00.000Z' };
}

test('reading conversion backs up records, preserves pages, and awards each check-in once', t => {
  const f = fixture(t);
  const result = completeLegacyReading(f.db, f);
  assert.equal(result.completedCount, 4);
  assert.equal(result.planCount, 3);
  const backup = new DatabaseSync(result.backupPath, { readOnly: true });
  assert.equal(backup.prepare("SELECT COUNT(*) n FROM reading_checkins WHERE status='pending_review'").get().n, 4);
  backup.close();
  assert.equal(f.db.prepare('SELECT current_page FROM reading_plans WHERE id=1').get().current_page, 14);
  assert.equal(f.db.prepare('SELECT current_page FROM reading_plans WHERE id=2').get().current_page, 20);
  assert.equal(f.db.prepare('SELECT status FROM reading_plans WHERE id=2').get().status, 'archived');
  assert.equal(f.db.prepare('SELECT status FROM reading_plans WHERE id=3').get().status, 'awaiting_confirmation');
  assert.equal(f.db.prepare('SELECT status FROM reading_checkins WHERE id=6').get().status, 'needs_more');
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM reading_plans WHERE needs_review<>0').get().n, 0);
  assert.equal(f.db.prepare('SELECT SUM(stars) n FROM rewards').get().n, 10);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM rewards WHERE reading_checkin_id=2').get().n, 1);
  assert.equal(f.events.length, 4);
  assert.equal(f.events.find(event => event.sourceId === '1').businessDate, '2026-11-28');
  assert.equal(f.events.find(event => event.sourceId === '1').petId, 7);
  assert.equal(completeLegacyReading(f.db, f).completedCount, 0);
  assert.equal(f.events.length, 4);
  assert.equal(f.db.prepare('SELECT SUM(stars) n FROM rewards').get().n, 10);
  assert.equal(readdirSync(join(f.dataDir, 'backups')).length, 1);
});

test('reading conversion rolls back progress and status when a reward write fails', t => {
  const f = fixture(t);
  f.db.exec("CREATE TRIGGER fail_reward BEFORE INSERT ON rewards BEGIN SELECT RAISE(ABORT,'reward failed'); END;");
  assert.throws(() => completeLegacyReading(f.db, f), /reward failed/);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM reading_checkins WHERE status='pending_review'").get().n, 4);
  assert.equal(f.db.prepare('SELECT current_page FROM reading_plans WHERE id=1').get().current_page, 10);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM reading_plans WHERE needs_review=1').get().n, 3);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM pet_pending_events').get().n, 0);
});

test('reading conversion recovers queued pet awards after a restart without duplicating stars', t => {
  const f = fixture(t);
  assert.throws(() => completeLegacyReading(f.db, { ...f, publishPetEvent: () => { throw new Error('interrupted'); } }), /interrupted/);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM reading_checkins WHERE status='pending_review'").get().n, 0);
  assert.equal(f.db.prepare('SELECT SUM(stars) n FROM rewards').get().n, 10);
  assert.equal(completeLegacyReading(f.db, f).completedCount, 0);
  assert.equal(f.events.length, 4);
  assert.equal(f.db.prepare('SELECT SUM(stars) n FROM rewards').get().n, 10);
});
