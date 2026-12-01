import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Reproducible, full-volume character model based on star-ring-bunny-concept.png.
// The ears are continuous skinned surfaces; all other parts use articulated joints.
const model = new T.Group(); model.name = 'StarRingBunny';
model.userData = { source: 'assets/pets/concepts/star-ring-bunny-concept.png', version: 1, style: 'ivory plush, coral scarf, blue star eyes, asymmetric lop ears', frontAxis: '+Z' };
const joints = new Map();
function joint(name,parent,position=[0,0,0],rotation=[0,0,0]) { const bone=new T.Bone();bone.name=name;bone.position.fromArray(position);bone.rotation.set(...rotation);parent.add(bone);joints.set(name,bone);return bone; }
const cream=new T.MeshStandardMaterial({color:0xffefd5,roughness:.83});cream.name='IvoryPlush';
const bellyMat=new T.MeshStandardMaterial({color:0xfffaeb,roughness:.94});bellyMat.name='SoftBelly';
const pink=new T.MeshStandardMaterial({color:0xefa693,roughness:.88});pink.name='PeachInnerEar';
const coral=new T.MeshStandardMaterial({color:0xea7865,roughness:.85});coral.name='CoralScarf';
const gold=new T.MeshStandardMaterial({color:0xffd270,metalness:.3,roughness:.38});gold.name='WarmGold';
const blue=new T.MeshStandardMaterial({color:0x48b9eb,roughness:.28,metalness:.1});blue.name='BluePlanet';
const dark=new T.MeshStandardMaterial({color:0x3b1b20,roughness:.72});dark.name='EyelashBrown';
const white=new T.MeshStandardMaterial({color:0xffffff,roughness:.3});white.name='EyeWhite';
const highlight=new T.MeshBasicMaterial({color:0xfffdf2});highlight.name='EyeCatchlight';
const pupilMat=new T.MeshStandardMaterial({color:0x122953,roughness:.2});pupilMat.name='DeepBluePupil';
const mouthMat=new T.MeshStandardMaterial({color:0x813e3a,roughness:.8});mouthMat.name='MouthInterior';
const tongueMat=new T.MeshStandardMaterial({color:0xf69a83,roughness:.7});tongueMat.name='Tongue';
const sphere=new T.SphereGeometry(1,28,20);
function mesh(name,parent,geometry,material,position=[0,0,0],scale=[1,1,1],rotation=[0,0,0]) { const m=new T.Mesh(geometry,material);m.name=name;m.position.fromArray(position);m.scale.fromArray(scale);m.rotation.set(...rotation);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m; }
function oval(name,parent,material,position,scale,rotation) { return mesh(name,parent,sphere,material,position,scale,rotation); }
function curve(name,parent,points,radius,material) {return mesh(name,parent,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),24,radius,8,false),material);}
function star(name,parent,radius,position,material=gold,rotation=[0,0,0]) { const shape=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=radius*(i%2 ? .47 : 1);const x=Math.cos(a)*r,y=Math.sin(a)*r;i ? shape.lineTo(x,y) : shape.moveTo(x,y);}shape.closePath();return mesh(name,parent,new T.ExtrudeGeometry(shape,{depth:radius*.2,bevelEnabled:true,bevelThickness:radius*.12,bevelSize:radius*.11,bevelSegments:3,steps:1,curveSegments:8}),material,position,[1,1,1],rotation);}
const motion=joint('RootMotion',model);
const body=joint('Body',motion,[0,1.12,0]);
const torsoGeo=sphere.clone();const a=torsoGeo.attributes.position;
for(let i=0;i<a.count;i++){const y=a.getY(i);const pear=1-.13*y; a.setXYZ(i,a.getX(i)*pear,a.getY(i),a.getZ(i)*pear);}torsoGeo.computeVertexNormals();
mesh('PearTorso',body,torsoGeo,cream,[0,.02,0],[.63,.83,.48]);
oval('BellyPatch',body,bellyMat,[0,-.05,.33],[.48,.62,.22]);
const head=joint('Head',body,[0,1.12,.045],[0,0,-.10]);
const headGeo=sphere.clone();const hp=headGeo.attributes.position;
for(let i=0;i<hp.count;i++){const y=hp.getY(i), cheek=1+.11*Math.exp(-(((y+.35)/.40)**2));hp.setXYZ(i,hp.getX(i)*cheek,y,hp.getZ(i));}headGeo.computeVertexNormals();
mesh('SculptedHead',head,headGeo,cream,[0,.32,0],[.94,.81,.67]);
// Rounded cheek and forehead tufts break the silhouette without using hair cards.
for(const side of [-1,1]) {
  oval(`CheekTuft${side}`,head,cream,[side*.73,-.04,-.03],[.22,.17,.33],[0,0,side*.32]);
  oval(`CheekTip${side}`,head,cream,[side*.77,.10,-.035],[.17,.12,.27],[0,0,side*.45]);
}
for(const [i,x,y,rot] of [[0,-.18,1.0,-.65],[1,.01,1.05,-.85],[2,.19,1.0,-1.0]]) mesh(`ForeheadCurl${i}`,head,new T.LatheGeometry([[0,0],[.10,.03],[.115,.12],[.07,.24],[.008,.33],[0,.34]].map(p=>new T.Vector2(...p)),20),cream,[x,y,.12],[1,1,.8],[0,0,rot]);

