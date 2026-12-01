// Turns the raw Playwright recording of the walkthrough into e2e/videos/*.mp4 at 1.5x speed.
// H.264 + yuv420p + faststart: plays everywhere and uploads cleanly to LinkedIn.
// Usage: npm run e2e:video [-- <speed>]   (default 1.5)
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const speed = Number(process.argv[2] ?? 1.5);
const results = path.join(root, 'test-results');
const outDir = path.join(root, 'e2e', 'videos');

function findVideos(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findVideos(full));
    else if (entry.name.endsWith('.webm') && full.includes('walkthrough')) found.push(full);
  }
  return found;
}

const videos = findVideos(results).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
if (videos.length === 0) {
  console.error('No walkthrough recording found in test-results. Run: npm run e2e:showcase');
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `barber-booking-walkthrough-${speed}x.mp4`);
const args = [
  '-y',
  '-i',
  videos[0],
  '-filter:v',
  `setpts=PTS/${speed},fps=30,scale=1440:900:flags=lanczos`,
  '-an',
  '-c:v',
  'libx264',
  '-preset',
  'slow',
  '-crf',
  '18',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  out,
];
console.log(`ffmpeg ${speed}x: ${path.relative(root, videos[0])} -> ${path.relative(root, out)}`);
const run = spawnSync(ffmpeg, args, { stdio: 'inherit' });
process.exit(run.status ?? 1);
