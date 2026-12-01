import * as T from '/assets/vendor/three/three.module.js';
import {loadPetModel,disposePetModel,lightPetScene} from './pet-model.js';
const host=document.querySelector('.canvas'),status=host.querySelector('.status'),zoom=document.querySelector('#zoom');
let renderer,root,observer,disposeLighting,disposed=false,drag=null;
const abort=new AbortController();
window.addEventListener('pagehide',event=>{if(event.persisted)return;disposed=true;abort.abort();observer?.disconnect();if(root)disposePetModel(root);disposeLighting?.();renderer?.dispose();});
try {
  renderer=new T.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));host.prepend(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.1,50);camera.position.set(0,2.25,8.6);camera.lookAt(0,2,0);disposeLighting=lightPetScene(renderer,scene);
  function draw(){if(!disposed&&root&&!document.hidden)renderer.render(scene,camera);}
  const gltf=await loadPetModel(abort.signal);
  if(disposed){disposePetModel(gltf.scene);}else{
    root=new T.Group();root.add(gltf.scene);scene.add(root);
    status.textContent='拖动查看各个角度';host.dataset.ready='true';
    const resize=()=>{renderer.setSize(host.clientWidth,host.clientHeight,false);camera.aspect=host.clientWidth/host.clientHeight;camera.zoom=Math.min(1,camera.aspect)*Number(zoom.value);camera.updateProjectionMatrix();draw();};observer=new ResizeObserver(resize);observer.observe(host);resize();
    document.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;if(b.dataset.view)root.rotation.set(0,{front:0,side:Math.PI/2,back:Math.PI}[b.dataset.view],0);if(b.id==='reset-view'){root.rotation.set(0,0,0);zoom.value='1';resize();}draw();});
    zoom.addEventListener('input',resize);
    host.addEventListener('pointerdown',event=>{drag={x:event.clientX,y:event.clientY,rx:root.rotation.x,ry:root.rotation.y};host.setPointerCapture(event.pointerId);});
    host.addEventListener('pointermove',event=>{if(!drag)return;root.rotation.y=drag.ry+(event.clientX-drag.x)*.008;root.rotation.x=T.MathUtils.clamp(drag.rx+(event.clientY-drag.y)*.005,-.3,.3);draw();});
    host.addEventListener('pointerup',()=>drag=null);host.addEventListener('pointercancel',()=>drag=null);document.addEventListener('visibilitychange',draw);
  }
}catch(error){if(!disposed){status.textContent='模型暂时无法显示，请刷新重试';console.error(error);}}

