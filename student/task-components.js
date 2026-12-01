/* Task details and feedback controls shared by both student clients. */
window.TaskComponents = (() => {
const statusMeta = { not_started: ['waiting', '等待开始', '开始任务'], in_progress: ['draft', '进行中', '继续任务'], pending_review: ['waiting', '待审核', '等待审核'], completed: ['done', '已完成', '已完成'], needs_more: ['draft', '待补充', '补充反馈'] };

const categoryIcons = [
  ['assets/category-icons/chinese-book.png', '语文学习'],
  ['assets/category-icons/math-blocks.png', '数学思维'],
  ['assets/category-icons/english-bubble.png', '英语学习'],
  ['assets/category-icons/reading-book.png', '阅读时光'],
  ['assets/category-icons/sport-shoe.png', '健康运动'],
  ['assets/category-icons/science-flask.png', '科学探索'],
  ['assets/category-icons/art-palette.png', '创意美术'],
  ['assets/category-icons/music-note.png', '音乐艺术'],
  ['assets/category-icons/health-apple.png', '健康生活'],
  ['assets/category-icons/school-backpack.png', '学习习惯']
];

function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]); }

function multilineText(value, fallback = '') { return escapeHtml(value || fallback).replace(/\r?\n/g, '<br>'); }

function icon(name, className = '') { return `<i data-lucide="${escapeHtml(name)}"${className ? ` class="${escapeHtml(className)}"` : ''}></i>`; }

function isCategoryIcon(value) { return categoryIcons.some(([path]) => path === value); }

function categoryIconMarkup(value) { return isCategoryIcon(value) ? `<img src="${escapeHtml('/' + value)}" alt="" />` : escapeHtml(value || '✦'); }

