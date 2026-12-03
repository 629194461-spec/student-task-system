import { PetPage } from './pet.js';
import { rabbitArtwork } from './pet-appearance.js';
let petPage = null;
const $ = selector => document.querySelector(selector);
const app = $('#app');
const dialog = $('#detail');
const taskMedia = $('#task-media-dialog');
const calendarPopover = $('#date-calendar');
calendarPopover.addEventListener('close', () => {
  if (calendarPopover.open) return;
  state.calendarGeneration = (state.calendarGeneration || 0) + 1;
  state.calendarAnchor?.setAttribute('aria-expanded', 'false');
});
calendarPopover.addEventListener('click', event => {
  if (event.target !== calendarPopover) return;
  const rect = calendarPopover.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) calendarPopover.close();
});
window.addEventListener('resize', positionCalendar);
window.addEventListener('scroll', positionCalendar, true);
window.visualViewport?.addEventListener('resize', positionCalendar);
window.visualViewport?.addEventListener('scroll', positionCalendar);
const taskComponents = window.TaskComponents;
const state = { user: null, page: 'home', date: '', readingDate: '', captchaId: '', generation: 0 };
const statusNames = { not_started: '待完成', in_progress: '进行中', pending_review: '等待家长审核', completed: '已完成', needs_more: '需要补充' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shift = (date, days) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const dateLabel = date => new Date(`${date}T12:00:00Z`).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Shanghai' });
const safeUrl = value => { try { const u = new URL(value, location.origin); return ['http:', 'https:'].includes(u.protocol) ? esc(u.href) : ''; } catch { return ''; } };
function avatarMarkup() {
  const value = state.user.avatar || '';
  const isImage = /^(?:data:image\/(?:png|jpeg|webp);base64,|\/uploads\/|https?:\/\/)/.test(value);
  const fallback = isImage ? Array.from(state.user.displayName || '')[0] || '☺' : value || Array.from(state.user.displayName || '')[0] || '☺';
  return `<span class="avatar" aria-hidden="true"><span>${esc(fallback)}</span>${isImage ? `<img src="${esc(value)}" alt="" data-account-avatar>` : ''}</span>`;
}
// A failed image leaves the text underneath visible, including inside settings drawers.
document.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && event.target.hasAttribute('data-account-avatar')) event.target.remove();
}, true);
const badge = status => `<span class="pill ${esc(status)}">${esc(statusNames[status] || status)}</span>`;
const empty = (title, text = '') => `<div class="empty"><span aria-hidden="true">✧</span><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}</div>`;
const brand = '<div class="brand"><span class="login-logo" aria-hidden="true">✦</span><div>学习星球</div></div>';
const passwordIcon = visible => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>${visible ? '<path d="m3 3 18 18"/>' : ''}</svg>`;
function notice(message) { $('#notice').textContent = message; $('#notice').hidden = false; clearTimeout(state.noticeTimer); state.noticeTimer = setTimeout(() => { $('#notice').hidden = true; }, 5000); }
async function api(path, body, method = 'POST') {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...(body === undefined ? {} : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  const data = response.status === 204 ? {} : await response.json();
  if (!response.ok) {
    if (response.status === 401 && state.user) { state.user = null; state.generation++; calendarPopover.close(); dialog.close(); loginView('登录已过期，请重新登录'); }
    throw new Error(data.error || '暂时无法连接，请稍后重试');
  }
  return data;
}
async function captcha() {
  const data = await api('/api/auth/captcha'); state.captchaId = data.id;
  if ($('#captcha-image')) { $('#captcha-image').src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data.svg)}`; $('#captcha').value = ''; }
}
function loginView(message = '') {
  petPage?.dispose(); petPage = null;
  state.generation++;
  document.body.classList.add('login-mode');
  app.innerHTML = `<div class="login-scene">
    <header class="login-top"><a class="login-brand" href="/student" aria-label="学习星球学生端首页"><span class="login-logo" aria-hidden="true">✦</span><span>学习星球</span></a></header>
    <main class="login-layout">
      <section class="login-world" aria-labelledby="welcome-title">
        <h1 id="welcome-title">今天，也要<br>闪闪<span class="shine-word">发光<svg viewBox="0 0 200 16" aria-hidden="true"><path d="M5 10 Q95 0 193 10"/></svg></span>呀！</h1>
        <div class="world-art"><span class="orbit orbit-one" aria-hidden="true"></span><span class="orbit orbit-two" aria-hidden="true"></span><img src="/student/assets/login-space-bunny.png" alt="读书的小兔宇航员" width="1254" height="1254" fetchpriority="high"></div>
      </section>
      <section class="login-card" aria-labelledby="login-heading">
        <div class="card-sticker" aria-hidden="true">✦</div><h1 id="login-heading">学生登录</h1>
        <form id="login-form">
          <label for="username">学生账号</label><input id="username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="48" required>
          <label for="password">密码</label><div class="password-field"><input id="password" name="password" type="password" autocomplete="current-password" required><button type="button" data-action="toggle-password" aria-label="显示密码" aria-pressed="false">${passwordIcon(false)}</button></div>
          <label for="captcha">验证码</label><div class="captcha"><input id="captcha" name="captcha" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required><button type="button" data-action="captcha" aria-label="更换验证码"><img id="captcha-image" alt="登录验证码，点击更换"></button></div>
          <p class="form-error" role="alert">${esc(message)}</p><button class="login-submit wide" type="submit"><span>登录</span><span aria-hidden="true">→</span></button>
        </form>
        <p class="login-help">忘记密码？请家长重置。</p><div class="parent-entry"><a href="/">家长登录 <span aria-hidden="true">↗</span></a></div>
      </section>
    </main>
  </div>`;
  captcha().catch(error => { const el = $('.form-error'); if (el) el.textContent = `${error.message}，点击验证码重试`; });
}
function headerDateMarkup() {
  const now = new Date();
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const label = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' }).format(now);
  const weekday = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'long' }).format(now);
  return `<time class="header-date" datetime="${date}"><span>${label}</span><span>${weekday}</span></time>`;
}
function refreshHeaderDate() {
  const current = $('.header-date'); if (current) current.outerHTML = headerDateMarkup();
}
setInterval(refreshHeaderDate, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshHeaderDate(); });
function shell() {
  document.body.classList.remove('login-mode');
  if ($('#content') && app.querySelector('.nav')) {
    app.querySelectorAll('.nav [data-page]').forEach(button => {
      if (button.dataset.page === state.page) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    return;
  }
  app.innerHTML = `<header class="topbar">${brand}<div class="header-account">${headerDateMarkup()}<button class="profile" data-action="settings" aria-label="${esc(state.user.displayName)}，设置" aria-haspopup="dialog">${avatarMarkup()}<span>${esc(state.user.displayName)}</span></button></div></header><div class="student-layout"><nav class="nav" aria-label="主要导航">${[['home', '<i data-lucide="house"></i>', '首页'], ['tasks', '<i data-lucide="clipboard-check"></i>', '任务'], ['reading', '<i data-lucide="book-open"></i>', '阅读'], ['pet', '<i data-lucide="paw-print"></i>', '萌宠']].map(([id, icon, label]) => `<button data-page="${id}" ${id === state.page ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</button>`).join('')}</nav><main id="content" tabindex="-1"></main></div>`;
}
async function page(name = state.page) {
  petPage?.dispose(); petPage = null;
  calendarPopover.close();
  state.page = name; const generation = ++state.generation; shell();
  $('#content').innerHTML = '<p class="loading" role="status">正在加载…</p>';
  try {
    let html;
    if (name === 'home') {
      const results = await Promise.allSettled([api('/api/student/dashboard'), api('/api/student/reading'), api('/api/student/pet')]);
      if (generation !== state.generation) return;
      html = homeView(...results.map(result => result.status === 'fulfilled' ? result.value : null));
    } else if (name === 'pet') {
      const data = await api('/api/student/pet');
      if (generation !== state.generation) return;
      petPage = new PetPage({ root: $('#content'), overview: data.pet, api, modal, dialog, notice, icons: refreshTaskIcons, userId: state.user.id });
      petPage.render(); refreshTaskIcons(); return;
    } else if (name === 'tasks') {
      const data = await api(`/api/student/dashboard${state.date ? `?date=${state.date}` : ''}`);
      if (generation !== state.generation) return;
      state.dashboard = data; state.date = data.date; html = tasksView(data);
    } else if (name === 'reading') {
      const query = new URLSearchParams();
      if (state.readingDate) query.set('date', state.readingDate);
      if (state.readingMonth) query.set('month', state.readingMonth);
      const data = await api(`/api/student/reading?${query}`);
      if (generation !== state.generation) return;
      state.reading = data; state.readingDate = data.selectedDate; state.readingMonth = data.month; state.readingCalendar = data; html = readingView(data);

    }
    if (generation !== state.generation) return;
    $('#content').innerHTML = html;
    refreshTaskIcons();
    document.querySelectorAll('progress[data-value]').forEach(el => { el.value = Number(el.dataset.value); });
  } catch (error) {
    if (generation === state.generation && $('#content')) $('#content').innerHTML = `<div class="empty"><h2>加载失败</h2><p>${esc(error.message)}</p><button class="primary" data-action="refresh">重试</button></div>`;
  }
}
function homeCardHeading(title, icon, link = true) {
  return `<div class="home-card-heading"><h2>${esc(title)}</h2><span class="home-card-sticker" aria-hidden="true"><i data-lucide="${icon}"></i></span></div>${link ? '<span class="home-card-arrow" aria-hidden="true">↗</span>' : ''}`;
}
function homeUnavailable(title, tone) {
  return `<section class="home-card ${tone}">${homeCardHeading(title, 'cloud', false)}<p class="home-empty-note">暂时无法加载</p><button class="secondary" data-action="refresh">重试</button></section>`;
}
function homePetCard(data) {
  if (!data) return homeUnavailable('我的萌宠', 'home-pet');
  const overview = data.pet;
  const pet = overview?.enabled ? overview.pet : null;
  if (!pet) return `<button class="home-card home-pet" data-home-target="pet">${homeCardHeading('我的萌宠', 'paw-print', false)}<div class="home-pet-empty"><span aria-hidden="true"><i data-lucide="paw-print"></i></span><div><h3>${overview?.enabled ? '还没有领养萌宠' : '萌宠暂未开启'}</h3><p>${overview?.enabled ? '在萌宠中领取' : '请家长开启萌宠功能'}</p></div></div></button>`;
  const level = Math.max(1, Number(pet.level) || 1);
  const spent = Array.from({ length: Math.max(0, level - 1) }).reduce((sum, _, index) => sum + 100 + 20 * Math.floor(index / 10), 0);
  const required = 100 + 20 * Math.floor((level - 1) / 10);
  const current = Math.max(0, pet.totalExp - spent);
  const asset = pet.species?.code === 'star_ring_bunny' ? rabbitArtwork(level) : pet.species?.assetUrl ? safeUrl(pet.species.assetUrl) : '';
  return `<button class="home-card home-pet" data-home-target="pet">${homeCardHeading('我的萌宠', 'paw-print', false)}<div class="home-pet-profile"><div class="home-pet-portrait">${asset ? `<img src="${asset}" alt="${esc(pet.species.name)}">` : '<i data-lucide="paw-print" aria-hidden="true"></i>'}<span class="home-pet-spark" aria-hidden="true">✦</span></div><div class="home-pet-copy"><span class="home-pet-level">Lv.${level}</span><h3>${esc(pet.nickname)}</h3><p>${esc(pet.species?.name)}${pet.stage?.name ? ` · ${esc(pet.stage.name)}` : ''}</p><div class="home-pet-exp"><span>${level >= 100 ? '已满级' : '成长经验'}</span><b>${level >= 100 ? esc(pet.totalExp) : `${current} / ${required}`}</b></div><progress class="home-progress" max="${required}" value="${Math.min(current, required)}" aria-label="萌宠成长经验"></progress></div></div></button>`;
}
function homeView(d, r, pet) {
  let tasks = homeUnavailable('本周任务', 'home-tasks');
  if (d) {
    const week = Object.entries(d.weekTasks);
    const unique = [...new Map(week.flatMap(([, items]) => items).map(task => [task.id, task])).values()];
    const completed = unique.filter(task => task.status === 'completed').length;
    const percent = unique.length ? Math.round(completed / unique.length * 100) : 0;
    tasks = `<button class="home-card home-tasks" data-home-target="tasks" aria-label="本周任务，已完成 ${completed} 项，共 ${unique.length} 项，查看任务">${homeCardHeading('本周任务', 'clipboard-check')}<div class="home-task-total"><strong>${completed}<small> / ${unique.length}</small></strong><span>项已完成</span></div><div class="home-progress-label"><span>${unique.length ? `还有 ${unique.length - completed} 项未完成` : '本周暂无任务'}</span><b>${percent}%</b></div><progress class="home-progress" value="${completed}" max="${unique.length || 1}" aria-label="本周任务完成进度"></progress><div class="home-week" aria-label="本周每日完成情况">${week.map(([date, items], index) => { const done = items.length && items.every(task => task.status === 'completed'); return `<span class="${done ? 'is-done' : items.length ? 'has-task' : ''}" ${date === d.currentDate ? 'aria-current="date"' : ''} aria-label="${date}，${items.length ? done ? '全部完成' : '有未完成任务' : '暂无任务'}"><small>${['一','二','三','四','五','六','日'][index]}</small><b>${done ? '✓' : Number(date.slice(-2))}</b></span>`; }).join('')}</div></button>`;
  }
  const monthDays = r ? new Set(r.checkinDates.filter(date => date.startsWith(r.today.slice(0, 7)))).size : 0;
  const reading = r ? `<button class="home-card home-reading" data-home-target="reading" aria-label="阅读打卡，查看阅读">${homeCardHeading('阅读打卡', 'book-open')}<dl class="home-reading-stats">${[['本月打卡',monthDays,'天'],['累计打卡',r.summary.readingDays,'天'],['在读',r.summary.activeBookCount,'本'],['已读',r.summary.completedBookCount,'本']].map(([label, value, unit]) => `<div><dt>${label}</dt><dd><strong>${value}</strong><span>${unit}</span></dd></div>`).join('')}</dl></button>` : homeUnavailable('阅读打卡', 'home-reading');
  const rewards = d ? `<section class="home-card home-achievements" aria-label="我的成就，${d.growth.suns} 个太阳，${d.growth.moons} 个月亮，${d.growth.stars} 颗星星">${homeCardHeading('我的成就', 'award', false)}<div class="home-rewards">${[['sun','太阳',d.growth.suns],['moon','月亮',d.growth.moons],['star','星星',d.growth.stars]].map(([icon, label, count]) => `<div><span class="home-reward-icon reward-${icon}" aria-hidden="true"><i data-lucide="${icon}"></i></span><strong>${count}</strong><small>${label}</small></div>`).join('')}</div></section>` : homeUnavailable('我的成就', 'home-achievements');
  return `<h1 class="sr-only">首页</h1><div class="home-grid">${tasks}${reading}${rewards}${homePetCard(pet)}</div>`;
}
function dateButton(target, date) {
  return `<button id="${target === 'tasks' ? 'task' : 'reading'}-date" class="date-picker-button" data-calendar="${target}" aria-haspopup="dialog" aria-expanded="false" aria-controls="date-calendar" aria-label="选择${target === 'tasks' ? '任务' : '打卡'}日期，${esc(date)}"><span>${esc(date.replaceAll('-', '/'))}</span><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/></svg></button>`;
}
function monthOffset(month, offset) {
  const date = new Date(`${month}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
function openCalendar(target) {
  const reading = target === 'reading';
  const selected = reading ? state.readingCheckinDate : state.date;
  if (reading && (state.readingUploadBusy || $('#checkin-form')?.dataset.busy)) return;
  const today = reading ? state.reading.today : state.dashboard.currentDate;
  state.calendarAnchor = document.querySelector(`[data-calendar="${target}"]`);
  state.calendarGeneration = (state.calendarGeneration || 0) + 1;
  state.calendar = { target, selected, today, month: selected.slice(0, 7), min: reading ? [shift(today, -3), state.activeCard.plan.startDate].filter(Boolean).sort().at(-1) : '1900-01-01', max: reading ? today : '2100-12-31' };
  renderCalendar();
}
function renderCalendar(focusAction = '') {
  const c = state.calendar;
  const first = `${c.month}-01`;
  const days = Number(shift(`${monthOffset(c.month, 1)}-01`, -1).slice(-2));
  const offset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const previous = monthOffset(c.month, -1), next = monthOffset(c.month, 1);
  const dates = Array.from({ length: days }, (_, i) => {
    const date = `${c.month}-${String(i + 1).padStart(2, '0')}`;
    return `<button class="calendar-day" data-calendar-date="${date}" aria-label="${dateLabel(date)}" aria-pressed="${date === c.selected}" ${date === c.today ? 'aria-current="date"' : ''} ${date < c.min || date > c.max ? 'disabled' : ''}><span>${i + 1}</span>${date === c.today ? '<small>今天</small>' : ''}</button>`;
  }).join('');
  calendarPopover.innerHTML = `<section class="touch-calendar" aria-label="${c.target === 'reading' ? '选择打卡日期' : '选择任务日期'}"><div class="calendar-month"><button class="secondary" data-calendar-month="-1" aria-label="上个月" ${previous < c.min.slice(0, 7) ? 'disabled' : ''}>‹</button><h3 id="calendar-title" tabindex="-1" aria-live="polite">${Number(c.month.slice(0, 4))} 年 ${Number(c.month.slice(5))} 月</h3><button class="secondary" data-calendar-month="1" aria-label="下个月" ${next > c.max.slice(0, 7) ? 'disabled' : ''}>›</button></div><div class="calendar-weekdays" aria-hidden="true">${['一','二','三','四','五','六','日'].map(day => `<span>${day}</span>`).join('')}</div><div class="calendar-days">${'<span aria-hidden="true"></span>'.repeat(offset)}${dates}</div>${c.target === 'reading' ? '<p class="hint">可选择今天及前 3 天</p>' : ''}<p class="form-error" role="alert"></p><div class="calendar-footer"><button class="secondary" data-action="close-calendar" aria-label="关闭日历">关闭</button><button class="primary" data-calendar-date="${c.today}" aria-label="选择今天" ${c.today < c.min || c.today > c.max ? 'disabled' : ''}>今天</button></div></section>`;
  if (!calendarPopover.open) calendarPopover.showModal();
  state.calendarAnchor?.setAttribute('aria-expanded', 'true');
  positionCalendar();
  const focus = focusAction ? calendarPopover.querySelector(`[data-calendar-month="${focusAction}"]:not(:disabled)`) : calendarPopover.querySelector('.calendar-day[aria-pressed=true]:not(:disabled)');
  (focus || $('#calendar-title')).focus({ preventScroll: true });
}
function positionCalendar() {
  if (!calendarPopover.open) return;
  const anchor = state.calendarAnchor;
  if (!anchor?.isConnected) { calendarPopover.close(); return; }
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
  const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
  const gap = 10;
  calendarPopover.style.width = `${Math.min(440, width - gap * 2)}px`;
  calendarPopover.style.maxHeight = `${height - gap * 2}px`;
  const rect = anchor.getBoundingClientRect();
  const popup = calendarPopover.getBoundingClientRect();
  const x = Math.max(left + gap, Math.min(rect.right - popup.width, left + width - popup.width - gap));
  const below = rect.bottom + gap;
  const above = rect.top - popup.height - gap;
  const y = below + popup.height <= top + height - gap ? below : above >= top + gap ? above : Math.max(top + gap, top + height - popup.height - gap);
  calendarPopover.style.left = `${x}px`;
  calendarPopover.style.top = `${y}px`;
}

async function chooseCalendarDate(date) {
  const c = state.calendar;
  if (!c || date < c.min || date > c.max) return;
  if (c.target === 'reading') {
    if (state.readingDateLoading) return;
    if (date === state.readingCheckinDate) { calendarPopover.close(); return; }
    const serial = state.drawerSerial; const calendarGeneration = state.calendarGeneration || 0; const planId = state.activeCard.plan.id;
    const error = calendarPopover.querySelector('.form-error'); error.textContent = '';
    const buttons = [...calendarPopover.querySelectorAll('button:not([data-action])')]; buttons.forEach(el => { el.disabled = true; });
    state.readingDateLoading = true;
    try {
      const data = await api(`/api/student/reading?date=${date}&month=${date.slice(0, 7)}`);
      if (!dialog.open || !calendarPopover.open || serial !== state.drawerSerial || calendarGeneration !== (state.calendarGeneration || 0)) return;
      const card = data.cards.find(item => item.plan.id === planId);
      if (!card) throw new Error('该阅读计划已结束，请刷新后查看');
      saveReadingDraft();
      calendarPopover.close();
      checkinForm(planId, { card, date: data.selectedDate, restore: true });
      $('#reading-date')?.focus({ preventScroll: true });
    } catch (err) { if (error.isConnected) error.textContent = err.message; }
    finally {
      state.readingDateLoading = false;
      if (calendarPopover.open && calendarGeneration === (state.calendarGeneration || 0)) {
        const message = error.textContent;
        renderCalendar(); calendarPopover.querySelector('.form-error').textContent = message;
      }
    }
    return;
  }
  state.date = date;
  calendarPopover.close();
  await page('tasks');
  $('#task-date')?.focus({ preventScroll: true });
}
function tasksView(d) {
  const overdueDates = new Set(d.incompleteTaskDates || []);
  const tasks = [...d.tasks].sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed'));
  return `<h1 class="sr-only">任务</h1><section class="task-schedule" aria-label="任务日期"><div class="task-date-heading"><p>${dateLabel(d.date)}</p><div class="date-control"><button class="secondary" data-action="today">今天</button>${dateButton('tasks', d.date)}</div></div><div class="week" aria-label="本周日期">${Object.keys(d.weekTasks).map(date => `<button class="day${overdueDates.has(date) ? ' has-overdue' : ''}" data-date="${date}" aria-pressed="${date === d.date}" aria-label="${dateLabel(date)}，${d.weekTasks[date].length} 项任务${overdueDates.has(date) ? '，有逾期未完成任务' : ''}">${overdueDates.has(date) ? '<span class="task-overdue-dot" aria-hidden="true"></span>' : ''}<small>${new Date(`${date}T12:00:00Z`).toLocaleDateString('zh-CN', { weekday: 'short', timeZone: 'Asia/Shanghai' })}</small><strong>${Number(date.slice(-2))}</strong><small>${d.weekTasks[date].length ? `${d.weekTasks[date].length} 项` : '—'}</small></button>`).join('')}</div></section><ul class="task-list" aria-label="任务列表">${tasks.map(t => `<li><button class="task ${t.status === 'completed' ? 'task-completed' : ''}" data-task="${t.id}"><div class="task-copy"><h3>${esc(t.title)}</h3><p class="task-description">${esc(t.detail || '暂无任务说明')}</p><div class="meta"><span class="task-category"><span class="task-category-icon" aria-hidden="true">${taskComponents.categoryIconMarkup(t.icon)}</span>${esc(t.category || '未分类')}</span><span>约 ${t.duration} 分钟</span><span class="star">✦ ${t.stars} 星</span></div></div>${taskComponents.statusBadge(t.status, statusNames[t.status])}<span class="task-chevron" aria-hidden="true">›</span></button></li>`).join('') || `<li>${empty('当天暂无任务')}</li>`}</ul>`;
}
function readingCover(book) {
  const url = book.coverUrl && safeUrl(book.coverUrl);
  return url ? `<img class="book-cover" src="${url}" alt="${esc(book.title)}封面" loading="lazy">` : '<div class="book-cover book-cover-placeholder" aria-hidden="true"><i data-lucide="book-open"></i></div>';
}
function readingMonthCard(data) {
  const month = data.month;
  const first = `${month}-01`;
  const days = Number(shift(`${monthOffset(month, 1)}-01`, -1).slice(-2));
  const offset = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7;
  const dates = new Set((data.checkinDates || []).filter(date => date.startsWith(`${month}-`)));
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    if (day < 1 || day > days) return '<span aria-hidden="true"></span>';
    const date = `${month}-${String(day).padStart(2, '0')}`;
    const checked = dates.has(date);
    return `<time class="reading-month-date${checked ? ' is-checked' : ''}" datetime="${date}" ${date === data.today ? 'aria-current="date"' : ''} aria-label="${dateLabel(date)}${checked ? '，已打卡' : ''}"><span>${day}</span><span class="reading-checkin-dot" aria-hidden="true"></span></time>`;
  }).join('');
  return `<div class="reading-calendar-heading"><h2><i data-lucide="calendar-days" aria-hidden="true"></i>打卡日历</h2><span class="reading-month-count" aria-label="本月打卡 ${dates.size} 天">${dates.size} 天</span></div><div class="reading-month-navigation"><button class="secondary" data-reading-month="-1" aria-label="上个月打卡记录" ${month <= '1900-01' ? 'disabled' : ''}>‹</button><h3 tabindex="-1" aria-live="polite">${Number(month.slice(0, 4))}年${Number(month.slice(5))}月</h3><button class="secondary" data-reading-month="1" aria-label="下个月打卡记录" ${month >= data.today.slice(0, 7) ? 'disabled' : ''}>›</button></div><div class="reading-month-weekdays" aria-hidden="true">${['一','二','三','四','五','六','日'].map(day => `<span>${day}</span>`).join('')}</div><div class="reading-month-dates" role="group" aria-label="${month} 打卡记录">${cells}</div><p class="form-error" role="alert"></p>`;
}
async function changeReadingMonth(offset) {
  const calendar = $('#reading-month-card');
  if (!calendar || calendar.getAttribute('aria-busy') === 'true') return;
  const month = monthOffset(state.readingMonth, offset);
  if (month < '1900-01' || month > state.reading.today.slice(0, 7)) return;
  const generation = state.generation;
  calendar.setAttribute('aria-busy', 'true');
  calendar.querySelectorAll('button').forEach(button => { button.disabled = true; });
  calendar.querySelector('.form-error').textContent = '';
  try {
    const data = await api(`/api/student/reading?month=${month}`);
    if (generation !== state.generation || !calendar.isConnected) return;
    state.readingMonth = data.month; state.readingCalendar = data;
    calendar.innerHTML = readingMonthCard(data);
    refreshTaskIcons();
  } catch (error) {
    if (generation !== state.generation || !calendar.isConnected) return;
    calendar.innerHTML = readingMonthCard(state.readingCalendar);
    calendar.querySelector('.form-error').textContent = error.message;
    refreshTaskIcons();
  } finally {
    calendar.removeAttribute('aria-busy');
    if (calendar.isConnected) (calendar.querySelector(`[data-reading-month="${offset}"]:not(:disabled)`) || calendar.querySelector('h3')).focus({ preventScroll: true });
  }
}
function readingView(d) {
  const books = d.cards.map(c => {
    const p = c.plan;
    const percent = Math.min(100, Math.round(p.currentPage / p.totalPages * 100));
    return `<article class="card reading-book-card"><div class="book-head">${readingCover(p)}<div class="reading-book-copy"><h3>${esc(p.title)}</h3>${p.author ? `<p class="muted">${esc(p.author)}</p>` : ''}<p class="reading-daily-target">每天 ${p.targetPages ? `${p.targetPages} 页` : `${p.targetMinutes || 15} 分钟`}</p>${c.todayCount ? `<p class="reading-checkin-count">今日打卡 ${c.todayCount} 次</p>` : ''}</div></div><div class="reading-book-bottom"><div class="reading-card-progress"><span>已读 <b>${p.currentPage}</b> / ${p.totalPages} 页</span><b>${percent}%</b></div><progress max="${p.totalPages}" value="${p.currentPage}" aria-label="${esc(p.title)}阅读进度"></progress><button class="${c.canCheckin ? 'primary' : 'secondary'} wide" ${c.canCheckin ? `data-checkin="${p.id}"` : 'disabled'}>${c.canCheckin ? (c.checkin?.status === 'needs_more' ? '补充打卡' : '打卡') : esc(c.unavailableReason)}</button>${!c.canCheckin ? `<button class="secondary wide makeup-checkin" data-checkin="${p.id}">补打卡</button>` : ''}</div></article>`;
  }).join('');
  return `<div class="reading-heading"><h1>阅读计划</h1><button class="reading-completed-shortcut" data-action="completed-books" aria-haspopup="dialog"><i data-lucide="library-big" aria-hidden="true"></i><span>已读 <b>${d.summary?.completedBookCount || 0}</b> 本书</span><i data-lucide="chevron-right" aria-hidden="true"></i></button></div><div class="reading-grid"><section id="reading-month-card" class="card reading-calendar-card" aria-label="打卡日历">${readingMonthCard(d)}</section>${books || `<div class="card reading-books-empty">${empty('暂无阅读计划', '请家长添加阅读计划。')}</div>`}</div>`;
}
function completedBooksPanel() {
  const books = state.reading?.achievements?.completedBooks || [];
  const list = books.map(book => {
    const completed = book.completedAt ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(book.completedAt)) : '';
    return `<li class="completed-book">${readingCover(book)}<div><h3>${esc(book.title)}</h3>${book.author ? `<p>${esc(book.author)}</p>` : ''}<div class="completed-book-meta">${book.totalPages ? `<span>共 ${book.totalPages} 页</span>` : ''}${completed ? `<span>读完于 ${esc(completed)}</span>` : ''}${book.completedCount > 1 ? `<span>已读 ${book.completedCount} 次</span>` : ''}</div></div></li>`;
  }).join('');
  modal('已读书籍', `<p class="completed-book-count">${books.length} 本</p>${books.length ? `<ul class="completed-book-list">${list}</ul>` : empty('暂无已读书籍')}`, { view: 'completed-books' });
  refreshTaskIcons();
}

function preference() { try { return localStorage.getItem(`student-large-text-${state.user?.id}`) === 'true'; } catch { return false; } }
function settingsView() {
  return `<section class="settings-content"><div class="settings-row"><div><h3>个人资料</h3><p>${esc(state.user.displayName)}</p><small>学生账号：${esc(state.user.username)}</small></div>${avatarMarkup()}</div><div class="settings-row"><div><label for="large-text">大字模式</label><p class="hint">仅对当前设备生效</p></div><input id="large-text" type="checkbox" ${preference() ? 'checked' : ''}></div><div class="settings-row"><div><h3>账号安全</h3></div><button class="secondary" data-action="password">修改密码</button></div><div class="settings-row"><div><h3>完整版本</h3><p class="hint">学习评测</p></div><a href="/">打开 ↗</a></div><div class="settings-row"><div><h3>退出账号</h3><p class="hint">共用设备使用后请退出</p></div><button class="secondary" data-action="logout">退出登录</button></div></section>`;
}
function settingsPanel() { modal('设置', settingsView(), { view: 'settings' }); }
function modal(title, html, { view = '', back = false } = {}) {
  state.drawerSerial = (state.drawerSerial || 0) + 1;
  dialog.classList.toggle('task-drawer', view.startsWith('task-'));
  dialog.classList.toggle('pet-wardrobe-drawer', view === 'pet-wardrobe');
  state.drawerView = view;
  state.drawerBack = back;
  dialog.innerHTML = `<div class="dialog-header">${back ? '<button class="drawer-back" data-action="drawer-back" aria-label="返回设置">‹</button>' : ''}<h2 id="dialog-title" tabindex="-1">${esc(title)}</h2><button class="close" data-action="close" aria-label="关闭">×</button></div><div class="dialog-body">${html}</div>`;
  document.body.classList.add('drawer-open');
  if (!dialog.open) dialog.showModal();
  $('#dialog-title').focus({ preventScroll: true });
}
dialog.addEventListener('close', () => {
  document.body.classList.remove('drawer-open');
  state.drawerSerial = (state.drawerSerial || 0) + 1;
  state.drawerView = ''; state.drawerBack = false;
  taskMedia.close();
  calendarPopover.close();
});
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});
function refreshTaskIcons() {
  window.lucide?.createIcons({ attrs: { 'aria-hidden': 'true' } });
  // Lucide otherwise replaces existing SVG nodes on every content update.
  document.querySelectorAll('svg[data-lucide]').forEach(icon => icon.removeAttribute('data-lucide'));
}
function syncTouchTask(task) {
  if (!state.dashboard) return;
  state.dashboard.tasks = state.dashboard.tasks.map(item => item.id === task.id ? task : item);
  for (const date of Object.keys(state.dashboard.weekTasks)) {
    state.dashboard.weekTasks[date] = state.dashboard.weekTasks[date].map(item => item.id === task.id ? task : item);
  }
  // Update date reminders immediately when a task is started, submitted or completed.
  state.dashboard.incompleteTaskDates = Object.entries(state.dashboard.weekTasks).filter(([date, tasks]) => tasks.some(item =>
    ['not_started', 'in_progress', 'needs_more'].includes(item.status) &&
    (item.isDateRange ? date === item.availableEndDate && date < state.dashboard.currentDate : date < state.dashboard.currentDate)
  )).map(([date]) => date);
  if (state.page === 'tasks' && $('#content')) $('#content').innerHTML = tasksView(state.dashboard);
}
async function taskDetail(id) {
  modal('任务详情', '<p role="status">正在加载任务…</p>', { view: `task-${id}` });
  const serial = state.drawerSerial;
  try {
    const { task } = await api(`/api/student/tasks/${id}`);
    if (!dialog.open || serial !== state.drawerSerial) return;
    state.activeTask = task;
    modal('任务详情', taskComponents.detail(task, state.dashboard?.currentDate || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())), { view: `task-${id}` });
    refreshTaskIcons();
  } catch (error) {
    if (dialog.open && serial === state.drawerSerial) modal('任务详情', `<p class="form-error" role="alert">${esc(error.message)}</p><button class="primary wide" data-task="${esc(id)}">重试</button>`, { view: `task-${id}` });
  }
}
async function startTask(button) {
  if (state.taskBusy) return;
  const task = state.activeTask; if (!task || !['not_started', 'in_progress', 'needs_more'].includes(task.status)) return;
  state.taskBusy = true; button.disabled = true;
  const serial = state.drawerSerial;
  try {
    const result = task.status === 'not_started' ? await api(`/api/student/tasks/${task.id}/draft`, {}, 'PATCH') : await api(`/api/student/tasks/${task.id}`);
    syncTouchTask(result.task);
    if (!dialog.open || serial !== state.drawerSerial) return;
    state.activeTask = result.task;
    state.taskFeedbackData = result.task.feedbackData || ''; state.taskFeedbackName = result.task.feedbackName || '';
    modal('任务反馈', taskComponents.work(result.task), { view: `task-work-${task.id}` });
    refreshTaskIcons();
  } catch (error) {
    if (dialog.open && serial === state.drawerSerial) {
      let el = dialog.querySelector('.task-action-error');
      if (!el) { el = document.createElement('p'); el.className = 'form-error task-action-error'; el.setAttribute('role', 'alert'); button.parentElement.before(el); }
      el.textContent = error.message;
    }
  } finally { state.taskBusy = false; button.disabled = false; }
}
function taskUploadBusy(busy) {
  state.taskUploadBusy = busy;
  dialog.querySelectorAll('#save-draft,[data-submit-task],#pick-task-feedback').forEach(button => { button.disabled = busy; });
}
async function selectTaskFeedback(input) {
  const file = input.files[0]; if (!file || state.taskUploadBusy || state.taskBusy) return;
  const serial = state.drawerSerial; const preview = $('#task-feedback-preview'); const error = $('#task-submit-error');
  error.textContent = ''; taskUploadBusy(true);
  try {
    const data = await taskComponents.prepareTaskFeedback(file);
    if (!dialog.open || serial !== state.drawerSerial) return;
    state.taskFeedbackData = data; state.taskFeedbackName = file.name;
    preview.innerHTML = file.type.startsWith('video/') ? `<video src="${esc(data)}" controls></video><b>${esc(file.name)}</b>` : `<img src="${esc(data)}" alt="反馈图片预览"><b>${esc(file.name)}</b>`;
  } catch (err) {
    if (dialog.open && serial === state.drawerSerial) { state.taskFeedbackData = ''; state.taskFeedbackName = ''; input.value = ''; preview.innerHTML = '<span>尚未选择反馈文件</span>'; error.textContent = err.message; }
  } finally { taskUploadBusy(false); }
}
async function saveTask(submit) {
  if (state.taskBusy || state.taskUploadBusy || !state.activeTask) return;
  const task = state.activeTask; const error = $('#task-submit-error'); if (!error) return;
  const serial = state.drawerSerial;
  const payload = { feedbackData: state.taskFeedbackData, feedbackName: state.taskFeedbackName, feedbackNote: $('#task-feedback-note')?.value || '' };
  state.taskBusy = true; error.textContent = '';
  const controls = [...dialog.querySelectorAll('#save-draft,[data-submit-task],#pick-task-feedback')]; controls.forEach(el => { el.disabled = true; });
  try {
    const result = await api(`/api/student/tasks/${task.id}/${submit ? 'submit' : 'draft'}`, payload, submit ? 'POST' : 'PATCH');
    syncTouchTask(result.task);
    if (dialog.open && serial === state.drawerSerial) dialog.close();
    notice(submit ? '任务已提交' : '草稿已保存，任务状态已更新');
    if (state.user && !dialog.open) await page();
  } catch (err) { if (error.isConnected) error.textContent = err.message; else notice(err.message); }
  finally { state.taskBusy = false; controls.forEach(el => { el.disabled = false; }); }
}
function previewTaskResource(index) {
  const task = state.activeTask;
  const resource = task?.resources?.[index] || (task?.resourceData ? { data: task.resourceData, kind: task.resourceKind, name: task.resourceName, mime: task.resourceMime } : null);
  if (!resource?.data) return;
  const kind = taskComponents.resourceKindOf(resource);
  taskMedia.innerHTML = `<div class="dialog-header"><h2 id="task-media-title">${esc(resource.name || '任务资料')}</h2><button class="close" data-action="close-task-media" aria-label="关闭预览">×</button></div><div class="dialog-body task-media-body">${kind === 'video' ? `<video src="${esc(resource.data)}" controls autoplay></video>` : kind === 'audio' ? `<audio src="${esc(resource.data)}" controls autoplay></audio>` : `<img src="${esc(resource.data)}" alt="${esc(resource.name || '任务资料')}">`}</div>`;
  taskMedia.showModal();
}
taskMedia.addEventListener('close', () => { taskMedia.innerHTML = ''; });
dialog.addEventListener('dragover', event => {
  const zone = event.target.closest('.file-drop-zone'); if (!zone) return;
  event.preventDefault(); zone.classList.add('is-dragging');
});
dialog.addEventListener('dragleave', event => { const zone = event.target.closest('.file-drop-zone'); if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('is-dragging'); });
dialog.addEventListener('drop', event => {
  event.preventDefault(); const zone = event.target.closest('.file-drop-zone'); if (!zone) return;
  zone.classList.remove('is-dragging'); const input = zone.querySelector('input[type=file]');
  if (input && event.dataTransfer?.files.length && !state.taskUploadBusy && !state.taskBusy) { input.files = event.dataTransfer.files; if (input.id === 'feedback') selectReadingFeedback(input); else selectTaskFeedback(input); }
});
function saveReadingDraft() {
  const form = $('#checkin-form'); if (!form || !state.activeCard?.canCheckin) return;
  state.readingDrafts[state.readingCheckinDate] = { endPage: $('#end-page')?.value || '', reflection: $('#reflection')?.value || '', feedbackData: state.readingFeedbackData, feedbackName: state.readingFeedbackName };
}
function checkinForm(id, { card = null, date = null, restore = false } = {}) {
  const c = card || state.reading.cards.find(c => c.plan.id === Number(id)); if (!c) return;
  if (!restore) state.readingDrafts = {};
  state.readingCheckinDate = date || c.checkinDate || state.reading.selectedDate;
  const draft = state.readingDrafts[state.readingCheckinDate];
  state.activeCard = c; const p = c.plan; const old = c.checkin?.status === 'needs_more' ? c.checkin : null;
  state.readingFeedbackData = draft?.feedbackData || ''; state.readingFeedbackName = draft?.feedbackName || ''; state.readingUploadBusy = false;
  const current = Math.min(p.totalPages, Math.max(0, p.currentPage));
  const plannedEnd = Math.min(p.totalPages, c.expectedStartPage + Math.max(1, p.targetPages) - 1);
  const range = p.targetPages > 0 ? `<span>本次计划阅读</span><strong>第 ${c.expectedStartPage}–${plannedEnd} 页</strong>` : `<span>本次计划阅读 ${p.targetMinutes || 15} 分钟</span><strong>从第 ${c.expectedStartPage} 页开始</strong><small>按实际阅读进度填写页码</small>`;
  const cover = p.coverUrl && safeUrl(p.coverUrl) ? `<img class="book-cover" src="${safeUrl(p.coverUrl)}" alt="${esc(p.title)}封面">` : '<div class="book-cover book-cover-placeholder" aria-label="暂无封面">▤</div>';
  const upload = p.feedbackType === 'none' ? '' : `<div class="task-component reading-upload"><h3>${p.feedbackType === 'photo' ? '照片' : p.feedbackType === 'video' ? '视频' : '照片或视频'}反馈${p.feedbackType === 'optional_photo_or_video' ? '（选填）' : '（必填）'}</h3>${taskComponents.feedbackUpload({ inputId: 'feedback', inputName: 'feedback', pickerId: 'pick-reading-feedback', previewId: 'reading-feedback-preview', type: p.feedbackType, optional: p.feedbackType === 'optional_photo_or_video', data: draft?.feedbackData || old?.feedbackUrl || '', kind: draft?.feedbackData ? (draft.feedbackData.startsWith('data:video/') ? 'video' : 'image') : old?.feedbackKind || '', name: draft?.feedbackName || old?.feedbackName || '' })}<p class="hint">文件不超过 4 MB。${old?.feedbackUrl ? '已保留原文件，可重新选择。' : ''}</p></div>`;
  modal('阅读打卡', `<section class="reading-book-summary">${cover}<div><h3>${esc(p.title)}</h3><p class="hint">全书 ${p.totalPages} 页</p><p class="reading-progress-label">已读至 ${current} 页 <span>${Math.round(current / p.totalPages * 100)}%</span></p><progress max="${p.totalPages}" value="${current}" aria-label="当前阅读进度"></progress></div></section><div class="reading-checkin-date"><label for="reading-date">打卡日期</label><div class="date-control">${dateButton('reading', state.readingCheckinDate)}</div></div>${!c.canCheckin ? `<p class="reading-unavailable" role="status">${esc(c.unavailableReason)}，可选择其他日期补打卡。</p>` : `<div class="reading-page-plan">${range}</div><form id="checkin-form"><label for="end-page">本次读到第几页</label><input id="end-page" name="endPage" type="number" inputmode="numeric" min="${c.expectedStartPage}" max="${p.totalPages}" step="1" required value="${esc(draft?.endPage ?? old?.endPage ?? '')}" placeholder="可填写 ${c.expectedStartPage}–${p.totalPages} 页"><label for="reflection">阅读感想（选填）</label><textarea id="reflection" name="reflection" maxlength="600">${esc(draft?.reflection ?? old?.reflection ?? '')}</textarea>${upload}${p.needsReview ? '<p class="hint">提交后需家长审核。</p>' : ''}<p class="form-error" role="alert"></p><button type="submit" class="primary wide">提交</button></form>`}`, { view: 'reading-checkin' });
  refreshTaskIcons();
}
async function selectReadingFeedback(input) {
  const file = input.files[0]; if (!file || state.readingUploadBusy) return;
  const form = $('#checkin-form'); if (!form || form.dataset.busy) return;
  const serial = state.drawerSerial; const error = form.querySelector('.form-error');
  const controls = [...form.querySelectorAll('[type=submit],#pick-reading-feedback')];
  state.readingUploadBusy = true; controls.forEach(el => { el.disabled = true; }); error.textContent = '';
  try {
    const type = state.activeCard.plan.feedbackType;
    if (type === 'photo' && !file.type.startsWith('image/')) throw new Error('请上传图片文件');
    if (type === 'video' && !file.type.startsWith('video/')) throw new Error('请上传视频文件');
    const data = await taskComponents.prepareTaskFeedback(file);
    if (!dialog.open || serial !== state.drawerSerial) return;
    state.readingFeedbackData = data; state.readingFeedbackName = file.name;
    $('#reading-feedback-preview').innerHTML = file.type.startsWith('video/') ? `<video src="${esc(data)}" controls></video><b>${esc(file.name)}</b>` : `<img src="${esc(data)}" alt="反馈图片预览"><b>${esc(file.name)}</b>`;
  } catch (err) { if (form.isConnected && serial === state.drawerSerial) { input.value = ''; error.textContent = err.message; } }
  finally { if (serial === state.drawerSerial) { state.readingUploadBusy = false; controls.forEach(el => { el.disabled = false; }); } }
}
function passwordForm() { const back = state.drawerView === 'settings'; modal('修改密码', `<p class="hint">${state.user.mustChangePassword ? '首次登录，请修改密码。新密码至少 10 位，包含字母和数字。' : '新密码至少 10 位，包含字母和数字。'}</p><form id="password-form"><label for="current-password">当前密码</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required><label for="new-password">新密码</label><input id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="10" required><label for="confirm-password">确认新密码</label><input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="10" required><p class="form-error" role="alert"></p><button type="submit" class="primary wide">保存</button></form>`, { view: 'password', back }); }
async function entered(user) {
  state.user = user; state.date = ''; state.readingDate = ''; state.readingMonth = '';
  document.documentElement.classList.toggle('large-text', preference());
  await page('home'); if (state.user?.mustChangePassword) passwordForm();
}
document.addEventListener('click', async event => {
  const button = event.target.closest('button'); if (!button || button.disabled) return;
  try {
    if (button.dataset.homeTarget) {
      if (button.dataset.homeTarget === 'tasks') state.date = '';
      if (button.dataset.homeTarget === 'reading') { state.readingDate = ''; state.readingMonth = ''; }
      await page(button.dataset.homeTarget); window.scrollTo(0, 0); return;
    }
    if (button.dataset.action === 'close-calendar') { calendarPopover.close(); return; }
    if (button.dataset.readingMonth) { await changeReadingMonth(Number(button.dataset.readingMonth)); return; }
    if (button.dataset.calendar) { openCalendar(button.dataset.calendar); return; }
    if (button.dataset.calendarMonth) {
      const month = monthOffset(state.calendar.month, Number(button.dataset.calendarMonth));
      if (month >= state.calendar.min.slice(0, 7) && month <= state.calendar.max.slice(0, 7)) { state.calendar.month = month; renderCalendar(button.dataset.calendarMonth); }
      return;
    }
    if (button.dataset.calendarDate) { await chooseCalendarDate(button.dataset.calendarDate); return; }
    if (button.hasAttribute('data-start-task')) { await startTask(button); return; }
    if (button.hasAttribute('data-submit-task')) { await saveTask(true); return; }
    if (button.id === 'save-draft') { await saveTask(false); return; }
    if (button.id === 'pick-reading-feedback') { $('#feedback')?.click(); return; }
    if (button.id === 'pick-task-feedback') { $('#task-feedback-file')?.click(); return; }
    if (button.hasAttribute('data-preview-task-resource')) { previewTaskResource(Number(button.dataset.previewTaskResource)); return; }
    if (button.dataset.action === 'close-task-media') { taskMedia.close(); return; }
    if (button.dataset.page) { await page(button.dataset.page); window.scrollTo(0, 0); }
    else if (button.dataset.date) { state.date = button.dataset.date; await page('tasks'); }
    else if (button.dataset.task) await taskDetail(button.dataset.task);
    else if (button.dataset.checkin) checkinForm(button.dataset.checkin);
    else switch (button.dataset.action) {
      case 'captcha': await captcha(); break;
      case 'toggle-password': {
        const input = $('#password'); const showing = input.type === 'password';
        input.type = showing ? 'text' : 'password'; button.innerHTML = passwordIcon(showing);
        button.setAttribute('aria-label', showing ? '隐藏密码' : '显示密码'); button.setAttribute('aria-pressed', String(showing)); break;
      }
      case 'refresh': await page(); break;
      case 'today': state.date = ''; await page('tasks'); break;
      case 'close': dialog.close(); break;
      case 'settings': settingsPanel(); break;
      case 'completed-books': completedBooksPanel(); break;
      case 'drawer-back': settingsPanel(); break;
      case 'password': passwordForm(); break;
      case 'logout': modal('确认退出登录？', '<button class="primary wide" data-action="confirm-logout">确认退出</button>', { view: 'logout', back: state.drawerView === 'settings' }); break;
      case 'confirm-logout': await api('/api/auth/logout', {}); state.user = null; state.dashboard = null; state.reading = null; state.activeCard = null; dialog.close(); document.documentElement.classList.remove('large-text'); loginView(); break;
    }
  } catch (error) { notice(error.message); }
});
document.addEventListener('change', async event => {
  const el = event.target;
  if (el.id === 'feedback') { await selectReadingFeedback(el); return; }
  if (el.id === 'task-feedback-file') { await selectTaskFeedback(el); return; }
  if (el.id === 'large-text') { document.documentElement.classList.toggle('large-text', el.checked); try { localStorage.setItem(`student-large-text-${state.user.id}`, String(el.checked)); } catch { notice('当前浏览器无法保存偏好，本次使用仍然生效'); } }
});
document.addEventListener('submit', async event => {
  if (event.target.matches('[data-pet-form]')) return;
  event.preventDefault(); const form = event.target; if (form.dataset.busy || (form.id === 'checkin-form' && state.readingUploadBusy)) return;
  const button = form.querySelector('[type=submit]'); const errorEl = form.querySelector('.form-error');
  errorEl.textContent = ''; form.dataset.busy = 'true'; button.disabled = true;
  if (form.id === 'login-form') { button.innerHTML = '<span>正在登录…</span>'; button.setAttribute('aria-busy', 'true'); }
  try {
    const values = Object.fromEntries(new FormData(form));
    if (form.id === 'login-form') {
      const data = await api('/api/auth/login', { username: values.username.trim(), password: values.password, role: 'student', captchaId: state.captchaId, captcha: values.captcha });
      await entered(data.user);
    } else if (form.id === 'password-form') {
      if (values.newPassword !== values.confirmPassword) throw new Error('两次输入的新密码不一致');
      await api('/api/auth/change-password', { currentPassword: values.currentPassword, newPassword: values.newPassword }); state.user.mustChangePassword = false; if (state.drawerBack) settingsPanel(); else dialog.close(); notice('密码已更新');
    } else if (form.id === 'checkin-form') {
      const c = state.activeCard;
      if (!c.canCheckin) throw new Error(c.unavailableReason || '该日期不能打卡');
      const old = c.checkin?.status === 'needs_more' ? c.checkin : null;
      if (!['none', 'optional_photo_or_video'].includes(c.plan.feedbackType) && !state.readingFeedbackData && !old?.feedbackUrl) throw new Error('请上传阅读反馈');
      const result = await api('/api/student/reading/checkins', { planId: c.plan.id, checkinDate: state.readingCheckinDate, endPage: Number(values.endPage), reflection: values.reflection, feedbackData: state.readingFeedbackData, feedbackName: state.readingFeedbackName || old?.feedbackName || '' });
      dialog.close(); notice(result.checkin.status === 'pending_review' ? '已提交，待家长审核' : '打卡成功'); await page('reading');
    }
  } catch (error) { errorEl.textContent = error.message; if (form.id === 'login-form') await captcha().catch(() => {}); }
  finally { delete form.dataset.busy; button.disabled = false; if (form.id === 'login-form') { button.innerHTML = '<span>登录</span><span aria-hidden="true">→</span>'; button.removeAttribute('aria-busy'); } }
});
async function boot() {
  try {
    const { user } = await api('/api/auth/me');
    if (user.role === 'student') await entered(user);
    else loginView('当前为家长账号，请使用学生账号登录。');
  } catch { loginView(); }
}
boot();
