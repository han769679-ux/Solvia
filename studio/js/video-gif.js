// 휴대폰으로 찍은 영상을 상세페이지용 3초 GIF(가로 860px)로 바꾼다. 영상은 이 화면에서만 쓰고 저장·전송하지 않는다.
// SOLVIA 777(solvia777/index.html)에도 [영상→GIF 시작]~[끝] 부분이 똑같이 들어 있다. 고치면 두 곳을 같이 고친다(tests/video-gif.test.mjs가 비교).
import { GIFEncoder, quantize, applyPalette } from '../vendor/gifenc.esm.js';

// [영상→GIF 시작]
const GIF_WIDTH = 860;
const GIF_SECONDS = 3;
const GIF_FPS = 10;
const GIF_GOAL_BYTES = 5 * 1024 * 1024;
const GIF_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_WAIT_MS = 15000;
// 앞에서부터 해 보고 5MB 안에 들면 멈춘다. every = 몇 장마다 하나, same = 이만큼 비슷한 점은 앞 장면을 그대로 둔다
const GIF_STEPS = [{ every: 1, colors: 128, same: 10 }, { every: 1, colors: 64, same: 18 }, { every: 2, colors: 64, same: 18 }, { every: 2, colors: 32, same: 28 }];

const isVideoFile = (file) => file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(file.name);

function videoEvent(video, name, start) {
  return new Promise((resolve, reject) => {
    const fail = () => { done(); reject(new Error('이 영상은 읽을 수 없습니다. 휴대폰 카메라 설정에서 "호환성 우선"(MP4, H.264)으로 다시 찍어 주세요.')); };
    const ok = () => { done(); resolve(); };
    const timer = setTimeout(fail, VIDEO_WAIT_MS);
    function done() { clearTimeout(timer); video.removeEventListener(name, ok); video.removeEventListener('error', fail); }
    video.addEventListener(name, ok);
    video.addEventListener('error', fail);
    start();
  });
}

/** 영상에서 3초를 초당 10장씩 뽑는다. startAt을 비우면 영상 가운데 3초. 세로로 긴 영상은 가운데를 정사각형으로 자른다. */
async function videoFrames(file, startAt, onProgress) {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  try {
    await videoEvent(video, 'loadeddata', () => { video.src = url; video.load(); });
    if (!Number.isFinite(video.duration) || !video.videoWidth) throw new Error('영상 길이를 알 수 없습니다. 휴대폰 카메라로 찍은 MP4 영상을 넣어 주세요.');
    const long = Math.min(GIF_SECONDS, video.duration);
    const last = video.duration - long;
    const from = startAt === null ? last / 2 : Math.min(Math.max(0, startAt), last);
    const scale = GIF_WIDTH / video.videoWidth;
    const height = Math.min(GIF_WIDTH, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = GIF_WIDTH; canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const count = Math.max(1, Math.floor(long * GIF_FPS));
    const frames = [];
    for (let i = 0; i < count; i += 1) {
      const at = from + (i + 0.5) / GIF_FPS;
      if (Math.abs(video.currentTime - at) > 0.001) await videoEvent(video, 'seeked', () => { video.currentTime = at; });
      ctx.drawImage(video, 0, (height - video.videoHeight * scale) / 2, GIF_WIDTH, video.videoHeight * scale);
      frames.push(ctx.getImageData(0, 0, GIF_WIDTH, height).data);
      onProgress?.(Math.round(((i + 1) / count) * 50));
    }
    return { frames, height };
  } finally {
    video.removeAttribute('src'); video.load();
    URL.revokeObjectURL(url);
  }
}

/** 여러 장에서 고르게 뽑은 점으로 색을 한 번만 정한다(장마다 색이 바뀌면 화면이 깜빡인다). */
function sharedPalette(frames, colors) {
  const picks = frames.filter((_, i) => i % Math.ceil(frames.length / 6) === 0);
  const step = 7;
  const perFrame = Math.floor(frames[0].length / 4 / step);
  const sample = new Uint8ClampedArray(picks.length * perFrame * 4);
  picks.forEach((frame, n) => {
    for (let i = 0; i < perFrame; i += 1) for (let c = 0; c < 4; c += 1) sample[(n * perFrame + i) * 4 + c] = frame[i * step * 4 + c];
  });
  return quantize(sample, colors - 1);
}

async function encodeGif(frames, height, { every, colors, same }, onFrame) {
  const palette = sharedPalette(frames, colors);
  const clear = palette.length; // 투명: 앞 장면을 그대로 보여 준다
  const table = [...palette, [0, 0, 0]];
  const used = frames.filter((_, i) => i % every === 0);
  const gif = GIFEncoder();
  let shown = null; // 지금 화면에 보이는 원래 색
  for (const [n, frame] of used.entries()) {
    const index = applyPalette(frame, palette);
    if (!shown) shown = frame.slice();
    else {
      for (let p = 0, o = 0; p < index.length; p += 1, o += 4) {
        const diff = Math.max(Math.abs(frame[o] - shown[o]), Math.abs(frame[o + 1] - shown[o + 1]), Math.abs(frame[o + 2] - shown[o + 2]));
        if (diff <= same) index[p] = clear;
        else { shown[o] = frame[o]; shown[o + 1] = frame[o + 1]; shown[o + 2] = frame[o + 2]; }
      }
    }
    gif.writeFrame(index, GIF_WIDTH, height, { palette: n ? undefined : table, transparent: n > 0, transparentIndex: clear, delay: (1000 / GIF_FPS) * every, dispose: 1 });
    onFrame?.(n + 1, used.length);
    await new Promise((resolve) => setTimeout(resolve)); // 화면이 멈춘 것처럼 보이지 않게
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

/** @returns {Promise<{ blob: Blob, height: number }>} 5MB를 목표로 줄이고, 10MB를 넘으면 오류 */
async function videoToGif(file, { startAt = null, onProgress } = {}) {
  const { frames, height } = await videoFrames(file, startAt, onProgress);
  let blob = null;
  for (const step of GIF_STEPS) {
    blob = await encodeGif(frames, height, step, (n, all) => onProgress?.(50 + Math.round((n / all) * 49)));
    if (blob.size <= GIF_GOAL_BYTES) break;
  }
  if (blob.size > GIF_MAX_BYTES) throw new Error('GIF가 10MB를 넘습니다. 휴대폰을 고정하고 단순한 배경에서 다시 찍어 주세요.');
  return { blob, height };
}
// [영상→GIF 끝]

export { videoToGif, isVideoFile };
