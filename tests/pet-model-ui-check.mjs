import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(import.meta.dirname,'..');
const bytes=await readFile(resolve(root,'assets/pets/models/imported-bunny/bunny_model.glb'));
assert.equal(bytes.toString('utf8',0,4),'glTF');assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
assert.equal(json.animations?.length || 0,0);assert.equal(json.skins?.length || 0,0);assert.equal(json.images.length,3);
const source=JSON.parse(await readFile(resolve(root,'assets/pets/models/imported-bunny/source.json'),'utf8'));
assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256,'source model preserved byte-for-byte');
const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!path.startsWith(root+'/'))throw Error();const content=await readFile(path);res.setHeader('content-type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.glb':'model/gltf-binary'})[extname(path)]||'application/octet-stream');res.end(content);}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(4200,'127.0.0.1',r));let browser;
try {
  browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1280,height:980}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto((process.env.PREVIEW_BASE_URL || 'http://127.0.0.1:4200')+'/student/pet-model-preview.html');await page.locator('.canvas[data-ready=true]').waitFor();
  for(const view of ['front','side','back']) {await page.locator(`[data-view=${view}]`).click();await page.waitForTimeout(100);await page.screenshot({path:`/tmp/imported-bunny-${view}.png`});}
  await page.locator('[data-view=front]').click();
  const front=await page.locator('.canvas canvas').screenshot();
  await page.locator('[data-view=back]').click();
  const back=await page.locator('.canvas canvas').screenshot();assert.notDeepEqual(front,back,'rotating changes the rendered model');
  await page.locator('#reset-view').click();
  await page.setViewportSize({width:768,height:1024});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'/tmp/imported-bunny-preview-768.png'});
  assert.deepEqual(errors,[]);console.log(`PASS: supplied GLB checksum, PBR textures, static preview, front/side/back and tablet layout; ${(bytes.length/1024/1024).toFixed(2)} MB. Screenshots /tmp/imported-bunny-*.png`);
} finally {await browser?.close();await new Promise(r=>server.close(r));}