function ear(side,points,base) {
  const parent=new T.Group();parent.name=`Ear${side}`;parent.position.fromArray(base);head.add(parent);
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const lengthSegments=36, radialSegments=20;
  const bones=[];
  for(let i=0;i<4;i++){const p=path.getPoint(i/3);const prior=i ? path.getPoint((i-1)/3) : new T.Vector3();const b=joint(`Ear${side}${i}`,i ? bones[i-1] : parent,p.sub(prior).toArray());bones.push(b);}
  function surface(inner=false) {
    const vertices=[],indices=[],skinIndices=[],skinWeights=[],rows=inner ? 30 : lengthSegments,cols=inner ? 12 : radialSegments;
    for(let row=0;row<=rows;row++) {
      const t=inner ? .10+row/rows*.84 : row/rows, c=path.getPoint(t), tangent=path.getTangent(t), right=new T.Vector3(tangent.y,-tangent.x,0).normalize();
      const w=.32*Math.pow(Math.sin(Math.PI*t),.58)+.018, depth=.105*Math.pow(Math.sin(Math.PI*t),.65)+.012;
      for(let col=0;col<=cols;col++) {
        const angle=col/cols*Math.PI*2, f=col/cols*2-1;
        const lateral=inner ? f*w*.72*Math.pow(Math.sin(Math.PI*row/rows),.22) : Math.cos(angle)*w;
        const z=inner ? Math.sqrt(Math.max(0,1-(lateral/w)**2))*depth+.008 : Math.sin(angle)*depth;
        vertices.push(c.x+right.x*lateral,c.y+right.y*lateral,c.z+z);
        const bone=Math.min(2,Math.floor(t*3)), weight=Math.min(1,t*3-bone);skinIndices.push(bone,bone+1,0,0);skinWeights.push(1-weight,weight,0,0);
      }
    }
    for(let row=0;row<rows;row++) for(let col=0;col<cols;col++){const k=row*(cols+1)+col; if(inner)indices.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1);else indices.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIndices,4));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(skinWeights,4));geo.computeVertexNormals();
    const m=new T.SkinnedMesh(geo,inner ? pink : cream);m.name=`${side}${inner ? 'InnerEar' : 'OuterEar'}`;parent.add(m);m.castShadow=true;m.receiveShadow=true;model.updateMatrixWorld(true);m.bind(new T.Skeleton(bones));m.frustumCulled=false;return m;
  }
  surface();surface(true);
}
ear('L',[[0,0,0],[-.02,.30,-.025],[-.24,.51,-.03],[-.64,.29,.04],[-.99,-.10,.12],[-1.06,-.39,.15]],[-.44,.94,-.09]);
ear('R',[[0,0,0],[.24,-.13,-.01],[.52,-.53,.04],[.71,-.93,.12],[.62,-1.20,.21]],[.54,.88,-.08]);

