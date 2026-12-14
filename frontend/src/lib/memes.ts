const CORRECT = ['/memes/correct-spark.jpg', '/memes/correct-heart.jpg', '/memes/correct-shock.jpg', '/memes/correct-paw.jpg'];
const WRONG = ['/memes/wrong-cry.jpg', '/memes/wrong-wallet.jpg', '/memes/wrong-point.jpg', '/memes/wrong-scream.jpg'];

export function pickMeme(good: boolean, seed: string) {
  const pool = good ? CORRECT : WRONG;
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 33 + seed.charCodeAt(index)) >>> 0;
  return pool[hash % pool.length];
}

export function sabotageMeme(type: 'swap' | 'stick') {
  return type === 'swap' ? '/memes/wrong-point.jpg' : '/memes/wrong-scream.jpg';
}

export function sabotageLine(type: 'swap' | 'stick', sourceName: string) {
  if (type === 'swap') return `Bạn đã bị tráo điểm bởi ${sourceName}`;
  return `Bạn đã bị đánh gậy −5 điểm bởi ${sourceName}`;
}
