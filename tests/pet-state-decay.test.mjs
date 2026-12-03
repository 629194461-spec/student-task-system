import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

test('pet vitals persist across dates and decay by complete hours without affecting rewards', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pet-decay-'));
  const port = process.env.PET_DECAY_TEST_PORT || '4207', base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['server.mjs'], { cwd:resolve(import.meta.dirname,'..'), env:{...process.env,DATA_DIR:dir,PORT:port,HOST:'127.0.0.1',NODE_ENV:'test'},stdio:'ignore' });
  let db;
  async function api(path, cookie, body, method='POST') {
    const r=await fetch(base+path,{headers:{'content-type':'application/json',...(cookie?{cookie}:{})},...(body===undefined?{}:{method,body:JSON.stringify(body)})});
    const data=await r.json();assert.ok(r.ok,JSON.stringify(data));return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
  }
  async function login(username,password,role) {
    const {data:c}=await api('/api/auth/captcha');
    return api('/api/auth/login',null,{username,password,role,captchaId:c.id,captcha:[...c.svg.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map(m=>m[1]).join('')});
  }
  try {
    let ready=false;for(let i=0;i<100;i++){try{await fetch(base+'/student');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
    const {cookie:admin}=await login('admin','admin@2026','parent');
    const {data:{student}}=await api('/api/parent/students',admin,{displayName:'衰减测试',username:'decay_student',password:'Student2026A',grade:'三年级',parentIds:[]});
    await api(`/api/parent/students/${student.id}/pet-settings`,admin,{enabled:true,dailyMinutes:10},'PUT');
    const {cookie}=await login('decay_student','Student2026A','student');
    const {data:adopted}=await api('/api/student/pets/adopt',cookie,{speciesCode:'star_ring_bunny',nickname:'小星'});
    const petId=adopted.pet.pet.id;
    const vitals=pet=>[pet.daily.mood,pet.daily.satiety,pet.daily.cleanliness];
    const current=async()=> (await api('/api/student/pet',cookie)).data.pet.pet;
    assert.deepEqual(vitals(adopted.pet.pet),[60,60,60]);
    db=new DatabaseSync(join(dir,'learning-planet.db'));
    const today=db.prepare('SELECT business_date FROM pet_daily_states WHERE student_pet_id=?').get(petId).business_date;
    const shift=days=>{const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
    const seed=(date,minutes,values=[90,70,50])=>{
      db.prepare('DELETE FROM pet_daily_states WHERE student_pet_id=?').run(petId);
      const last=new Date(Date.now()-minutes*60000).toISOString();
      db.prepare('INSERT INTO pet_daily_states(student_pet_id,business_date,mood,satiety,cleanliness,last_decay_at,earned_exp,food_earned) VALUES(?,?,?,?,?,?,9,2)').run(petId,date,...values,last);
      return last;
    };
    seed(today,59);assert.deepEqual(vitals(await current()),[90,70,50],'partial hour does not decay');
    const anchor=seed(today,61);assert.deepEqual(vitals(await current()),[80,60,40],'one full hour deducts ten');
    assert.equal(db.prepare('SELECT last_decay_at FROM pet_daily_states WHERE student_pet_id=? AND business_date=?').get(petId,today).last_decay_at,new Date(Date.parse(anchor)+3600000).toISOString(),'fractional time preserved');
    assert.deepEqual(vitals(await current()),[80,60,40],'refresh never deducts twice');
    seed(today,125);assert.deepEqual(vitals(await current()),[70,50,30],'multiple hours settle together');
    seed(shift(-1),30);let pet=await current();assert.deepEqual(vitals(pet),[90,70,50],'new day inherits values instead of resetting to 60');
    assert.equal(pet.daily.earnedExp,0);assert.equal(pet.daily.foodEarned,0,'daily counters still reset');
    seed(shift(-1),90);pet=await current();assert.deepEqual(vitals(pet),[80,60,40],'first read after midnight includes elapsed time');
    assert.equal(db.prepare('SELECT mood FROM pet_daily_states WHERE student_pet_id=? AND business_date=?').get(petId,shift(-1)).mood,90,'historical snapshot preserved');
    seed(shift(-4),4*24*60);pet=await current();assert.deepEqual(vitals(pet),[0,0,0],'offline days reach floor zero');
    assert.equal(pet.totalExp,adopted.pet.pet.totalExp);assert.equal(pet.level,adopted.pet.pet.level);
    seed(today,61,[5,10,20]);assert.deepEqual(vitals(await current()),[0,0,10],'each vital has its own zero floor');
    seed(today,61);const {data:interaction}=await api('/api/student/pet/interactions',cookie,{type:'pet',requestId:'decay-pet-once'});
    assert.deepEqual(vitals(interaction.pet.pet),[90,60,40],'decay precedes interaction increment');
    const replay=await api('/api/student/pet/interactions',cookie,{type:'pet',requestId:'decay-pet-once'});
    assert.deepEqual(vitals(replay.data.pet.pet),[90,60,40]);
  } finally {
    db?.close();server.kill('SIGTERM');if(server.exitCode===null)await new Promise(r=>server.once('exit',r));await rm(dir,{recursive:true,force:true});
  }
});