function eye(side) {
  const name=side<0 ? 'L' : 'R';
  const eye=joint(`Eye${name}`,head,[side*.375,.48,.596],[0,side*.19,-side*.08]);
  oval(`EyeRim${name}`,eye,dark,[0,0,0],[.229,.310,.05]);
  oval(`EyeWhite${name}`,eye,white,[0,-.012,.039],[.218,.294,.045]);
  const irisGeo=sphere.clone(), ip=irisGeo.attributes.position, colors=[];
  const c1=new T.Color(0x102b69),c2=new T.Color(0x38b8df);
  for(let i=0;i<ip.count;i++){const t=T.MathUtils.clamp((1-ip.getY(i))*.5,0,1), c=c1.clone().lerp(c2,t);colors.push(c.r,c.g,c.b);}
  irisGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const irisMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.25,metalness:.08});irisMat.name=`BlueGradientIris${name}`;
  mesh(`Iris${name}`,eye,irisGeo,irisMat,[-side*.022,-.012,.085],[.200,.268,.032]);
  oval(`Pupil${name}`,eye,pupilMat,[-side*.025,.055,.122],[.11,.16,.018]);
  oval(`Catchlight${name}`,eye,highlight,[-.071,.164,.145],[.044,.056,.01]);
  oval(`SmallCatchlight${name}`,eye,highlight,[.072,.073,.143],[.024,.029,.01]);
  star(`IrisStar${name}`,eye,.053,[-.036,-.13,.143],gold,[0,0,.18]);
  oval(`IrisSpark${name}`,eye,highlight,[.069,-.177,.13],[.014,.02,.008]);
  curve(`UpperLid${name}`,eye,[[-.22,.13,.04],[-.13,.286,.06],[.04,.315,.04],[.19,.22,.01]],.021,dark);
  curve(`Lash${name}`,eye,[[side*.16,.22,.02],[side*.23,.27,.01],[side*.27,.30,0]],.014,dark);
  const closed=joint(`ClosedEye${name}`,head,[side*.365,.48,.64],[0,side*.19,-side*.08]);
  curve(`SmileEye${name}`,closed,[[-.19,-.01,0],[-.09,.055,.01],[.04,.07,.01],[.18,.005,0]],.022,dark);
  closed.scale.set(.001,.001,.001);
}
eye(-1);eye(1);
for(const side of [-1,1]) {
  oval(`Muzzle${side}`,head,cream,[side*.105,.115,.650],[.16,.105,.10]);
  const blushMat=new T.MeshStandardMaterial({color:0xf3b19e,roughness:1});blushMat.name=`Blush${side}`;
  oval(`Blush${side}`,head,blushMat,[side*.57,.16,.535],[.135,.059,.012],[0,side*.5,side*.10]);
}
const noseShape=new T.Shape();noseShape.moveTo(-.07,.025);noseShape.quadraticCurveTo(0,.065,.07,.025);noseShape.quadraticCurveTo(.06,-.005,0,-.045);noseShape.quadraticCurveTo(-.06,-.005,-.07,.025);
mesh('PeachNose',head,new T.ExtrudeGeometry(noseShape,{depth:.025,bevelEnabled:true,bevelThickness:.015,bevelSize:.008,bevelSegments:3,steps:1}),tongueMat,[0,.23,.745]);
const jaw=joint('Jaw',head,[0,-.04,.635]);
oval('SmileMouth',jaw,mouthMat,[0,0,.025],[.112,.12,.04]);
oval('Tongue',jaw,tongueMat,[0,-.068,.071],[.082,.047,.015]);
curve('SmileCornerL',head,[[-.17,.105,.69],[-.095,.075,.733],[0,.115,.747]],.007,dark);
curve('SmileCornerR',head,[[0,.115,.747],[.095,.075,.733],[.17,.105,.69]],.007,dark);

