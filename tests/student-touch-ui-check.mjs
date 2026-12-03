import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = await mkdtemp(join(tmpdir(), 'student-touch-test-'));
const port = process.env.TEST_PORT || '4198';
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.mjs'], { cwd: resolve(import.meta.dirname, '..'), env: { ...process.env, DATA_DIR: dir, HOST: '127.0.0.1', PORT: port, NODE_ENV: 'test' }, stdio: 'inherit' });
let browser;
async function request(path, body, cookie) {
  const r = await fetch(base + path, { headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
  const data = r.status === 204 ? {} : await r.json(); assert.ok(r.ok, `${path}: ${JSON.stringify(data)}`);
  return { data, cookie: r.headers.get('set-cookie')?.split(';')[0] };
}
const feedbackImage = { name: 'task-feedback.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') };
const shiftDate = (date, days) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const answer = svg => [...svg.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map(m => m[1]).join('');
try {
  let ready = false;
  for (let i = 0; i < 80; i++) { try { await fetch(base + '/student'); ready = true; break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  assert.ok(ready, 'isolated server started');
  const captcha = (await request('/api/auth/captcha')).data;
  const admin = (await request('/api/auth/login', { username: 'admin', password: 'admin@2026', role: 'parent', captchaId: captcha.id, captcha: answer(captcha.svg) })).cookie;
  const student = (await request('/api/parent/students', { displayName: '小禾', username: 'touch_student', password: 'Student2026A', avatar: 'data:image/png;base64,' + feedbackImage.buffer.toString('base64'), grade: '三年级', parentIds: [] }, admin)).data.student;
  const today = (await request('/api/parent/dashboard', undefined, admin)).data.period.today;
  const categoryId = (await request('/api/parent/categories', undefined, admin)).data.categories[0].id;
  await request('/api/parent/tasks', { studentIds: [student.id], title: '读一首春天的诗', detail: '大声朗读两遍，找一找你最喜欢的句子。', categoryId, duration: 15, stars: 3, feedbackType: 'photo', needsReview: true, startDate: today, endDate: today, resources: [{ name: '朗读参考.png', data: 'data:image/png;base64,' + feedbackImage.buffer.toString('base64') }, { name: '任务说明.txt', data: 'data:text/plain;base64,5rWL6K+V' }] }, admin);
  await request('/api/parent/tasks', { studentIds: [student.id], title: '整理书包', detail: '按明天的课表整理课本和文具。', categoryId, duration: 5, stars: 1, feedbackType: 'none', needsReview: false, startDate: today, endDate: today }, admin);
  const book = (await request('/api/parent/reading/books', { title: '小王子', author: '安托万·德·圣埃克苏佩里', totalPages: 100, coverData: 'data:image/png;base64,' + feedbackImage.buffer.toString('base64') }, admin)).data.book;
  await request('/api/parent/reading/plans', { bookId: book.id, studentIds: [student.id], startDate: shiftDate(today, -3), startPage: 1, targetPages: 10, frequency: 'daily', stars: 2, feedbackType: 'photo', needsReview: true }, admin);
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const context = await browser.newContext({ viewport: { width: 1024, height: 900 }, hasTouch: true });
  const page = await context.newPage();
  async function chooseReadingDate(date) {
    await page.locator('#reading-date').click();
    const calendar = page.locator('#date-calendar');
    await calendar.locator('.calendar-day').first().waitFor();
    await expectCalendar();
    const visibleMonth = (await calendar.locator('.calendar-day').first().getAttribute('data-calendar-date')).slice(0, 7);
    if (date.slice(0, 7) < visibleMonth) await calendar.getByRole('button', { name: '上个月', exact: true }).click();
    else if (date.slice(0, 7) > visibleMonth) await calendar.getByRole('button', { name: '下个月', exact: true }).click();
    assert.ok(await calendar.locator('.calendar-day:not(:disabled)').evaluateAll((els, bounds) => els.every(el => el.dataset.calendarDate >= bounds[0] && el.dataset.calendarDate <= bounds[1]), [shiftDate(today, -3), today]));
    await calendar.locator(`.calendar-day[data-calendar-date="${date}"]`).click();
    await page.waitForFunction(() => !document.querySelector('#date-calendar').open);
    await page.waitForFunction(date => document.querySelector('#reading-date')?.textContent.includes(date.replaceAll('-', '/')), date);
  }
  async function expectCalendar() {
    await page.waitForFunction(() => {
      const d = document.querySelector('#date-calendar'); const r = d.getBoundingClientRect();
      return d.open && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height < innerHeight;
    });
    assert.ok(await page.locator('#date-calendar').evaluate(el => el.scrollWidth <= el.clientWidth), 'floating calendar fits viewport');
  }
  async function expectDrawer() {
    await page.waitForFunction(() => {
      const d = document.querySelector('#detail'); const r = d.getBoundingClientRect();
      return d.open && Math.abs(r.right - innerWidth) < 1 && Math.abs(r.top) < 1;
    });
    assert.ok(await page.locator('#detail').evaluate(el => el.scrollWidth <= el.clientWidth), 'drawer fits viewport');
    assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).overflow), 'hidden', 'background scroll locked');
  }
  const errors = []; page.on('pageerror', err => errors.push(err.message));
  await page.goto(base + '/student');
  await page.waitForFunction(() => document.querySelector('#captcha-image')?.src.startsWith('data:'));
  for (const [width, height] of [[1024, 768], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `login fits ${width}px`);
    await page.screenshot({ path: `/tmp/student-login-blue-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.screenshot({ path: '/tmp/student-touch-login.png', fullPage: true });
  await page.locator('#username').fill('touch_student'); await page.locator('#password').fill('Student2026A');
  await page.getByRole('button', { name: '显示密码', exact: true }).click();
  assert.equal(await page.locator('#password').getAttribute('type'), 'text');
  await page.getByRole('button', { name: '隐藏密码', exact: true }).click();
  assert.equal(await page.locator('#password').getAttribute('type'), 'password');
  const svg = decodeURIComponent((await page.locator('#captcha-image').getAttribute('src')).split(',').slice(1).join(','));
  await page.locator('#captcha').fill(answer(svg)); await page.locator('#login-form button[type=submit]').click();
  await page.locator('.home-grid').waitFor();
  if (await page.locator('#detail[open]').count()) await page.locator('[data-action=close]').click();
  assert.equal(await page.locator('.home-card').count(), 4);
  assert.equal(await page.locator('.nav [aria-current=page]').getAttribute('data-page'), 'home');
  await page.evaluate(()=>{window.retainedNav=document.querySelector('.nav');window.retainedNavButton=document.querySelector('[data-page=tasks]');window.retainedNavIcon=document.querySelector('.nav svg');});
  await page.getByText('萌宠暂未开启', { exact: true }).waitFor();
  const enablePet = await fetch(`${base}/api/parent/students/${student.id}/pet-settings`, { method: 'PUT', headers: { 'content-type': 'application/json', cookie: admin }, body: JSON.stringify({ enabled: true, dailyMinutes: 10 }) });
  assert.ok(enablePet.ok);
  await page.locator('[data-page=home]').click(); await page.getByText('还没有领养萌宠', { exact: true }).waitFor();
  const adoption = await page.request.post(base + '/api/student/pets/adopt', { data: { speciesCode: 'star_ring_bunny', nickname: '小星' } });
  assert.ok(adoption.ok());
  await page.locator('[data-page=home]').click(); await page.locator('.home-pet-portrait img').waitFor();
  await page.waitForFunction(() => { const img = document.querySelector('.profile .avatar img'); return img?.complete && img.naturalWidth > 0; });
  for (const [width, height] of [[1024, 650], [1180, 700], [768, 900]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.locator('.topbar').evaluate(el => el.getBoundingClientRect().height <= 76), 'compact top navigation');
    assert.ok(await page.locator('.home-grid').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight), `all home cards visible at ${width}x${height}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'home has no horizontal overflow');
    await page.screenshot({ path: `/tmp/student-home-compact-${width}.png`, fullPage: true });
  }
  await page.locator('[data-action=settings]').click(); await expectDrawer();
  assert.ok(await page.locator('#detail .dialog-header').evaluate(el => el.getBoundingClientRect().height <= 66), 'compact drawer heading');
  await page.waitForFunction(() => { const img = document.querySelector('.settings-row .avatar img'); return img?.complete && img.naturalWidth > 0; });
  await page.screenshot({ path: '/tmp/student-settings-compact.png', fullPage: true });
  await page.locator('.profile .avatar img').evaluate(img => img.dispatchEvent(new Event('error')));
  assert.equal(await page.locator('.profile .avatar').innerText(), '小', 'failed avatar falls back to name');
  await page.locator('[data-action=close]').click();
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.locator('[data-home-target=reading]').click(); await page.locator('.reading-heading').waitFor();
  assert.equal(await page.locator('[data-home-target=achievements], [data-page=achievements]').count(), 0);
  assert.equal(await page.locator('.home-heading,.home-reward-total').count(), 0);
  assert.equal(await page.locator('.header-account .header-date').count(), 1);
  await page.locator('[data-page=home]').click(); await page.locator('[data-home-target=tasks]').click(); await page.locator('[data-task]').first().waitFor();
  await page.locator('#task-date span').click(); await expectCalendar();
  assert.equal(await page.locator('#detail').evaluate(el => el.open), false, 'task calendar does not open the detail drawer');
  assert.equal(await page.locator(`.calendar-day[data-calendar-date="${today}"]`).getAttribute('aria-pressed'), 'true');
  for (const width of [390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 }); await expectCalendar();
    assert.ok(await page.locator('.calendar-days').evaluate(el => el.scrollWidth <= el.clientWidth), 'calendar grid fits viewport');
    assert.ok(await page.locator('.calendar-day').first().evaluate(el => { const r = el.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }), 'calendar days have touch-sized targets');
    await page.screenshot({ path: `/tmp/student-touch-calendar-${width}.png`, fullPage: true });
  }
  const priorMonth = new Date(`${today.slice(0, 7)}-01T12:00:00Z`); priorMonth.setUTCMonth(priorMonth.getUTCMonth() - 1);
  const priorFirst = priorMonth.toISOString().slice(0, 10);
  await page.getByRole('button', { name: '上个月', exact: true }).click();
  await page.locator(`[data-calendar-date="${priorFirst}"]`).click();
  await page.waitForFunction(date => document.querySelector('#task-date')?.textContent.includes(date.replaceAll('-', '/')), priorFirst);
  await page.locator('#task-date svg').click(); await expectCalendar();
  await page.mouse.click(5, 5);
  await page.waitForFunction(() => !document.querySelector('#date-calendar').open);
  assert.ok(await page.locator('#task-date').evaluate(el => el === document.activeElement), 'outside click returns focus to date trigger');
  await page.locator('#task-date').click(); await expectCalendar();
  await page.getByRole('button', { name: '选择今天', exact: true }).click();
  await page.locator('[data-task]').first().waitFor();
  const dashboard = await (await page.request.get(base + '/api/student/dashboard')).json();
  const completedTask = dashboard.tasks.find(task => task.title === '整理书包');
  await page.locator(`[data-task="${completedTask.id}"]`).click();
  await page.locator('[data-start-task]').click();
  await page.locator('#task-feedback-note').fill('已经按课表整理好了。');
  await page.locator('[data-submit-task]').click();
  await page.locator('.task-completed').waitFor();
  assert.deepEqual(await page.locator('.task-list h3').allTextContents(), ['读一首春天的诗', '整理书包']);
  assert.equal(await page.locator('.task-description').first().textContent(), '大声朗读两遍，找一找你最喜欢的句子。');
  assert.equal(await page.locator('.task-category').count(), 2);
  assert.equal(await page.locator('.nav button').count(), 4);
  assert.equal(await page.locator('.nav [data-action=settings]').count(), 0);
  await page.screenshot({ path: '/tmp/student-touch-tasks.png', fullPage: true });
  await page.locator('[data-task]').first().click(); await page.locator('#detail').getByText('大声朗读两遍，找一找你最喜欢的句子。').waitFor(); await expectDrawer(); await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  assert.ok(await page.locator('[data-task]').first().evaluate(el => el === document.activeElement), 'closing returns focus to task');
  const poem = dashboard.tasks.find(task => task.title === '读一首春天的诗');
  await page.locator(`[data-task="${poem.id}"]`).click(); await page.locator('[data-start-task]').waitFor();
  await expectDrawer();
  await page.screenshot({ path: '/tmp/student-touch-task-detail.png', fullPage: true });
  assert.equal(await page.locator('.task-list .task-icon').count(), 0);
  assert.equal(await page.locator('.task-category-icon').count(), 2);
  await page.locator('[data-preview-task-resource="0"]').click();
  await page.locator('#task-media-dialog[open] img').waitFor();
  await page.getByRole('button', { name: '关闭预览' }).click();
  assert.ok(await page.locator('#detail').evaluate(el => el.open));
  const download = await page.locator('#detail a[download="任务说明.txt"]').getAttribute('href');
  assert.ok((await page.request.get(base + download)).ok(), 'task attachment downloads');
  // Both clients share content and colors; touch typography is larger.
  const fullPage = await page.context().newPage();
  fullPage.on('pageerror', err => errors.push(err.message));
  await fullPage.goto(base + '/');
  await fullPage.locator(`#today [data-task="${poem.id}"]`).waitFor();
  await fullPage.evaluate(() => document.querySelectorAll('dialog[open]').forEach(el => el.close()));
  await fullPage.locator(`#today [data-task="${poem.id}"] h3`).click();
  await fullPage.locator('#task-detail-dialog [data-start-task]').waitFor();
  assert.equal(await fullPage.locator('#task-detail-dialog .task-component').innerText(), await page.locator('#detail .task-component').innerText());
  const buttonStyle = el => { const style = getComputedStyle(el); return [style.backgroundColor, style.color, style.borderRadius]; };
  assert.deepEqual(await fullPage.locator('#task-detail-dialog [data-start-task]').evaluate(buttonStyle), await page.locator('#detail [data-start-task]').evaluate(buttonStyle));
  await fullPage.locator('#task-detail-dialog [data-start-task]').click();
  await fullPage.locator('#task-dialog #task-feedback-note').waitFor();
  const textareaStyle = el => { const style = getComputedStyle(el); return [style.backgroundColor, style.color, style.borderRadius, style.padding, style.borderColor]; };
  const fullTextareaStyle = await fullPage.locator('#task-feedback-note').evaluate(textareaStyle);
  await fullPage.locator('#task-feedback-note').fill('完整版保存的草稿。');
  await fullPage.locator('#save-draft').click();
  await fullPage.waitForFunction(() => !document.querySelector('#task-dialog').open);
  await fullPage.close();
  await page.locator('[data-action=close]').click();
  await page.locator(`[data-task="${poem.id}"]`).click();
  await page.getByRole('button', { name: '继续任务', exact: true }).click();
  assert.equal(await page.locator('#task-feedback-note').inputValue(), '完整版保存的草稿。');
  assert.deepEqual(await page.locator('#task-feedback-note').evaluate(textareaStyle), fullTextareaStyle, 'feedback input style matches full web client');
  await page.locator('[data-submit-task]').click();
  await page.waitForFunction(() => document.querySelector('#task-submit-error')?.textContent.includes('上传'));
  await page.locator('#task-feedback-file').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
  await page.waitForFunction(() => document.querySelector('#task-submit-error')?.textContent.includes('JPG'));
  await page.locator('#task-feedback-file').setInputFiles(feedbackImage);
  await page.locator('#task-feedback-preview img').waitFor();
  await page.locator('#task-feedback-note').fill('朗读两遍，已圈出喜欢的句子。');
  await page.screenshot({ path: '/tmp/student-touch-task-work.png', fullPage: true });
  for (const [width, height] of [[390, 844], [768, 1024], [1024, 768]]) {
    await page.setViewportSize({ width, height }); await expectDrawer();
    assert.ok(await page.locator('#detail .dialog-body').evaluate(el => el.scrollWidth <= el.clientWidth), 'task controls fit drawer');
    await page.screenshot({ path: `/tmp/student-touch-task-work-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.locator('#save-draft').click(); await page.waitForFunction(() => !document.querySelector('#detail').open);
  await page.locator(`[data-task="${poem.id}"]`).click(); await page.locator('[data-start-task]').click();
  assert.equal(await page.locator('#task-feedback-note').inputValue(), '朗读两遍，已圈出喜欢的句子。');
  await page.locator('#task-feedback-preview img').waitFor();
  await page.locator('[data-submit-task]').click(); await page.waitForFunction(() => !document.querySelector('#detail').open);
  const parentTask = (await request(`/api/parent/tasks/${poem.id}/review`, undefined, admin)).data.task;
  assert.equal(parentTask.status, 'pending_review'); assert.equal(parentTask.feedbackNote, '朗读两遍，已圈出喜欢的句子。'); assert.ok(parentTask.feedbackData);
  await page.locator(`[data-task="${poem.id}"]`).click(); await page.locator('.task-component').waitFor();
  assert.equal(await page.locator('[data-start-task]').count(), 0, 'pending task is read-only');
  await page.locator('[data-action=close]').click();
  await request(`/api/parent/tasks/${poem.id}/review`, { action: 'needs_more', message: '请再读一遍。' }, admin);
  await page.locator(`[data-task="${poem.id}"]`).click(); await page.getByRole('button', { name: '补充反馈', exact: true }).click();
  await page.locator('#task-feedback-preview img').waitFor();
  await page.locator('#task-feedback-note').fill('补读一遍。');
  await page.getByRole('button', { name: '确认补充', exact: true }).click(); await page.waitForFunction(() => !document.querySelector('#detail').open);
  await request(`/api/parent/tasks/${poem.id}/review`, { action: 'approve', message: '已完成。' }, admin);
  await page.locator(`[data-task="${poem.id}"]`).click(); await page.locator('.task-component').waitFor();
  assert.equal(await page.locator('[data-start-task]').count(), 0, 'completed task is read-only');
  await page.locator('[data-action=close]').click();
  await page.locator('[data-page=reading]').click(); await page.locator('[data-checkin]').waitFor();
  assert.equal(await page.locator('#content .hero, #reading-date').count(), 0);
  assert.equal(await page.locator('.reading-grid > :first-child').getAttribute('id'), 'reading-month-card');
  await page.locator('[data-action=completed-books]').click(); await expectDrawer();
  assert.equal(await page.locator('#detail .empty h3').textContent(), '暂无已读书籍');
  await page.locator('[data-action=close]').click();
  await page.screenshot({ path: '/tmp/student-touch-reading.png', fullPage: true });
  await page.locator('[data-checkin]').click(); await expectDrawer();
  assert.equal(await page.locator('#end-page').getAttribute('placeholder'), '可填写 1–100 页');
  assert.equal(await page.locator('#reading-page-hint').count(), 0);
  assert.equal(await page.locator('.reading-page-plan strong').textContent(), '第 1–10 页');
  assert.equal(await page.locator('.reading-book-summary progress').getAttribute('value'), '0');
  assert.ok(await page.locator('.reading-book-summary img').evaluate(img => img.complete && img.naturalWidth > 0));
  for (const width of [390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 }); await expectDrawer();
    assert.ok(await page.locator('#detail .dialog-body').evaluate(el => el.scrollWidth <= el.clientWidth), 'reading form fits viewport');
    await page.screenshot({ path: `/tmp/student-touch-reading-form-${width}.png`, fullPage: true });
  }
  await page.screenshot({ path: '/tmp/student-touch-checkin-drawer.png', fullPage: true });
  await page.locator('#end-page').fill('10'); await page.locator('#reflection').fill('我喜欢小王子的好奇心。');
  await page.locator('#checkin-form button[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('#checkin-form .form-error')?.textContent.includes('上传'));
  await page.locator('#feedback').setInputFiles({ name: 'reading.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') });
  await page.locator('#reading-feedback-preview img').waitFor();
  await page.locator('#reading-date').click(); await expectCalendar();
  await page.screenshot({ path: '/tmp/student-touch-reading-calendar.png', fullPage: true });
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#date-calendar').open);
  assert.equal(await page.locator('#reflection').inputValue(), '我喜欢小王子的好奇心。');
  await chooseReadingDate(shiftDate(today, -3));
  assert.equal(await page.locator('#reflection').inputValue(), '', 'new date does not reuse another date draft');
  await page.locator('#reflection').fill('三天前的阅读记录。');
  await chooseReadingDate(today);
  assert.equal(await page.locator('#reflection').inputValue(), '我喜欢小王子的好奇心。');
  await page.locator('#reading-feedback-preview img').waitFor();
  await page.locator('#checkin-form button[type=submit]').click(); await page.waitForFunction(() => !document.querySelector('#detail').open);
  await page.locator('.reading-checkin-count').waitFor();
  const checks = (await request('/api/parent/reading/checkins?status=completed', undefined, admin)).data.checkins;
  assert.equal(checks.length, 1); assert.equal(checks[0].endPage, 10);
  assert.equal(checks[0].needsReview, false);
  assert.equal(await page.getByRole('button', { name: '有打卡待审核' }).count(), 0);
  assert.equal(await page.locator('.reading-book-card progress').getAttribute('value'), '10');
  const rangeEnd = new Date(`${today}T12:00:00Z`); rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 2);
  await request('/api/parent/tasks', { studentIds: [student.id], title: '每周整理', detail: '整理本周学习资料。', categoryId, duration: 10, stars: 2, feedbackType: 'none', needsReview: true, scheduleType: 'range', startDate: today, endDate: rangeEnd.toISOString().slice(0, 10) }, admin);
  await page.locator('[data-page=home]').click(); await page.locator('.home-pet-portrait img').waitFor();
  assert.equal(await page.locator('.home-task-total strong').innerText(), '2 / 3', 'range task counted once for the week');
  assert.deepEqual(await page.locator('.home-reading-stats dt').allTextContents(), ['本月打卡', '累计打卡', '在读', '已读']);
  assert.deepEqual(await page.locator('.home-reading-stats strong').allTextContents(), ['1', '1', '1', '0']);
  assert.deepEqual(await page.locator('.home-rewards strong').allTextContents(), ['0', '0', '6']);
  assert.equal(await page.locator('.home-pet-level').textContent(), 'Lv.1');
  assert.equal(await page.locator('.home-pet-copy h3').textContent(), '小星');
  assert.ok(await page.locator('.home-pet-portrait img').evaluate(el => el.complete && el.naturalWidth > 0));
  await page.locator('#notice').waitFor({ state: 'hidden' });
  for (const [width, height] of [[1024, 768], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `home fits ${width}px`);
    await page.screenshot({ path: `/tmp/student-touch-home-${width}.png`, fullPage: width !== 1024 });
    assert.equal(await page.locator('.topbar').count(), 1);
    assert.ok(await page.locator('.topbar').evaluate(el => el.getBoundingClientRect().bottom < 150), 'header stays at top');
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.locator('[data-action=settings]').click(); await page.locator('#large-text').check();
  assert.ok(await page.locator('html').evaluate(el => el.classList.contains('large-text')));
  await page.locator('[data-action=password]').click(); await page.locator('#current-password').fill('Student2026A'); await page.locator('#new-password').fill('Student2026B'); await page.locator('#confirm-password').fill('Student2026B'); await page.locator('#password-form button[type=submit]').click(); await page.locator('#large-text').waitFor();
  await page.locator('[data-action=close]').click();
  for (const width of [390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of ['home', 'tasks', 'reading']) {
      await page.locator(`[data-page=${tab}]`).click(); await page.locator(tab === 'home' ? '#content .home-grid' : tab === 'tasks' ? '#content .task-schedule' : '#content .reading-heading').waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tab} fits ${width}px`);
      assert.ok(await page.evaluate(() => document.querySelector('.nav').getBoundingClientRect().right <= document.querySelector('#content').getBoundingClientRect().left), `navigation stays left at ${width}px`);
    }
    const underlyingPage = await page.locator('#content').innerHTML();
    await page.locator('[data-action=settings]').click(); await expectDrawer();
    await page.screenshot({ path: `/tmp/student-touch-settings-${width}.png`, fullPage: true });
    await page.locator('[data-action=password]').click(); await page.locator('#password-form').waitFor();
    await page.getByRole('button', { name: '返回设置' }).click(); await page.locator('#large-text').waitFor();
    await page.locator('[data-action=logout]').click();
    await page.getByRole('button', { name: '返回设置' }).click(); await page.locator('#large-text').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#detail').open);
    assert.equal(await page.locator('#content').innerHTML(), underlyingPage, 'settings preserves underlying page');
    assert.ok(await page.locator('[data-action=settings]').evaluate(el => el === document.activeElement), 'closing returns focus to profile');
  }
  await page.setViewportSize({ width: 390, height: 844 }); await page.locator('[data-page=tasks]').click(); await page.locator('[data-task]').first().waitFor();
  await page.screenshot({ path: '/tmp/student-touch-mobile.png', fullPage: true });
  await page.locator('[data-page=reading]').click();
  await page.getByRole('button', { name: '打卡', exact: true }).click();
  assert.equal(await page.locator('#end-page').getAttribute('min'), '11', 'next check-in starts after the automatically completed pages');
  await chooseReadingDate(shiftDate(today, -3));
  await page.locator('#end-page').fill('18'); await page.locator('#reflection').fill('补记三天前的阅读。');
  await page.locator('#feedback').setInputFiles(feedbackImage);
  await page.locator('#reading-feedback-preview img').waitFor();
  await page.locator('#checkin-form button[type=submit]').click();
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  const makeupChecks = (await request('/api/parent/reading/checkins?status=completed', undefined, admin)).data.checkins;
  assert.equal(makeupChecks.length, 2);
  assert.ok(makeupChecks.some(check => check.checkinDate === shiftDate(today, -3) && check.endPage === 18));
  // Complete two books through the actual check-in and parent confirmation flow.
  for (const [title, author, totalPages, withCover] of [['月亮的味道', '麦克·格雷涅茨', 36, true], ['逃家小兔', '玛格丽特·怀兹·布朗', 48, false]]) {
    const finishedBook = (await request('/api/parent/reading/books', { title, author, totalPages, ...(withCover ? { coverData: 'data:image/png;base64,' + feedbackImage.buffer.toString('base64') } : {}) }, admin)).data.book;
    const finishedPlan = (await request('/api/parent/reading/plans', { bookId: finishedBook.id, studentIds: [student.id], startDate: today, startPage: 1, targetPages: 8, frequency: 'daily', stars: 0, feedbackType: 'none', needsReview: false }, admin)).data.plans[0];
    const response = await page.request.post(base + '/api/student/reading/checkins', { data: { planId: finishedPlan.id, checkinDate: today, endPage: totalPages } });
    assert.equal(response.status(), 201);
    await request(`/api/parent/reading/plans/${finishedPlan.id}/confirm-completion`, {}, admin);
  }
  // Additional active books verify the calendar participates in a regular card grid.
  for (const title of ['神奇校车', '不一样的卡梅拉']) {
    const activeBook = (await request('/api/parent/reading/books', { title, totalPages: 80 }, admin)).data.book;
    await request('/api/parent/reading/plans', { bookId: activeBook.id, studentIds: [student.id], startDate: today, startPage: 1, targetPages: 8, frequency: 'daily', stars: 0, feedbackType: 'none', needsReview: false }, admin);
  }
  await page.locator('[data-page=reading]').click(); await page.locator('.reading-book-card').first().waitFor();
  const readingData = await (await page.request.get(base + '/api/student/reading')).json();
  assert.equal(await page.locator('.reading-completed-shortcut').innerText(), '已读 2 本书');
  assert.equal(readingData.achievements.completedBooks.find(book => book.title === '月亮的味道').author, '麦克·格雷涅茨');
  assert.equal(readingData.achievements.completedBooks.find(book => book.title === '月亮的味道').totalPages, 36);
  assert.equal(await page.locator('.reading-month-date.is-checked').count(), new Set(readingData.checkinDates).size, 'multiple check-ins on a date create one dot');
  const cardContent = await page.locator('.reading-book-card').allTextContents();
  await page.locator('[data-reading-month="-1"]').click();
  const previousMonth = shiftDate(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  await page.locator(`.reading-month-dates[aria-label="${previousMonth} 打卡记录"]`).waitFor();
  const pastData = await (await page.request.get(base + `/api/student/reading?month=${previousMonth}`)).json();
  assert.equal(await page.locator('.reading-month-date.is-checked').count(), new Set(pastData.checkinDates).size);
  assert.deepEqual(await page.locator('.reading-book-card').allTextContents(), cardContent, 'browsing history keeps book cards and check-in dates unchanged');
  await page.locator('[data-reading-month="1"]').click();
  await page.locator(`.reading-month-dates[aria-label="${today.slice(0, 7)} 打卡记录"]`).waitFor();
  assert.ok(await page.locator('[data-reading-month="1"]').isDisabled());
  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `reading fits ${width}px`);
    assert.ok(await page.locator('.reading-month-dates').evaluate(el => el.scrollWidth <= el.clientWidth));
    const heights = await page.locator('.reading-grid > .card').evaluateAll(cards => cards.map(card => card.getBoundingClientRect().height));
    assert.ok(Math.max(...heights) - Math.min(...heights) < 2, 'book cards and calendar have the same height');
    await page.screenshot({ path: `/tmp/student-touch-reading-grid-${width}.png`, fullPage: true });
    await page.locator('[data-action=completed-books]').click(); await expectDrawer();
    assert.equal(await page.locator('.completed-book').count(), 2);
    assert.match(await page.locator('.completed-book-list').innerText(), /共 36 页/);
    assert.match(await page.locator('.completed-book-list').innerText(), /读完于/);
    assert.equal(await page.locator('.completed-book .book-cover-placeholder').count(), 1);
    await page.screenshot({ path: `/tmp/student-touch-completed-books-${width}.png`, fullPage: true });
    await page.locator('[data-action=close]').click();
  }
  assert.ok(await page.evaluate(()=>window.retainedNav===document.querySelector('.nav')&&window.retainedNavButton===document.querySelector('[data-page=tasks]')&&window.retainedNavIcon===document.querySelector('.nav svg')),'navigation and icons survive menu, date and task updates');
  // A previous complete week avoids assumptions about today's weekday or month boundary.
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = shiftDate(today, -weekday - 7), deadline = shiftDate(monday, 3);
  for (const item of [
    {title:'逾期单日任务',startDate:monday,endDate:monday},
    {title:'逾期跨日任务',scheduleType:'range',startDate:shiftDate(monday,1),endDate:deadline},
    {title:'尚未到期跨日任务',scheduleType:'range',startDate:shiftDate(monday,1),endDate:shiftDate(today,1)},
    {title:'过去已完成任务',startDate:shiftDate(monday,4),endDate:shiftDate(monday,4)},
    {title:'过去待审核任务',startDate:shiftDate(monday,5),endDate:shiftDate(monday,5),needsReview:true}
  ]) await request('/api/parent/tasks',{studentIds:[student.id],categoryId,duration:5,stars:1,feedbackType:'none',needsReview:false,...item},admin);
  const overdueWeek = await (await page.request.get(base+`/api/student/dashboard?date=${monday}`)).json();
  for (const title of ['过去已完成任务','过去待审核任务']) {
    const task = Object.values(overdueWeek.weekTasks).flat().find(task=>task.title===title);
    const submitted = await page.request.post(base+`/api/student/tasks/${task.id}/submit`,{data:{feedbackNote:'已完成'}});
    assert.ok(submitted.ok());
  }
  await page.locator('[data-page=tasks]').click();
  await page.locator('#task-date').click(); await expectCalendar();
  while ((await page.locator('.calendar-day').first().getAttribute('data-calendar-date')).slice(0,7) > monday.slice(0,7))
    await page.getByRole('button',{name:'上个月',exact:true}).click();
  await page.locator(`[data-calendar-date="${monday}"]`).click();
  await page.locator(`.day[data-date="${monday}"][aria-pressed=true]`).waitFor();
  assert.deepEqual(await page.locator('.day.has-overdue').evaluateAll(els=>els.map(el=>el.dataset.date)),[monday,deadline],'only unfinished elapsed single dates and range deadlines are marked');
  assert.match(await page.locator(`.day[data-date="${monday}"]`).getAttribute('aria-label'),/逾期未完成/);
  for(const width of [1024,768,390]) {
    await page.setViewportSize({width,height:900});
    assert.ok(await page.locator(`.day[data-date="${monday}"] .task-overdue-dot`).isVisible(),'selected date keeps its red marker');
    assert.ok(await page.locator('.task-overdue-dot').evaluateAll(dots=>dots.every(dot=>{const d=dot.getBoundingClientRect(),p=dot.parentElement.getBoundingClientRect();return d.left>=p.left&&d.right<=p.right&&d.top>=p.top&&d.bottom<=p.bottom})),`markers fit date cards at ${width}px`);
    await page.screenshot({path:`/tmp/student-task-overdue-${width}.png`,fullPage:true});
  }
  await page.locator('.task').filter({hasText:'逾期单日任务'}).click();
  await page.locator('[data-start-task]').click();
  await page.locator('#task-feedback-note').fill('补交完成');
  await page.locator('[data-submit-task]').click();
  await page.waitForFunction(date=>!document.querySelector(`.day[data-date="${date}"] .task-overdue-dot`),monday);
  assert.equal(await page.locator(`.day[data-date="${deadline}"] .task-overdue-dot`).count(),1,'other unfinished deadlines remain marked');
  await page.locator('[data-action=today]').click();
  await page.locator(`.day[data-date="${today}"][aria-pressed=true]`).waitFor();
  assert.equal(await page.locator(`.day[data-date="${today}"] .task-overdue-dot`).count(),0,'today is not overdue');
  await page.locator('[data-action=settings]').click(); await page.locator('[data-action=logout]').click(); await page.locator('[data-action=confirm-logout]').click(); await page.locator('#login-form').waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: home statistics, range-task deduplication, pet states, card navigation, student login, shared full-web task views/styles, start/draft/upload/submit/resubmit and read-only task states, photo reading submission and parent visibility, achievement display, password update, right-side drawers and settings return navigation, large text, 390/768/1024px layouts, logout. Screenshots: /tmp/student-touch-*.png');
} finally {
  await browser?.close();
  if (server.exitCode === null) { server.kill('SIGTERM'); await new Promise(r => server.once('exit', r)); }
  await rm(dir, { recursive: true, force: true });
}
