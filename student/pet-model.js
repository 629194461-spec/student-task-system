import * as THREE from '/assets/vendor/three/three.module.js';
import { GLTFLoader } from '/assets/vendor/three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from '/assets/vendor/three/addons/environments/RoomEnvironment.js';

export const MODEL_URL = '/assets/pets/models/imported-bunny/bunny_model.glb';
export async function loadPetModel(signal) {
  const response = await fetch(MODEL_URL, {signal});
  if (!response.ok) throw new Error('宠物模型加载失败');
  const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '/assets/pets/models/imported-bunny/');
  if (signal?.aborted) { disposePetModel(gltf.scene); throw new DOMException('Aborted','AbortError'); }
  // This supplied model is textured; a failed embedded texture must not silently show a white mesh.
  let missingTexture = false;
  gltf.scene.traverse(node => { if (node.isMesh && !node.material?.map) missingTexture = true; });
  if (missingTexture) { disposePetModel(gltf.scene); throw new Error('模型贴图加载失败'); }
  // Preserve the source node rotation and materials; normalize only its display placement.
  gltf.scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(gltf.scene), center = bounds.getCenter(new THREE.Vector3());
  const height = bounds.max.y - bounds.min.y;
  if (!Number.isFinite(height) || height <= 0) { disposePetModel(gltf.scene); throw new Error('模型尺寸无效'); }
  gltf.scene.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
  const root = new THREE.Group(); root.name = 'ImportedBunny'; root.scale.setScalar(4 / height); root.add(gltf.scene);
  root.traverse(node => { if (node.isMesh) { node.castShadow = false; node.receiveShadow = false; } });
  gltf.scene = root; return gltf;
}
export function disposePetModel(root) {
  const geometries=new Set(),materials=new Set(),textures=new Set(),images=new Set();
  root.traverse(node=>{if(node.geometry)geometries.add(node.geometry);if(node.material)(Array.isArray(node.material)?node.material:[node.material]).forEach(m=>materials.add(m));});
  materials.forEach(m=>{Object.values(m).forEach(value=>{if(value?.isTexture)textures.add(value);});m.dispose();});
  textures.forEach(t=>{if(t.source?.data)images.add(t.source.data);t.dispose();});images.forEach(image=>image.close?.());geometries.forEach(g=>g.dispose());
}
export function lightPetScene(renderer,scene) {
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer),environment=pmrem.fromScene(room,.04);
  scene.environment=environment.texture;scene.environmentIntensity=.85;room.dispose();pmrem.dispose();
  const ambient=new THREE.HemisphereLight(0xeef6ff,0xd5c5b6,.65);scene.add(ambient);
  const key=new THREE.DirectionalLight(0xfff5e9,1.2);key.position.set(-3,6,5);scene.add(key);
  const fill=new THREE.DirectionalLight(0xddefff,.45);fill.position.set(4,3,2);scene.add(fill);
  return ()=>{scene.environment=null;environment.dispose();};
}