const scarf=joint('Scarf',body,[0,.87,0]);
mesh('ScarfCollar',scarf,new T.TorusGeometry(.435,.13,12,48),coral,[0,0,0],[1,1,1],[Math.PI/2,0,.06]);
oval('ScarfKnot',scarf,coral,[-.27,-.06,.43],[.19,.15,.13],[0,0,.4]);
const scarfTail=joint('ScarfTail',scarf,[.30,-.03,-.04],[.05,-.22,-.06]);
const cloth=new T.Shape();cloth.moveTo(0,.02);cloth.bezierCurveTo(.35,.01,.53,-.10,.79,-.18);cloth.lineTo(.70,-.30);cloth.lineTo(.79,-.42);cloth.bezierCurveTo(.39,-.38,.12,-.25,0,-.13);cloth.closePath();
mesh('ScarfRibbon',scarfTail,new T.ExtrudeGeometry(cloth,{depth:.065,bevelEnabled:true,bevelThickness:.025,bevelSize:.025,bevelSegments:3,steps:1}),coral);
star('ScarfStar1',scarfTail,.078,[.47,-.20,.104]);star('ScarfStar2',scarfTail,.047,[.68,-.29,.104]);
const ornament=joint('PlanetCharm',head,[.67,.89,.33],[.05,0,-.28]);
oval('EarPlanet',ornament,blue,[0,0,0],[.19,.19,.19]);
mesh('PlanetRing',ornament,new T.TorusGeometry(.27,.024,10,48),gold,[0,0,0],[1,1,1],[1.05,.25,.1]);
curve('CharmChain',ornament,[[.08,-.19,.04],[.09,-.26,.04],[.08,-.34,.04]],.014,gold);
star('HangingStar',ornament,.10,[.08,-.42,.04]);
oval('PlanetShine',ornament,highlight,[-.06,.09,.151],[.035,.045,.008],[0,-.25,0]);

for(const side of [-1,1]) {
  const name=side<0 ? 'L' : 'R';
  const arm=joint(`Arm${name}`,body,[side*.43,.65,.04],[-1.3,0,-side*.4]);
  oval(`UpperArm${name}`,arm,cream,[0,-.22,.015],[.225,.35,.235]);
  const paw=joint(`Paw${name}`,arm,[0,-.44,.04]);
  oval(`PawPad${name}`,paw,cream,[0,-.015,.05],[.22,.245,.25]);
  
  const leg=joint(`Leg${name}`,body,[side*.30,-.62,-.01]);
  oval(`Haunch${name}`,leg,cream,[side*.04,-.03,-.01],[.30,.38,.34]);
  const foot=joint(`Foot${name}`,leg,[0,-.29,.15]);
  oval(`FootMesh${name}`,foot,cream,[0,-.01,.11],[.29,.20,.41]);
  
}
const tail=joint('Tail',body,[.48,-.27,-.36],[.1,-.1,.2]);
oval('CottonTail',tail,cream,[0,0,0],[.32,.34,.31]);
for(let i=0;i<5;i++){const a=i*Math.PI*2/5;oval(`TailTuft${i}`,tail,cream,[Math.cos(a)*.22,Math.sin(a)*.22,0],[.15,.16,.22]);}
star('TailStar',tail,.115,[.17,.07,.215],gold,[0,.6,.2]);

// Animation props are model nodes, so the exported clips remain usable in any glTF viewer.
const food=joint('Carrot',motion,[0,1.1,.65]);food.scale.setScalar(.001);
const orange=new T.MeshStandardMaterial({color:0xf5a24f,roughness:.8});orange.name='CarrotOrange';
mesh('CarrotRoot',food,new T.ConeGeometry(.11,.46,20),orange,[0,0,0],[1,1,1],[0,0,Math.PI]);
for(const side of [-1,0,1])oval(`CarrotLeaf${side}`,food,new T.MeshStandardMaterial({color:0x70ad65,roughness:.9}),[side*.055,.30,0],[.045,.15,.025],[0,0,-side*.3]);
const ball=joint('Ball',motion,[.9,.22,.45]);ball.scale.setScalar(.001);
oval('BallMesh',ball,blue,[0,0,0],[.23,.23,.23]);mesh('BallStripe',ball,new T.TorusGeometry(.23,.018,8,36),gold,[0,0,0],[1,1,1],[.4,.3,.2]);
const sponge=joint('Sponge',joints.get('PawR'),[0,-.12,-.18]);sponge.scale.setScalar(.001);
oval('SpongeMesh',sponge,new T.MeshStandardMaterial({color:0xffd37c,roughness:1}),[0,0,0],[.16,.10,.11]);
const hand=joint('PettingHand',motion,[0,3.2,.5]);hand.scale.setScalar(.001);
const glove=new T.MeshStandardMaterial({color:0xfce0c5,roughness:.9});glove.name='PettingGlove';
oval('Palm',hand,glove,[0,0,0],[.22,.085,.24]);
for(let i=0;i<4;i++)oval(`Finger${i}`,hand,glove,[-.15+i*.10,-.01,.20],[.046,.065,.15]);
oval('Thumb',hand,glove,[.22,0,.025],[.08,.075,.15],[0,.7,0]);