function resourceKindOf(resource) {
  const mime = (resource?.mime || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  const extension = (resource?.name || '').toLowerCase().split('.').pop();
  if (['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'weba', 'flac'].includes(extension)) return 'audio';
  return resource?.kind || 'file';
}

const weekdayNames = ['', '一', '二', '三', '四', '五', '六', '日'];

function recurringLabel(task) {
  if (!task?.isRecurring) return '';
  if (task.repeatPattern === 'daily') return '每天重复';
  const days = (task.repeatWeekdays || []).map(day => weekdayNames[day]).filter(Boolean).join('、');
  return days ? `每周${days}重复` : '每周重复';
}

function taskResourceMarkup(task, title = '任务资料') {
  if (!task.hasResource) return '';
  const resources = task.resources?.length ? task.resources : [{ name: task.resourceName, kind: task.resourceKind, data: task.resourceData }];
  return `<section class="task-resource-section"><h3>${escapeHtml(title)} <small>${resources.length} 个文件</small></h3><div class="task-resource-list">${resources.map((resource, index) => {
    const kind = resourceKindOf(resource);
    const name = resource.name || (kind === 'video' ? '任务视频' : kind === 'audio' ? '任务语音' : kind === 'image' ? '任务图片' : '任务文件');
    const media = kind === 'image' ? `<img src="${escapeHtml(resource.data)}" alt="${escapeHtml(name)}预览" />` : kind === 'audio' ? `<audio src="${escapeHtml(resource.data)}" controls preload="metadata" aria-label="${escapeHtml(name)}"></audio>` : kind === 'video' ? `<video src="${escapeHtml(resource.data)}" controls preload="metadata" aria-label="${escapeHtml(name)}"></video>` : `<span class="resource-file-icon">${icon('file')}</span>`;
    const preview = kind === 'file' ? '' : `<button type="button" class="resource-action-button" data-preview-task-resource="${index}">${icon('eye')}<span>预览</span></button>`;
    const download = resource.data ? `<a class="resource-action-button resource-download-button" href="${escapeHtml(resource.data)}" download="${escapeHtml(name)}">${icon('download')}<span>下载</span></a>` : '';
    return `<article class="task-resource-card">${media}<span class="task-resource-copy"><b>${escapeHtml(name)}</b><small>${kind === 'video' ? '视频资料·可播放' : kind === 'audio' ? '语音资料·可播放' : kind === 'image' ? '图片资料' : '学习文件'}</small></span><span class="task-resource-actions">${preview}${download}</span></article>`;
  }).join('')}</div></section>`;
}

function taskDetailStatus(task) { return (statusMeta[task.status] || statusMeta.not_started)[1]; }
function statusBadge(status, label) {
  const key = Object.hasOwn(statusMeta, status) ? status : 'not_started';
  return `<span class="pill task-status-badge task-status-${key}">${escapeHtml(label ?? statusMeta[key][1])}</span>`;
}

function feedbackTypeLabel(type) { return ({ photo_or_video: '图片或视频', optional_photo_or_video: '图片或视频（选填）', photo: '仅图片', video: '仅视频', none: '无需反馈' })[type] || '图片或视频'; }

function taskDetailFacts(task, includeStudent = false) {
  const schedule = task.isRecurring ? `<p class="task-schedule-fact"><b>重复规则</b>${escapeHtml(recurringLabel(task))} · ${escapeHtml(task.seriesStartDate)} 至 ${escapeHtml(task.seriesEndDate)}</p>` : task.isDateRange ? `<p class="task-schedule-fact"><b>完成期限</b>${escapeHtml(task.availableStartDate)} 至 ${escapeHtml(task.availableEndDate)}，可提前开始，需在结束日期前完成</p>` : '';
  return `<div class="review-task-details task-detail-facts">${includeStudent ? `<p><b>学生</b>${escapeHtml(task.studentName || '未知学生')}</p>` : ''}<p><b>${task.isDateRange ? '截止日期' : '任务日期'}</b>${escapeHtml(task.date)}</p><p><b>当前状态</b>${statusBadge(task.status)}</p><p><b>预计时长</b>${task.duration || 0} 分钟</p><p><b>奖励星星</b>${task.stars || 0} 颗</p><p class="task-detail-feedback-fact"><b>反馈与审核</b>${feedbackTypeLabel(task.feedbackType)} · ${task.needsReview ? '需要家长审核' : '无需审核'}</p>${schedule}<p class="task-detail-description"><b>任务说明</b>${multilineText(task.detail, '暂无任务说明')}</p></div>`;
}

async function prepareTaskFeedback(file) {
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm'];
  if (!allowed.includes(file.type)) throw new Error('请上传 JPG、PNG、WebP、MP4 或 WebM 文件');
  if (file.size > 4 * 1024 * 1024) throw new Error('反馈文件不能超过 4 MB');
  if (file.type.startsWith('video/')) return await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('视频读取失败')); reader.readAsDataURL(file); });
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  const data = canvas.toDataURL('image/jpeg', 0.82);
  if (data.length > 5.4 * 1024 * 1024) throw new Error('图片处理后仍过大，请选择较小的图片');
  return data;
}

function detail(task, currentDate) {
    const canWork = ['not_started', 'in_progress', 'needs_more'].includes(task.status);
    const [, , action] = statusMeta[task.status] || statusMeta.not_started;
    const actionLabel = Boolean((task.isDateRange ? task.availableEndDate : task.date) < currentDate) ? '补交完成' : action;
    const resultNote = task.status === 'completed' && task.encouragement ? `<p class="feedback-note"><b>家长鼓励</b>${escapeHtml(task.encouragement)}</p>` : '';
    return `<div class="modal-content task-component"><p class="eyebrow task-dialog-category">${categoryIconMarkup(task.icon)} ${escapeHtml(task.category)}</p><h2>${escapeHtml(task.title)}</h2>${taskDetailFacts(task)}${taskResourceMarkup(task)}${resultNote}${canWork ? `<div class="modal-actions"><button class="primary-button" data-start-task="${task.id}">${actionLabel}</button></div>` : ''}</div>`;
}


