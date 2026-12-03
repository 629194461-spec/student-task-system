// Scene and illustration share the same thresholds, including the Lv.100 milestone.
export const SCENES = [
  { min:1, name:'星星小屋 · 起居角', artwork:'hatchling' },
  { min:10, name:'星星小屋', artwork:'companion' },
  { min:30, name:'阅读树屋', artwork:'explorer' },
  { min:60, name:'月光花园', artwork:'shining' },
  { min:90, name:'月光花园 · 星空露台', artwork:'guardian' },
  { min:100, name:'守护者星台', artwork:'guardian-max' }
];
export function sceneIndex(level) {
  const normalized = Math.max(1, Math.min(100, Number(level) || 1));
  return SCENES.findLastIndex(scene => normalized >= scene.min);
}
export function rabbitArtwork(level = 1) {
  return `/assets/pets/stages/star-ring-bunny-v1/${SCENES[sceneIndex(level)].artwork}.webp`;
}

// A saved background remains selected as the rabbit grows. Null follows its level.
export function petBackgroundIndex(pet) {
  const selected = SCENES.findIndex(scene => scene.artwork === pet?.backgroundCode && scene.min <= (pet?.level || 1));
  return selected >= 0 ? selected : sceneIndex(pet?.level);
}
