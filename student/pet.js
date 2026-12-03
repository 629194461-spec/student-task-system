import { SCENES, sceneIndex, rabbitArtwork, petBackgroundIndex } from './pet-appearance.js';
// 动画实验已停用：未经用户重新确认，不启用、不发布到测试或生产。
// import { PetAnimation } from './pet-animation.js';
export { SCENES, sceneIndex } from './pet-appearance.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const message = error => error instanceof TypeError ? '网络连接失败，请稍后重试' : error.message;
const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
// randomUUID is unavailable on ordinary HTTP origins; getRandomValues still works there.
export function interactionRequestId() {
  const source = globalThis.crypto;
  if (typeof source?.randomUUID === 'function') return source.randomUUID();
  if (typeof source?.getRandomValues !== 'function') throw new Error('当前浏览器不支持互动，请更新浏览器后重试');
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-');
}
export function growth(pet) {
  const level = Math.max(1, Math.min(100, pet?.level || 1));
  const spent = Array.from({length:level - 1}, (_, i) => 100 + 20 * Math.floor(i / 10)).reduce((a,b) => a+b, 0);
  const required = 100 + 20 * Math.floor((level - 1) / 10);
  return { level, required, current: Math.max(0, Math.min(required, (pet?.totalExp || 0) - spent)) };
}
const actions = [['pet','摸摸','hand','mood'], ['feed','喂食','carrot','satiety'], ['clean','清洁','bubbles','cleanliness'], ['play','玩耍','volleyball','mood']];
export class PetPage {
  constructor(options) {
    Object.assign(this, options);
    this.disposed = false; this.busy = false; this.previewLevel = null;
    this.onChange = event => {
      if (event.target.id !== 'pet-preview-level' || !this.root.contains(event.target) || this.overview.previewEnabled !== true || this.busy || this.disposed) return;
      const value = event.target.value;
      if (value !== '' && !SCENES.some(scene => scene.min === Number(value))) return;
      this.previewLevel = value === '' ? null : Number(value);
      clearTimeout(this.responseTimer); this.render();
      this.root.querySelector('#pet-preview-level')?.focus();
    };
    this.onClick = event => {
      const button = event.target.closest('[data-pet-action]');
      if (!button || button.disabled || this.disposed) return;
      this.handle(button.dataset.petAction, button.dataset.background).catch(error => { if (!this.disposed) this.notice(message(error)); });
    };
    this.onSubmit = event => { if (!event.target.matches('[data-pet-form]')) return; event.preventDefault(); this.save(event.target); };
    this.onInput = event => { if (event.target.id === 'pet-name') { this.dialog.querySelector('.pet-name-count').textContent = `${Array.from(event.target.value).length} / 12`; event.target.setCustomValidity(''); } };
    document.addEventListener('click', this.onClick);
    document.addEventListener('submit', this.onSubmit);
    document.addEventListener('input', this.onInput);
    document.addEventListener('change', this.onChange);
  }
  displayPet() {
    if (this.previewLevel === null || this.overview.previewEnabled !== true) return this.overview.pet;
    const level = this.previewLevel;
    const stage = this.overview.stages.find(item => level >= item.minLevel && level <= item.maxLevel);
    return {
      ...(this.overview.pet || { nickname:'星环兔', species:{name:'星环兔'}, daily:{mood:60,satiety:60,cleanliness:60}, inventory:{basicFood:0} }),
      level, stage, backgroundCode:null,
      totalExp:Array.from({length:level - 1}, (_, i) => 100 + 20 * Math.floor(i / 10)).reduce((sum, value) => sum + value, 0)
    };
  }
  previewControl() {
    if (this.overview.previewEnabled !== true) return '';
    return `<label class="pet-preview-control"><span>测试预览</span><select id="pet-preview-level" aria-label="预览宠物等级"><option value="" ${this.previewLevel === null ? 'selected' : ''}>实际等级</option>${SCENES.map(scene => `<option value="${scene.min}" ${this.previewLevel === scene.min ? 'selected' : ''}>Lv.${scene.min} · ${scene.min === 100 ? '满级' : esc(this.overview.stages.find(stage => scene.min >= stage.minLevel && scene.min <= stage.maxLevel)?.name || '')}</option>`).join('')}</select></label>`;
  }
  render() {
    // this.animation?.dispose();
    this.layoutObserver?.disconnect();
    const pet = this.displayPet(), g = growth(pet), index = petBackgroundIndex(pet);
    this.root.innerHTML = `<section class="pet-page" data-preview="${this.previewLevel !== null}"><header class="pet-heading"><h1>我的萌宠</h1><div class="pet-heading-tools">${this.previewControl()}${pet ? '<div class="pet-heading-growth"></div>' : ''}${pet && this.previewLevel === null ? `<button class="secondary" data-pet-action="wardrobe">${icon('palette')}装扮</button><button class="secondary" data-pet-action="growth">${icon('chart-no-axes-combined')}成长记录</button>` : ''}</div></header>
      <div class="pet-stage" data-scene="${index}">
        <div class="pet-world" aria-hidden="true"><div class="pet-backdrop"></div><div class="pet-ground-shadow"></div><img class="pet-illustration" src="${rabbitArtwork(g.level)}" width="768" height="768" alt=""></div>
        <div class="pet-stage-top"><div class="pet-profile-slot">${!pet ? `<span class="pet-scene-label">${icon('map-pin')}<span>${SCENES[index].name}</span></span>` : ''}</div></div>
        <div class="pet-response" role="status" aria-live="polite"></div>
        <div class="pet-stage-bottom">${pet ? '<div class="pet-vitals"></div>' : ''}</div>
      </div>${pet ? `<div class="pet-action-dock" aria-label="宠物互动">${actions.map(([type, label, symbol]) => `<button class="pet-action pet-action-${type}" data-pet-action="${type}"><span class="pet-action-icon">${icon(symbol)}</span><span>${label}</span>${type === 'feed' ? '<small class="pet-food-count"></small>' : ''}</button>`).join('')}</div><p class="pet-dock-note"></p>` : `<div class="pet-welcome"><div><h2>星环兔</h2><p>Lv.1 · 幼崽期</p></div>${this.overview.enabled ? '<button class="primary" data-pet-action="adopt">领取宠物</button>' : '<p class="pet-paused">请家长开启萌宠</p>'}</div>`}</section>`;
    const stage = this.root.querySelector('.pet-stage');
    stage.style.setProperty('--scene-x', `${index % 3 * 50}%`);
    stage.style.setProperty('--scene-y', `${index < 3 ? 0 : 100}%`);
    this.sync(); this.icons();
    const world = this.root.querySelector('.pet-world');
    // this.animation = new PetAnimation(world);
    // Fit the static scene artwork to each screen size.
    const fitBackdrop = () => {
      const width = Math.max(world.clientWidth, world.clientHeight * 4 / 3);
      const backdrop = world.querySelector('.pet-backdrop');
      backdrop.style.width = `${width}px`; backdrop.style.height = `${width * 3 / 4}px`;
    };
    this.layoutObserver = new ResizeObserver(fitBackdrop);
    this.layoutObserver.observe(world); fitBackdrop();
  }
  sync() {
    const pet = this.displayPet(); if (!pet || this.disposed) return;
    const g = growth(pet), index = petBackgroundIndex(pet), stage = this.root.querySelector('.pet-stage');
    stage.dataset.petStage = sceneIndex(g.level);
    stage.dataset.scene = index; stage.style.setProperty('--scene-x', `${index % 3 * 50}%`); stage.style.setProperty('--scene-y', `${index < 3 ? 0 : 100}%`);
    const illustration = this.root.querySelector('.pet-illustration'), artwork = rabbitArtwork(g.level);
    if (illustration.getAttribute('src') !== artwork) illustration.src = artwork;
    this.root.querySelector('.pet-profile-slot').innerHTML = `<div class="pet-profile-card"><div class="pet-name-row"><strong>${esc(pet.nickname)}</strong><span class="pet-level">Lv.${g.level}</span></div><span class="pet-scene-label">${icon('map-pin')}<span>${SCENES[index].name}</span></span></div>`;
    this.root.querySelector('.pet-heading-growth').innerHTML = `<div class="pet-exp-label"><span>${esc(pet.stage.name)}</span><b>${g.level === 100 ? '已满级' : `${g.current} / ${g.required}`}</b></div><progress max="${g.required}" value="${g.level === 100 ? g.required : g.current}" aria-label="成长经验"></progress>`;
    this.root.querySelector('.pet-vitals').innerHTML = [['mood','心情','heart'],['satiety','饱足','carrot'],['cleanliness','整洁','droplets']].map(([key, label, symbol]) => `<span class="pet-vital pet-vital-${key}">${icon(symbol)}${label}<b>${pet.daily[key]}</b></span>`).join('');
    this.root.querySelector('.pet-food-count').textContent = `× ${pet.inventory.basicFood}`;
    this.root.querySelectorAll('.pet-action').forEach(button => { button.disabled = this.previewLevel !== null || this.busy || !this.overview.enabled || (button.dataset.petAction === 'feed' && pet.inventory.basicFood < 1); button.setAttribute('aria-busy', String(this.busy)); });
    const previewSelect = this.root.querySelector('#pet-preview-level');
    if (previewSelect) previewSelect.disabled = this.busy;
    this.root.querySelector('.pet-dock-note').textContent = this.previewLevel !== null ? '仅预览形象和场景；选择“实际等级”恢复互动。' : !this.overview.enabled ? '互动已暂停，请家长开启萌宠' : pet.inventory.basicFood < 1 ? '食物用完了，完成任务可获得食物。' : '';
    this.icons();
  }
  async handle(action, backgroundCode) {
    if (this.previewLevel !== null) return;
    if (action === 'adopt' || action === 'rename') { await this.openForm(action); return; }
    if (action === 'wardrobe') { if (this.busy) return; this.openWardrobe(); return; }
    if (action === 'background') { await this.saveBackground(backgroundCode); return; }
    if (action === 'growth') { await this.openGrowth(); return; }
    if (!actions.some(item => item[0] === action) || this.busy || this.backgroundBusy || !this.overview.enabled) return;
    this.busy = true;
    try {
      this.sync();
      const before = this.overview.pet.totalExp;
      // Retain the request ID after an ambiguous network failure, so retrying cannot feed twice.
      this.pendingIds ||= {};
      const requestId = this.pendingIds[action] ||= interactionRequestId();
      const result = await this.api('/api/student/pet/interactions', { type: action, requestId });
      delete this.pendingIds[action]; if (this.disposed) return;
      this.overview = result.pet;
      this.sync();
      const added = Math.max(0, result.pet.pet.totalExp - before);
      const text = !result.applied && !result.alreadyDone ? '已经很满足啦' : ({pet:'摸摸头',feed:'吃饱啦',clean:'洗干净啦',play:'一起玩！'}[action]);
      this.root.querySelector('.pet-response').textContent = `${text}${added ? ` · 经验 +${added}` : ''}`;
      clearTimeout(this.responseTimer);
      // 动画调用保留备查；当前仅显示文字并更新状态/奖励。
      // if (['pet','feed','play'].includes(action)) await this.animation.play(action);
      if (!this.disposed) this.responseTimer = setTimeout(() => { if (!this.disposed) this.root.querySelector('.pet-response').textContent = ''; }, 3500);
    } catch (error) {
      if (!this.disposed) {
        this.notice(message(error));
        try { const latest = await this.api('/api/student/pet'); if (!this.disposed) this.overview = latest.pet; } catch { /* Keep retry available. */ }
      }
    } finally { this.busy = false; if (!this.disposed) this.sync(); }
  }
  async openForm(kind) {
    const adopting = kind === 'adopt';
    let species = this.overview.pet?.species;
    if (adopting) {
      this.modal('领取宠物', '<p class="pet-drawer-loading">正在加载…</p>', {view:'pet-adopt'});
      const marker = this.dialog.querySelector('.pet-drawer-loading');
      try {
        const data = await this.api('/api/student/pets/adoption');
        if (this.disposed || !marker.isConnected || !this.dialog.open) return;
        if (!data.enabled) throw new Error('请家长开启萌宠');
        if (data.adopted) { this.overview = (await this.api('/api/student/pet')).pet; if (!this.disposed) { this.dialog.close(); this.render(); } return; }
        species = data.species.find(item => item.available);
        if (!species) throw new Error('暂无可领取的宠物');
      } catch (error) { if (marker.isConnected) { marker.textContent = message(error); marker.setAttribute('role','alert'); } return; }
    }
    this.adoptionSpecies = species;
    const pet = this.overview.pet, g = growth(pet);
    this.modal(adopting ? '领取宠物' : '萌宠资料', `<div class="pet-drawer-profile"><img src="${rabbitArtwork(adopting ? 1 : g.level)}" alt="星环兔"><h3>${esc(adopting ? species.name : pet.nickname)}</h3><p>${esc(species.name)} · ${adopting ? '幼崽期' : esc(pet.stage.name)}</p><span class="pet-level">Lv.${g.level}</span></div>${adopting ? '' : `<div class="pet-drawer-growth"><span>成长经验</span><b>${g.level === 100 ? '已满级' : `${g.current} / ${g.required}`}</b></div>`}<form data-pet-form="${kind}"><label for="pet-name">宠物名字</label><input id="pet-name" name="nickname" value="${esc(adopting ? '小星' : pet.nickname)}" maxlength="24" autocomplete="off" required aria-describedby="pet-name-count"><div class="pet-name-count" id="pet-name-count">${Array.from(adopting ? '小星' : pet.nickname).length} / 12</div><p class="form-error" role="alert"></p><div class="pet-form-actions"><button type="button" class="secondary" data-action="close">取消</button><button type="submit" class="primary">${adopting ? '领取' : '保存'}</button></div></form>`, {view:`pet-${kind}`});
  }
  async save(form) {
    if (form.dataset.busy || this.disposed || this.previewLevel !== null) return;
    const name = form.elements.nickname.value.trim(), error = form.querySelector('.form-error');
    if (!name || Array.from(name).length > 12 || /https?:\/\//i.test(name)) { error.textContent = '请输入 1–12 个字符的名字'; return; }
    form.dataset.busy = 'true'; const button = form.querySelector('[type=submit]'); button.disabled = true; error.textContent = '';
    const adopting = form.dataset.petForm === 'adopt';
    try {
      const result = await this.api(adopting ? '/api/student/pets/adopt' : '/api/student/pet', adopting ? {speciesCode:this.adoptionSpecies.code,nickname:name} : {nickname:name}, adopting ? 'POST' : 'PATCH');
      if (this.disposed) return;
      this.overview = result.pet;
      if (form.isConnected && this.dialog.open) this.dialog.close();
      if (adopting) this.render(); else this.sync();
      this.notice(adopting ? '领取成功' : '名字已保存');
    } catch (err) { if (form.isConnected) error.textContent = message(err); }
    finally { delete form.dataset.busy; button.disabled = false; }
  }
  openWardrobe() {
    if (!this.overview.pet) return;
    this.modal('装扮', '<div class="pet-wardrobe"></div>', {view:'pet-wardrobe'});
    this.renderWardrobe();
  }
  renderWardrobe() {
    const root = this.dialog.querySelector('.pet-wardrobe');
    if (!root || !this.dialog.open || this.disposed) return;
    const pet = this.overview.pet, current = petBackgroundIndex(pet), automatic = pet.backgroundCode === null;
    root.innerHTML = `<div class="pet-wardrobe-heading"><h3>场景背景</h3><button class="secondary" data-pet-action="background" data-background="auto" aria-pressed="${automatic}" ${this.backgroundBusy || automatic ? 'disabled' : ''}>${icon('sparkles')}随等级切换${automatic ? ' · 已开启' : ''}</button></div><div class="pet-background-grid">${SCENES.map((scene, index) => {
      const locked = pet.level < scene.min, selected = index === current;
      return `<article class="pet-background-card${selected ? ' is-selected' : ''}${locked ? ' is-locked' : ''}"><div class="pet-background-image" data-scene-thumb="${index}" role="img" aria-label="${esc(scene.name)}">${selected ? '<span class="pet-background-badge">使用中</span>' : ''}</div><div class="pet-background-copy"><h4>${esc(scene.name)}</h4><div><span>Lv.${scene.min}${locked ? ' 解锁' : ' · 已解锁'}</span><button class="${selected ? 'secondary' : 'primary'}" data-pet-action="background" data-background="${scene.artwork}" ${locked || this.backgroundBusy || (selected && !automatic) ? 'disabled' : ''} aria-label="${locked ? '尚未解锁' : '使用'}${esc(scene.name)}">${locked ? icon('lock-keyhole') + '未解锁' : selected ? '使用中' : '使用'}</button></div></div></article>`;
    }).join('')}</div><p class="form-error" role="alert"></p>`;
    root.querySelectorAll('[data-scene-thumb]').forEach(image => {
      const index = Number(image.dataset.sceneThumb);
      image.style.backgroundPosition = `${index % 3 * 50}% ${index < 3 ? 0 : 100}%`;
    });
    this.icons();
  }
  async saveBackground(code) {
    if (this.backgroundBusy || this.busy || this.disposed) return;
    const selected = SCENES.find(scene => scene.artwork === code);
    if (code !== 'auto' && (!selected || selected.min > this.overview.pet.level)) return;
    this.backgroundBusy = true;
    const marker = this.dialog.querySelector('.pet-wardrobe');
    this.renderWardrobe();
    try {
      const result = await this.api('/api/student/pet/background', {backgroundCode:code === 'auto' ? null : code}, 'PUT');
      if (this.disposed) return;
      this.overview = result.pet; this.sync();
      this.notice('背景已更新');
    } catch (error) {
      if (marker?.isConnected && this.dialog.open) marker.querySelector('.form-error').textContent = message(error);
      else if (!this.disposed) this.notice(message(error));
    } finally {
      this.backgroundBusy = false;
      if (marker?.isConnected && this.dialog.open && !this.disposed) {
        const error = marker.querySelector('.form-error').textContent;
        this.renderWardrobe();
        marker.querySelector('.form-error').textContent = error;
      }
    }
  }
  async openGrowth() {
    this.modal('成长记录', '<div class="pet-growth-loading" role="status">正在加载…</div>', {view:'pet-growth'});
    const marker = this.dialog.querySelector('.pet-growth-loading');
    try {
      const {pet: overview} = await this.api('/api/student/pet/growth');
      if (this.disposed || !marker.isConnected || !this.dialog.open) return;
      const pet = overview.pet, g = growth(pet);
      // Lv.100 has its own artwork, though it shares the guardian business stage.
      const stages = SCENES.map((scene, index) => ({
        ...scene, location: scene.name, max: (SCENES[index + 1]?.min ?? 101) - 1,
        name: scene.min === 100 ? '满级' : overview.stages.find(stage => scene.min >= stage.minLevel && scene.min <= stage.maxLevel)?.name || '',
        current: index === sceneIndex(g.level)
      }));
      marker.outerHTML = `<div class="pet-growth-summary"><div class="pet-growth-identity"><img src="${rabbitArtwork(g.level)}" alt="${esc(pet.stage.name)}萌兔"><div><h3>${esc(pet.nickname)}</h3><p>${esc(pet.species.name)} · ${esc(pet.stage.name)}</p></div><button class="secondary pet-edit-name" data-pet-action="rename" aria-label="修改宠物名字">${icon('pencil')}编辑</button></div><div class="pet-growth-experience"><div class="pet-exp-label"><span class="pet-level">Lv.${g.level}</span><b>${g.level === 100 ? '已满级' : `${g.current} / ${g.required}`}</b></div><progress max="${g.required}" value="${g.level === 100 ? g.required : g.current}" aria-label="成长经验"></progress><p class="pet-growth-total"><span>累计经验</span><b>${pet.totalExp}</b></p></div></div><h3>成长阶段</h3><ol class="pet-stage-list">${stages.map(stage => `<li class="${stage.current ? 'is-current' : ''}" ${stage.current ? 'aria-current="step"' : ''}>${stage.current ? '<span class="pet-current-stage">当前</span>' : ''}<img src="${rabbitArtwork(stage.min)}" alt="${esc(stage.name)}萌兔" width="120" height="120"><strong>${esc(stage.name)}</strong><b>${stage.min === 100 ? 'Lv.100' : `Lv.${stage.min}–${stage.max}`}</b><small>${esc(stage.location)}</small></li>`).join('')}</ol><h3>最近记录</h3>${overview.ledger.length ? `<ul class="pet-ledger">${overview.ledger.slice(0, 10).map(item => `<li><div><strong>${esc(item.reason)}</strong><time>${esc(item.businessDate)}</time></div><b>+${item.delta}</b></li>`).join('')}</ul>` : '<p class="hint">还没有成长记录</p>'}`;
      this.icons();
    } catch (error) { if (marker.isConnected) marker.innerHTML = `<p class="form-error" role="alert">${esc(message(error))}</p><button class="secondary" data-pet-action="growth">重试</button>`; }
  }
  dispose() {
    this.disposed = true; clearTimeout(this.responseTimer);
    // this.animation?.dispose();
    this.layoutObserver?.disconnect();
    document.removeEventListener('click', this.onClick); document.removeEventListener('submit', this.onSubmit); document.removeEventListener('input', this.onInput);
    document.removeEventListener('change', this.onChange);
  }
}
