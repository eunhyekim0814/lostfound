// 분류 모듈 (F-01 [AI]): 사진 1장 → { category, prob, ms, model }
// config.MODEL 이 'mobilenet' 이면 MobileNet v2 + 종류 변환표, 'clip' 이면 CLIP.
export const CATS = ['의류', '물병·텀블러', '필기구·필통', '책·공책', '전자기기·소품', '기타'];
const CLIP_LABELS = {
  '의류': 'clothing such as a jacket, hoodie, shirt, hat or shoes',
  '물병·텀블러': 'a water bottle or a tumbler',
  '필기구·필통': 'a pen, a pencil or a pencil case',
  '책·공책': 'a book or a notebook',
  '전자기기·소품': 'an electronic device or small accessory such as earphones, a charger, glasses, a wallet or a watch',
  '기타': 'some other object such as an umbrella, a bag or a ball',
  '빈 화면': 'an empty shelf or an empty table with nothing on it'
};
let impl = null;

export async function loadClassifier(kind) {
  if (kind === 'clip') {
    const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
    const clip = await pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32');
    const texts = Object.values(CLIP_LABELS);
    const back = Object.fromEntries(Object.entries(CLIP_LABELS).map(([k, v]) => [v, k]));
    impl = { name: 'CLIP', async run(canvas) {
      const out = await clip(canvas.toDataURL('image/jpeg', 0.9), texts, { hypothesis_template: 'a photo of {}' });
      return { category: back[out[0].label], prob: out[0].score };
    } };
  } else {
    const [map, net] = await Promise.all([
      fetch('model/lostfound_mobilenet_map.json').then(r => r.json()),
      window.mobilenet.load({ version: 2, alpha: 1.0 })
    ]);
    impl = { name: 'MobileNet v2', async run(canvas) {
      const all = await net.classify(canvas, 1000);          // 1,000가지 이름과 확률
      const sums = {};
      for (const p of all) {                                  // 변환표로 6종류에 더하기
        const c = map.byName[p.className];
        if (c) sums[c] = (sums[c] || 0) + p.probability;
      }
      let category = '기타', prob = 0;
      for (const [c, s] of Object.entries(sums)) if (s > prob) { category = c; prob = s; }
      if (prob < map.threshold) category = '기타';
      return { category, prob };
    } };
  }
  return impl.name;
}

export async function classify(canvas) {
  const t = performance.now();
  const r = await impl.run(canvas);
  return { ...r, ms: performance.now() - t, model: impl.name };
}