model.updateMatrixWorld(true);
const rest=new Map([...joints].map(([name,b])=>[name,{p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()}]));
const lerp=T.MathUtils.lerp;
const smooth=(a,b,x)=>{const t=T.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function envelope(t,duration){return smooth(0,.45,t)*(1-smooth(duration-.65,duration,t));}
function pose(type,t,duration) {
  for(const [name,b] of joints){const r=rest.get(name);b.position.copy(r.p);b.quaternion.copy(r.q);b.scale.copy(r.s);}
  const env=type==='idle' ? 0 : envelope(t,duration), wave=Math.sin(t*Math.PI*2);
  const turn=(name,x=0,y=0,z=0)=>joints.get(name).quaternion.copy(rest.get(name).q).multiply(new T.Quaternion().setFromEuler(new T.Euler(x,y,z)));
  const move=(name,x=0,y=0,z=0)=>joints.get(name).position.copy(rest.get(name).p).add(new T.Vector3(x,y,z));
  let blink=1;
  if(type==='idle') {const phase=t%4;blink=1-.96*Math.exp(-(((phase-2.35)/.10)**2));}
  let close=0;
  body.scale.set(1+Math.sin(t*Math.PI*.5)*.008,1+Math.sin(t*Math.PI*.5)*.013,1);
  turn('Head',Math.sin(t*Math.PI*.5)*.025,Math.sin(t*Math.PI*.5)*.035,Math.sin(t*Math.PI*.5)*.025);
  for(const side of ['L','R']) {turn(`Ear${side}0`,Math.sin(t*Math.PI*.5+.6)*.03,0,Math.sin(t*Math.PI*.5)*.045);turn(`Ear${side}2`,Math.sin(t*Math.PI*.5+.4)*.04,0,Math.sin(t*Math.PI*.5+.4)*.045);}
  turn('ScarfTail',Math.sin(t*Math.PI*.5)*.045,Math.sin(t*Math.PI*.5)*.04,Math.sin(t*Math.PI*.5)*.025);
  turn('PlanetCharm',0,0,Math.sin(t*Math.PI*.5)*.045);
  if(type==='pet') {
    close=env;blink=lerp(1,.03,close);
    turn('Head',-.08*env,.12*env,-.20*env+Math.sin(t*5)*.035*env);
    turn('EarL0',.07*env,0,.15*env);turn('EarR0',-.08*env,0,-.12*env);turn('EarR2',.13*env,0,-.13*env);
    turn('ArmL',-.20*env,0,.20*env);turn('ArmR',-.20*env,0,-.20*env);
    hand.scale.setScalar(Math.max(.001,env));hand.position.set(-.15+Math.sin(t*4)*.16,3.52+Math.sin(t*4)*.025,.32);hand.rotation.set(-.10,0,-.2);
    move('RootMotion',0,-.045*env,0);
  }
  if(type==='feed') {
    const lift=smooth(.3,1.25,t)*(1-smooth(3.1,duration,t));
    turn('ArmL',-.60*lift,-.18*lift,.14*lift);turn('ArmR',-.60*lift,.18*lift,-.14*lift);
    turn('PawL',.15*lift,0,-.15*lift);turn('PawR',.15*lift,0,.15*lift);
    food.scale.setScalar(Math.max(.001,env*(1-.35*smooth(1.4,3.1,t))));food.position.set(0,lerp(1.13,1.98,lift),lerp(.80,.91,lift));food.rotation.set(.2,0,3.0);
    const chew=Math.sin(t*15)*env*smooth(1,1.3,t);turn('Head',.14*lift+chew*.015,0,0);jaw.scale.y=1+chew*.28;move('Jaw',0,chew*.01,0);blink=1-.15*lift;
  }
  if(type==='clean') {
    close=env;blink=lerp(1,.001,close);
    const rub=Math.sin(t*10)*env;
    turn('ArmL',-1.3*env,-.18*env,-.08*env);turn('ArmR',-1.3*env,.18*env,.08*env);move('PawL',0,-.18*env,0);move('PawR',0,-.18*env,0);
    turn('PawL',rub*.25,0,rub*.2);turn('PawR',-rub*.25,0,-rub*.2);
    turn('Head',.03*env,Math.sin(t*8)*.11*env,Math.sin(t*8)*.08*env);
    turn('EarL1',rub*.12,0,rub*.09);turn('EarR1',-rub*.12,0,-rub*.09);
    sponge.scale.setScalar(Math.max(.001,env));sponge.position.set(0,-.12,-.18);
  }
  if(type==='play') {
    const crouch=smooth(.2,.65,t)*(1-smooth(.65,.95,t));
    const jump=(start,end,h)=>t>start&&t<end ? Math.sin((t-start)/(end-start)*Math.PI)*h : 0;
    const hop=jump(.85,1.7,.40)+jump(2.0,2.8,.48);
    move('RootMotion',Math.sin(t*2)*.09*env,hop-.13*crouch,0);turn('RootMotion',0,Math.sin(t*2.6)*.20*env,Math.sin(t*4)*.04*env);
    turn('LegL',-.20*crouch+.25*hop,0,0);turn('LegR',-.20*crouch-.55*jump(.85,1.7,1),0,0);
    turn('ArmL',-.45*env,0,.60*env);turn('ArmR',-.45*env,0,-.60*env);
    turn('EarL0',Math.sin(t*7)*.15*env,0,hop*.25);turn('EarR0',Math.sin(t*7+.5)*.15*env,0,-hop*.25);
    turn('ScarfTail',Math.sin(t*7)*.17*env,0,hop*.35);
    ball.scale.setScalar(Math.max(.001,env));ball.position.set(.68+Math.sin(t*3)*.45,.24+Math.abs(Math.sin(t*4))*.38,.65);ball.rotation.set(t*3,t*4,t*2);
  }
  for(const side of ['L','R']) {joints.get(`Eye${side}`).scale.set(Math.max(.001,1-close),blink,Math.max(.001,1-close));joints.get(`ClosedEye${side}`).scale.setScalar(Math.max(.001,close,1-blink));}
}
const clips=[];
for(const [type,duration] of [['idle',4],['pet',3.4],['feed',4.2],['clean',4],['play',3.8]]) {
  const times=[],data=new Map([...joints].map(([name])=>[name,{position:[],quaternion:[],scale:[]}])),steps=Math.round(duration*24);
  for(let i=0;i<=steps;i++) {const time=i/steps*duration;times.push(time);pose(type,time,duration);for(const [name,b]of joints){data.get(name).position.push(...b.position);data.get(name).quaternion.push(...b.quaternion);data.get(name).scale.push(...b.scale);}}
  const tracks=[];
  for(const [name,values]of data)for(const [property,array]of Object.entries(values)){const Track=property==='quaternion' ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;tracks.push(new Track(`${name}.${property}`,times,array));}
  clips.push(new T.AnimationClip(type,duration,tracks));
}
for(const [name,b]of joints){const r=rest.get(name);b.position.copy(r.p);b.quaternion.copy(r.q);b.scale.copy(r.s);}model.updateMatrixWorld(true);
// GLTFExporter uses this small browser API even when there are no raster textures.
globalThis.FileReader=class {readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();}).catch(error=>this.onerror?.(error));}};
const output=resolve('assets/pets/models/star-ring-bunny.glb');await mkdir(resolve('assets/pets/models'),{recursive:true});
const buffer=await new GLTFExporter().parseAsync(model,{binary:true,animations:clips,onlyVisible:false,trs:true,maxTextureSize:1024});await writeFile(output,Buffer.from(buffer));
let triangles=0,meshes=0,skinned=0;model.traverse(node=>{if(node.isMesh){meshes++;triangles+=(node.geometry.index?.count || node.geometry.attributes.position.count)/3;if(node.isSkinnedMesh)skinned++;}});
const info={file:'star-ring-bunny.glb',source:model.userData.source,bytes:buffer.byteLength,meshes,skinnedMeshes:skinned,triangles,joints:joints.size,animations:clips.map(c=>({name:c.name,duration:c.duration})),bounds:new T.Box3().setFromObject(model).getSize(new T.Vector3()).toArray()};
await writeFile(resolve('assets/pets/models/star-ring-bunny.model.json'),JSON.stringify(info,null,2)+'\n');console.log(JSON.stringify(info,null,2));
