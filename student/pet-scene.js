import * as THREE from '/assets/vendor/three/three.module.js';
import {loadPetModel,disposePetModel,lightPetScene} from './pet-model.js';

// Static imported model: render only when loaded, resized or restored, not on an idle RAF loop.
export function createPetScene(host) {
  const status = host.parentElement.querySelector('.pet-model-status');
  let renderer;
  try {renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});}catch{if(status)status.textContent='当前浏览器显示原图';return null;}
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.domElement.setAttribute('aria-hidden','true');host.append(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,3000),actor=new THREE.Group();scene.add(actor);
  const disposeLighting=lightPetScene(renderer,scene);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'varying vec2 vUv;void main(){float r=length(vUv*2.0-1.0);gl_FragColor=vec4(0.25,0.20,0.32,(1.0-smoothstep(0.05,1.0,r))*0.18);}'}));scene.add(shadow);
  const abort=new AbortController(),backdrop=host.querySelector('.pet-backdrop');let disposed=false,ready=false,lost=false,root=null;
  function draw(){if(!disposed&&ready&&!lost&&!document.hidden)renderer.render(scene,camera);}
  function resize(){
    if(disposed)return;const width=Math.max(1,host.clientWidth),height=Math.max(1,host.clientHeight);
    renderer.setSize(width,height,false);camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;camera.position.set(0,height*.16,1000);camera.lookAt(0,0,0);camera.updateProjectionMatrix();
    const bgWidth=Math.max(width,height*4/3);backdrop.style.width=`${bgWidth}px`;backdrop.style.height=`${bgWidth*3/4}px`;
    const floorBottom=Math.max(height*.20,105),topClearance=width<400?210:width<700?190:24;
    const size=Math.max(100,Math.min(height*.68,width*.70,height-floorBottom-topClearance));
    actor.scale.setScalar(size/4);actor.position.set(width<700?width*.04:0,-height/2+floorBottom,0);actor.rotation.y=0;
    shadow.scale.set(size*.29,size*.025,1);shadow.position.set(actor.position.x,actor.position.y-1,-5);draw();
  }
  function contextLost(event){event.preventDefault();lost=true;host.classList.remove('is-rendered');}
  function contextRestored(){lost=false;draw();if(ready)host.classList.add('is-rendered');}
  function visible(){if(!document.hidden)draw();}
  function dispose(){
    if(disposed)return;disposed=true;abort.abort();observer.disconnect();document.removeEventListener('visibilitychange',visible);
    renderer.domElement.removeEventListener('webglcontextlost',contextLost);renderer.domElement.removeEventListener('webglcontextrestored',contextRestored);
    if(root){actor.remove(root);disposePetModel(root);}shadow.geometry.dispose();shadow.material.dispose();disposeLighting();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();host.classList.remove('is-rendered');delete host.dataset.model;
  }
  const observer=new ResizeObserver(resize);observer.observe(host);document.addEventListener('visibilitychange',visible);
  renderer.domElement.addEventListener('webglcontextlost',contextLost);renderer.domElement.addEventListener('webglcontextrestored',contextRestored);resize();
  loadPetModel(abort.signal).then(gltf=>{if(disposed){disposePetModel(gltf.scene);return;}root=gltf.scene;actor.add(root);ready=true;resize();host.classList.add('is-rendered');host.dataset.model='imported-bunny';if(status)status.hidden=true;}).catch(()=>{if(!disposed){dispose();if(status){status.hidden=false;status.innerHTML='<span>模型加载失败，暂用原图</span><button data-action="refresh">重试</button>';}}});
  return {dispose,setStage:draw,setMotion:()=>{},play:()=>{}};
}
