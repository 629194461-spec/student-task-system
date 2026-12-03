import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = await mkdtemp(join(tmpdir(), 'student-pet-test-'));
const base = `http://127.0.0.1:${process.env.TEST_PORT || '4199'}`;
const browserBase = process.env.TEST_HTTP_ORIGIN === '1' ? base.replace('127.0.0.1','pet-http.test') : base;
let server = spawn(process.execPath, ['server.mjs'], {cwd:resolve(import.meta.dirname,'..'),env:{...process.env,DATA_DIR:dir,HOST:'127.0.0.1',PORT:process.env.TEST_PORT || '4199',NODE_ENV:'test'},stdio:'inherit'});
let browser, db;
async function api(path, body, cookie, method='POST') {
  const response=await fetch(base+path,{headers:{'content-type':'application/json',...(cookie ? {cookie}: {})},...(body===undefined ? {} : {method,body:JSON.stringify(body)})});
  const data=response.status===204 ? {} : await response.json();assert.ok(response.ok,`${path}: ${JSON.stringify(data)}`);return {data,cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
async function login(username,password,role) { const {data:c}=await api('/api/auth/captcha');return api('/api/auth/login',{username,password,role,captchaId:c.id,captcha:[...c.svg.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map(m=>m[1]).join('')}); }
try {
  let ready=false; for(let i=0;i<100;i++){try{await fetch(base+'/student');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
  for(const path of ['/student/petting-cocos/embed.html','/student/petting-cocos/index.html?action=feed','/student/pet-animation.js','/animation/petting/preview.js']) {
    const response=await fetch(base+path);assert.equal(response.status,404,'animation draft must not be served: '+path);
    assert.equal(response.headers.get('x-frame-options'),'DENY');
  }
  const {cookie:admin}=await login('admin','admin@2026','parent');
  const {data:{student}}=await api('/api/parent/students',{displayName:'小禾',username:'pet_ui',password:'Student2026A',grade:'三年级',parentIds:[]},admin);
  const {cookie}=await login('pet_ui','Student2026A','student');
  await api('/api/auth/change-password',{currentPassword:'Student2026A',newPassword:'Student2026B'},cookie);
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:process.env.TEST_HTTP_ORIGIN === '1' ? ['--host-resolver-rules=MAP pet-http.test 127.0.0.1','--no-proxy-server'] : []});
  const context=await browser.newContext({viewport:{width:1024,height:768},hasTouch:true});
  await context.addCookies([{name:cookie.split('=')[0],value:cookie.slice(cookie.indexOf('=')+1),url:browserBase}]);
  const page=await context.newPage(), errors=[], modelRequests=[], animationRequests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/petting-cocos|pet-animation\.js/.test(r.url()))animationRequests.push(r.url());});page.on('request',r=>{if(/pet-scene\.js|pet-model\.js|\.glb|\/vendor\/three\/|\.gif/.test(r.url()))modelRequests.push(r.url());});
  await page.goto(browserBase+'/student');
  if(process.env.TEST_HTTP_ORIGIN === '1') assert.deepEqual(await page.evaluate(()=>({secure:isSecureContext,uuid:typeof crypto.randomUUID,random:typeof crypto.getRandomValues})),{secure:false,uuid:'undefined',random:'function'});
  await page.locator('[data-page=pet]').click();
  await page.getByText('请家长开启萌宠',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-pet-action=adopt]').count(),0);
  assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.previewEnabled,true);
  await page.locator('#pet-preview-level').selectOption('100');
  assert.equal(await page.locator('#content .pet-level').textContent(),'Lv.100');
  assert.equal(await page.locator('.pet-action:disabled').count(),4);
  assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.pet,null,'preview before adoption creates no pet');
  await page.locator('#pet-preview-level').selectOption('');
  await page.getByText('请家长开启萌宠',{exact:true}).waitFor();
  await api(`/api/parent/students/${student.id}/pet-settings`,{enabled:true,dailyMinutes:10},admin,'PUT');
  await page.locator('[data-page=pet]').click();await page.waitForFunction(()=>{const image=document.querySelector('.pet-illustration');return image?.complete && image.naturalWidth>0;});
  await page.screenshot({path:'/tmp/student-pet-empty.png'});
  await page.locator('[data-pet-action=adopt]').click();
  await page.locator('[data-pet-form=adopt]').waitFor();
  await page.waitForFunction(()=>{const d=document.querySelector('#detail');return d.open && Math.abs(d.getBoundingClientRect().right-innerWidth)<1});
  await page.screenshot({path:'/tmp/student-pet-adopt.png'});
  await page.locator('#pet-name').fill('小星');await page.locator('[data-pet-form] [type=submit]').click();
  await page.locator('.pet-profile-card').waitFor();await page.waitForFunction(()=>{const image=document.querySelector('.pet-illustration');return image?.complete && image.naturalWidth>0;});
  assert.ok(await page.locator('[data-pet-action=feed]').isDisabled());
  await page.locator('[data-pet-action=wardrobe]').click();
  await page.locator('.pet-background-card').first().waitFor();
  assert.equal(await page.locator('.pet-background-card').count(),6);
  assert.equal(await page.locator('.pet-background-card.is-locked button:disabled').count(),5);
  assert.equal(await page.locator('.pet-background-card.is-selected').count(),1);
  await page.locator('#detail').getByRole('button',{name:'关闭',exact:true}).click();
  const beforePreview=(await api('/api/student/pet',undefined,cookie)).data.pet.pet;
  const previewWrites=[];const trackPreview=r=>{if(r.method()!=='GET' && r.url().includes('/api/'))previewWrites.push(r.url());};page.on('request',trackPreview);
  for(const [level,artwork] of [[1,'hatchling'],[10,'companion'],[30,'explorer'],[60,'shining'],[90,'guardian'],[100,'guardian-max']]) {
    await page.locator('#pet-preview-level').selectOption(String(level));
    assert.equal(await page.locator('#content .pet-level').textContent(),'Lv.'+level);
    assert.ok((await page.locator('.pet-illustration').getAttribute('src')).endsWith('/'+artwork+'.webp'));
    assert.equal(await page.locator('.pet-action:disabled').count(),4);
    assert.equal(await page.locator('[data-pet-action=rename]').count(),0);
  }
  await page.screenshot({path:'/tmp/student-pet-test-preview.png'});
  await page.locator('#pet-preview-level').selectOption('');
  page.off('request',trackPreview);assert.deepEqual(previewWrites,[],'preview never sends a mutation');
  assert.deepEqual((await api('/api/student/pet',undefined,cookie)).data.pet.pet,beforePreview,'real pet data is unchanged by preview');
  assert.equal(await page.locator('#content .pet-level').textContent(),'Lv.1');
  assert.ok(!(await page.locator('[data-pet-action=pet]').isDisabled()));

  assert.equal(await page.locator('.pet-stage [data-pet-action=rename],.pet-stage progress').count(),0,'scene has no edit button or large progress card');
  assert.ok(await page.locator('.pet-profile-card').evaluate(el=>el.getBoundingClientRect().height<110),'scene card is compact');
  await page.screenshot({path:'/tmp/student-pet-home-1024.png'});
  assert.ok(await page.locator('.pet-action-dock').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'all interaction buttons fit iPad landscape');
  await page.locator('[data-pet-action=growth]').click();
  await page.locator('.pet-growth-summary [data-pet-action=rename]').click();await page.locator('#pet-name').fill('兔'.repeat(13));
  await page.locator('[data-pet-form] [type=submit]').click();await page.getByText('请输入 1–12 个字符的名字').waitFor();
  await page.locator('#pet-name').fill('星星兔');await page.locator('[data-pet-form] [type=submit]').click();
  await page.locator('.pet-name-row').getByText('星星兔').waitFor();
  assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.pet.nickname,'星星兔');
  const ids=await page.evaluate(async()=>{const {interactionRequestId}=await import('/student/pet.js');return Array.from({length:100},()=>interactionRequestId());});
  assert.equal(new Set(ids).size,100);assert.ok(ids.every(id=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)));
  const writesOnFailure=[];const captureWrite=r=>{if(r.method()==='POST' && r.url().endsWith('/pet/interactions'))writesOnFailure.push(r.url());};page.on('request',captureWrite);
  await page.evaluate(()=>{
    Object.defineProperty(crypto,'randomUUID',{configurable:true,value:undefined});
    Object.defineProperty(crypto,'getRandomValues',{configurable:true,value:()=>{throw new Error('测试：互动编号生成失败');}});
  });
  await page.locator('[data-pet-action=pet]').click();
  await page.getByText('测试：互动编号生成失败',{exact:true}).waitFor();
  await page.waitForFunction(()=>!document.querySelector('[data-pet-action=pet]').disabled,{},{timeout:5000});
  assert.deepEqual(writesOnFailure,[],'identifier failure sends no interaction and releases controls');page.off('request',captureWrite);
  await page.evaluate(()=>{delete crypto.randomUUID;delete crypto.getRandomValues;});
  const petWrites=[];const capturePet=r=>{if(r.method()==='POST' && r.url().endsWith('/pet/interactions'))petWrites.push(r.url());};page.on('request',capturePet);
  await page.locator('[data-pet-action=pet]').click();
  await page.waitForFunction(()=>document.querySelector('.pet-response').textContent.includes('经验 +1'));
  await page.waitForFunction(()=>!document.querySelector('[data-pet-action=pet]').disabled);
  assert.equal(await page.locator('.pet-animation-frame,.pet-animation-preview').count(),0);
  assert.ok(await page.locator('.pet-illustration').isVisible());
  assert.equal(petWrites.length,1,'text feedback sends only one interaction');page.off('request',capturePet);
  assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.pet.daily.mood,70);
  await page.screenshot({path:'/tmp/student-pet-interaction.png'});
  assert.equal(await page.locator('.pet-world canvas').count(),0,'pet uses only a static stage illustration');
  assert.equal(await page.locator('.pet-illustration').getAttribute('src'),'/assets/pets/stages/star-ring-bunny-v1/hatchling.webp');
  assert.equal(await page.locator('.pet-model-status, .pet-sound').count(),0);
  await page.locator('[data-pet-action=growth]').click();await page.locator('.pet-ledger li').waitFor();assert.ok(await page.locator('.pet-ledger').textContent().then(t=>t.includes('摸摸')));
  assert.deepEqual(await page.locator('.pet-stage-list img').evaluateAll(els=>els.map(el=>el.getAttribute('src').split('/').pop())),['hatchling.webp','companion.webp','explorer.webp','shining.webp','guardian.webp','guardian-max.webp']);
  await page.waitForFunction(()=>[...document.querySelectorAll('.pet-stage-list img')].every(img=>img.complete&&img.naturalWidth>0));
  assert.equal(await page.locator('.pet-stage-list [aria-current=step]').count(),1);
  await page.waitForFunction(()=>Math.abs(document.querySelector('#detail').getBoundingClientRect().right-innerWidth)<1);
  await page.screenshot({path:'/tmp/student-pet-growth-redesign.png'});
  await page.locator('#detail').getByRole('button',{name:'关闭',exact:true}).click();
  db=new DatabaseSync(join(dir,'learning-planet.db'));
  const petId=(await api('/api/student/pet',undefined,cookie)).data.pet.pet.id;
  db.prepare("UPDATE pet_inventory SET quantity=3 WHERE student_pet_id=?").run(petId);
  await page.locator('[data-page=pet]').click();await page.locator('.pet-food-count').getByText('× 3').waitFor();
  let dropped=false;
  await page.route('**/api/student/pet/interactions',async route=>{if(!dropped){dropped=true;await route.fetch({url:route.request().url().replace(browserBase,base)});await route.abort('failed');}else await route.continue();});
  await page.locator('[data-pet-action=feed]').click();await page.waitForFunction(()=>document.querySelector('.pet-food-count').textContent==='× 2' && !document.querySelector('[data-pet-action=feed]').disabled);
  assert.equal(await page.locator('.pet-animation-frame').count(),0,'failed API response does not start feeding animation');
  await page.locator('[data-pet-action=feed]').click();
  await page.waitForFunction(()=>!document.querySelector('[data-pet-action=feed]').disabled);
  assert.equal(await page.locator('.pet-animation-frame').count(),0);
  assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.pet.inventory.basicFood,2,'lost response retry consumes food only once');
  await page.unroute('**/api/student/pet/interactions');
  await page.locator('[data-pet-action=clean]').click();await page.waitForFunction(()=>document.querySelector('.pet-response').textContent.includes('洗干净'));
  // State was deliberately filled by earlier petting checks; reset this fixture to exercise a rewarded play.
  db.prepare('UPDATE pet_daily_states SET mood=60 WHERE student_pet_id=?').run(petId);
  const beforePlay=(await api('/api/student/pet',undefined,cookie)).data.pet.pet;
  const playWrites=[];const trackPlay=r=>{if(r.method()==='POST'&&r.url().endsWith('/pet/interactions'))playWrites.push(r.url());};page.on('request',trackPlay);
  await page.locator('[data-pet-action=play]').click();await page.waitForFunction(()=>document.querySelector('.pet-response').textContent.includes('一起玩'));
  await page.waitForFunction(()=>!document.querySelector('[data-pet-action=play]').disabled);
  assert.equal(await page.locator('.pet-animation-frame').count(),0);assert.ok(await page.locator('.pet-illustration').isVisible());
  const afterPlay=(await api('/api/student/pet',undefined,cookie)).data.pet.pet;
  assert.equal(playWrites.length,1);assert.equal(afterPlay.daily.mood,80);assert.ok(afterPlay.totalExp>beforePlay.totalExp);
  page.off('request',trackPlay);
  for(const [level,name,artwork] of [[1,'星星小屋 · 起居角','hatchling'],[9,'星星小屋 · 起居角','hatchling'],[10,'星星小屋','companion'],[29,'星星小屋','companion'],[30,'阅读树屋','explorer'],[59,'阅读树屋','explorer'],[60,'月光花园','shining'],[89,'月光花园','shining'],[90,'月光花园 · 星空露台','guardian'],[99,'月光花园 · 星空露台','guardian'],[100,'守护者星台','guardian-max']]) {
    const spent=Array.from({length:level-1},(_,i)=>100+20*Math.floor(i/10)).reduce((a,b)=>a+b,0);
    db.prepare('UPDATE student_pets SET level=?,total_exp=? WHERE id=?').run(level,spent,petId);
    await page.locator('[data-page=pet]').click();await page.waitForFunction(()=>{const image=document.querySelector('.pet-illustration');return image?.complete && image.naturalWidth>0;});
    assert.equal(await page.locator('.pet-scene-label span').textContent(),name);
    assert.ok(await page.locator('.pet-illustration').isVisible());
    const expected = `/assets/pets/stages/star-ring-bunny-v1/${artwork}.webp`;
    assert.equal(await page.locator('.pet-illustration').getAttribute('src'),expected);
    await page.locator('[data-pet-action=growth]').click();
  await page.locator('.pet-growth-summary [data-pet-action=rename]').click();
    assert.equal(await page.locator('.pet-drawer-profile img').getAttribute('src'),expected);
    await page.locator('#detail').getByRole('button',{name:'关闭',exact:true}).click();
    await page.screenshot({path:`/tmp/student-pet-level-${level}.png`});
    await page.locator('[data-page=home]').click();
    await page.locator('.home-pet-portrait img').waitFor();
    assert.equal(await page.locator('.home-pet-portrait img').getAttribute('src'),expected);
    await page.waitForFunction(()=>{const img=document.querySelector('.home-pet-portrait img');return img?.complete && img.naturalWidth>0;});
    if(level===100) await page.screenshot({path:'/tmp/student-pet-growth-home.png'});
  }
  // Crossing a stage through a real interaction must update the current view without navigating.
  db.prepare('UPDATE student_pets SET level=9,total_exp=899 WHERE id=?').run(petId);
  db.prepare('UPDATE pet_daily_states SET mood=60 WHERE student_pet_id=?').run(petId);
  await page.locator('[data-page=pet]').click();
  await page.locator('.pet-profile-card').waitFor();
  assert.ok((await page.locator('.pet-illustration').getAttribute('src')).endsWith('/hatchling.webp'));
  await page.locator('[data-pet-action=pet]').click();
  await page.waitForFunction(()=>document.querySelector('#content .pet-level')?.textContent==='Lv.10');
  assert.ok((await page.locator('.pet-illustration').getAttribute('src')).endsWith('/companion.webp'));
  assert.equal(await page.locator('.pet-scene-label span').textContent(),'星星小屋');
  db.prepare('UPDATE student_pets SET level=100,total_exp=18720 WHERE id=?').run(petId);
  await page.locator('[data-page=pet]').click();
  await page.waitForFunction(()=>document.querySelector('.pet-illustration')?.src.endsWith('/guardian-max.webp'));

  // All unlocked scene choices persist, while the rabbit keeps its real level artwork.
  await page.locator('[data-pet-action=wardrobe]').click();
  assert.equal(await page.locator('.pet-background-card.is-locked').count(),0);
  for(const code of ['hatchling','companion','explorer','shining','guardian','guardian-max']) {
    await page.locator(`[data-background="${code}"]`).click();
    await page.waitForFunction(code=>document.querySelector(`[data-background="${code}"]`)?.disabled,code);
    assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.pet.backgroundCode,code);
  }
  await page.locator('[data-background="companion"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-background="companion"]')?.disabled);
  await page.locator('#detail').getByRole('button',{name:'关闭',exact:true}).click();
  await page.reload();await page.locator('[data-page=pet]').click();await page.locator('.pet-profile-card').waitFor();
  assert.equal(await page.locator('.pet-stage').getAttribute('data-scene'),'1');
  assert.equal(await page.locator('.pet-scene-label span').textContent(),'星星小屋');
  assert.ok((await page.locator('.pet-illustration').getAttribute('src')).endsWith('/guardian-max.webp'));
  for(const width of [1024,768,390]) {
    await page.setViewportSize({width,height:900});
    await page.locator('[data-pet-action=wardrobe]').click();
    await page.waitForFunction(()=>Math.abs(document.querySelector('#detail').getBoundingClientRect().right-innerWidth)<1);
    assert.ok(await page.locator('.dialog-body').evaluate(el=>el.scrollWidth<=el.clientWidth));
    assert.ok(await page.locator('.pet-background-card button').evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height>=44)));
    assert.ok(await page.locator('.pet-background-image').first().evaluate(el=>getComputedStyle(el).backgroundImage.includes('pet-scenes.png')));
    await page.screenshot({path:`/tmp/student-pet-wardrobe-${width}.png`,fullPage:true});
    await page.locator('#detail').getByRole('button',{name:'关闭',exact:true}).click();
  }
  await page.locator('[data-pet-action=wardrobe]').click();
  await page.locator('[data-background="auto"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-background="auto"]')?.getAttribute('aria-pressed')==='true');
  await page.locator('#detail').getByRole('button',{name:'关闭',exact:true}).click();
  assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.pet.backgroundCode,null);
  assert.equal(await page.locator('.pet-stage').getAttribute('data-scene'),'5');
  for(const [width,height] of [[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>document.documentElement.classList.add('large-text'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`pet fits ${width}px`);
    assert.ok(await page.locator('.pet-action').evaluateAll(els=>els.every(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44}))); 
    await page.screenshot({path:`/tmp/student-pet-large-${width}.png`,fullPage:true});
    await page.locator('[data-pet-action=growth]').click();
    await page.locator('.pet-stage-list img').first().waitFor();
    await page.waitForFunction(()=>Math.abs(document.querySelector('#detail').getBoundingClientRect().right-innerWidth)<1);
    assert.ok(await page.locator('.dialog-body').evaluate(el=>el.scrollWidth<=el.clientWidth),`growth drawer fits ${width}px`);
    assert.ok((await page.locator('.pet-stage-list [aria-current=step] img').getAttribute('src')).endsWith('/guardian-max.webp'));
    await page.screenshot({path:`/tmp/student-pet-growth-${width}.png`,fullPage:true});
    await page.locator('#detail').getByRole('button',{name:'关闭',exact:true}).click();
    await page.evaluate(()=>document.documentElement.classList.remove('large-text'));
  }
  await page.setViewportSize({width:1024,height:768});
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(3000);
  await page.locator('[data-pet-action=pet]').click();
  await page.waitForFunction(()=>!document.querySelector('[data-pet-action=pet]').disabled);
  assert.equal(await page.locator('.pet-animation-frame').count(),0,'reduced motion keeps text feedback');
  for(const action of ['feed','play']){
    await page.locator(`[data-pet-action=${action}]`).click();
    await page.waitForFunction(action=>document.querySelector(`[data-pet-action=${action}]`).getAttribute('aria-busy')==='false',action);
    assert.equal(await page.locator('.pet-animation-frame').count(),0,'reduced motion skips '+action);
  }
  assert.equal(await page.locator('.pet-illustration').evaluate(el=>el.getAnimations().length),0,'pet illustration has no animation');
  await api(`/api/parent/students/${student.id}/pet-settings`,{enabled:false,dailyMinutes:10},admin,'PUT');
  await page.locator('[data-page=pet]').click();await page.getByText('互动已暂停，请家长开启萌宠').waitFor();
  assert.equal(await page.locator('.pet-action:disabled').count(),4);
  await page.locator('[data-page=reading]').click();await page.locator('.reading-heading').waitFor();assert.equal(await page.locator('.pet-world canvas').count(),0);
  const fallback=await context.newPage();
  await fallback.addInitScript(()=>{ const original=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl') ? null : original.call(this,type,...args)}; });
  await fallback.goto(browserBase+'/student');await fallback.locator('[data-page=pet]').click();await fallback.locator('.pet-profile-card').waitFor();await fallback.waitForTimeout(300);
  assert.ok(await fallback.locator('.pet-illustration').isVisible());await fallback.locator('[data-pet-action=growth]').click();await fallback.locator('.pet-growth-summary [data-pet-action=rename]').click();await fallback.locator('[data-pet-form=rename]').waitFor();
  await fallback.screenshot({path:'/tmp/student-pet-fallback.png'});
  assert.deepEqual(animationRequests,[],'all interactions use text feedback without animation requests');assert.deepEqual(errors,[]);assert.deepEqual(modelRequests,[],'student pet page never loads 3D modules, GLB models or animated GIFs');
  db.close();db=null;
  server.kill('SIGTERM');if(server.exitCode===null)await new Promise(r=>server.once('exit',r));
  server=spawn(process.execPath,['server.mjs'],{cwd:resolve(import.meta.dirname,'..'),env:{...process.env,DATA_DIR:dir,HOST:'127.0.0.1',PORT:process.env.TEST_PORT || '4199',NODE_ENV:'production',STORAGE_DRIVER:'local'},stdio:'inherit'});
  let productionReady=false;for(let i=0;i<100;i++){try{await fetch(base+'/student');productionReady=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(productionReady);
  assert.equal((await api('/api/student/pet',undefined,cookie)).data.pet.previewEnabled,false,'production disables preview');
  const productionPage=await context.newPage();await productionPage.goto(browserBase+'/student');await productionPage.locator('[data-page=pet]').click();await productionPage.locator('.pet-profile-card').waitFor();
  assert.equal(await productionPage.locator('#pet-preview-level').count(),0,'production never shows the test selector');
  await api('/api/parent/students/'+student.id+'/pet-settings',{enabled:true,dailyMinutes:10},admin,'PUT');
  await productionPage.locator('[data-page=pet]').click();await productionPage.locator('.pet-profile-card').waitFor();
  await productionPage.locator('[data-pet-action=clean]').click();
  await productionPage.waitForFunction(()=>document.querySelector('.pet-response').textContent.includes('洗干净') && !document.querySelector('[data-pet-action=clean]').disabled);
  await productionPage.locator('[data-pet-action=pet]').click();
  await productionPage.waitForFunction(()=>!document.querySelector('[data-pet-action=pet]').disabled,{},{timeout:10000});

  assert.equal(await productionPage.locator('.pet-animation-frame,.pet-animation-preview').count(),0);
  assert.equal((await fetch(base+'/student/petting-cocos/embed.html')).status,404,'production blocks animation drafts');
  console.log('PASS: animations disabled in test/production, no animation requests or preview entry, draft URLs blocked, text-only interactions, single reward, food retry idempotency, growth, stage images and touch layouts');
} finally { db?.close();await browser?.close();server.kill('SIGTERM');if(server.exitCode===null)await new Promise(r=>server.once('exit',r));await rm(dir,{recursive:true,force:true}); }