function feedbackUpload({ inputId = 'task-feedback-file', inputName = '', pickerId = 'pick-task-feedback', previewId = 'task-feedback-preview', type = 'photo_or_video', optional = false, data = '', kind = '', name = '', extra = '' } = {}) {
  const accept = type === 'photo' ? 'image/*' : type === 'video' ? 'video/mp4,video/webm' : 'image/*,video/mp4,video/webm';
  const savedPreview = data ? (kind === 'video' ? `<video src="${escapeHtml(data)}" controls></video><b>${escapeHtml(name || '已保存的视频')}</b>` : `<img src="${escapeHtml(data)}" alt="已保存的反馈图片" /><b>${escapeHtml(name || '已保存的图片')}</b>`) : '<span>尚未选择反馈文件</span>';
  return `<div class="task-feedback-upload file-drop-zone" data-file-drop-target="${escapeHtml(inputId)}"><input id="${escapeHtml(inputId)}" ${inputName ? `name="${escapeHtml(inputName)}"` : ''} type="file" accept="${accept}" hidden /><div class="feedback-drop-copy">${icon('upload-cloud')}<span>${optional ? '' : '<b class="required-mark" aria-hidden="true">*</b>'}拖拽图片或视频到这里${optional ? '（选填）' : ''}</span></div><button type="button" class="secondary-button" id="${escapeHtml(pickerId)}">选择图片或视频</button><div id="${escapeHtml(previewId)}" class="feedback-upload-preview">${savedPreview}</div>${extra}</div>`;
}

function work(task) {
  const [, , action] = statusMeta[task.status] || statusMeta.not_started;
  const readonly = ['completed', 'pending_review'].includes(task.status);
  const optionalFeedback = task.feedbackType === 'optional_photo_or_video';
  const feedback = task.feedbackType === 'none' ? `<div class="no-feedback-note">此任务不需要上传反馈，完成后直接提交即可。</div><label class="task-note-label">补充说明<textarea id="task-feedback-note" maxlength="300" placeholder="可以写下完成过程或心得（选填）">${escapeHtml(task.feedbackNote)}</textarea></label>` : feedbackUpload({ type: task.feedbackType, optional: optionalFeedback, data: task.feedbackData, kind: task.feedbackKind, name: task.feedbackName, extra: `<label>补充说明<textarea id="task-feedback-note" maxlength="300" placeholder="可以写下完成过程或心得（选填）">${escapeHtml(task.feedbackNote)}</textarea></label>` });
  return `<div class="modal-content task-component"><p class="eyebrow task-dialog-category">${categoryIconMarkup(task.icon)} ${escapeHtml(task.category)}</p><h2>${escapeHtml(task.title)}</h2><p class="task-detail-description">${multilineText(task.detail, '暂无任务说明')}</p>${taskResourceMarkup(task)}<div class="modal-summary"><p>预计 ${task.duration || 15} 分钟</p><p>完成后可获得 ⭐ ${task.stars} 颗星星</p><p>${task.feedbackType === 'none' ? '不需要提交反馈' : optionalFeedback ? '可选提交学习反馈' : '需要提交学习反馈'}</p></div>${readonly ? `<div class="no-feedback-note">${task.status === 'completed' ? '该任务已经完成。' : '反馈已提交，正在等待家长审核。'}</div>` : `${feedback}<p class="login-error" id="task-submit-error"></p><div class="modal-actions"><button class="secondary-button" id="save-draft">保存草稿</button><button class="primary-button" data-submit-task="${task.id}">${action === '补充反馈' ? '确认补充' : '确认提交'}</button></div>`}</div>`;
}

return { feedbackUpload, statusBadge, detail, work, taskResourceMarkup, taskDetailFacts, prepareTaskFeedback, categoryIconMarkup, resourceKindOf };
})();
