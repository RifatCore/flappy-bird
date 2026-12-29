/**
 * Asset preloader for all original sprites in ./sprites/.
 * Preserves original aspect ratios and fails gracefully with progress callbacks.
 */

const SPRITE_PATHS = Object.freeze({
  bgDay: './sprites/background-day.png',
  bgNight: './sprites/background-night.png',
  base: './sprites/base.png',
  pipeGreen: './sprites/pipe-green.png',
  pipeRed: './sprites/pipe-red.png',
  message: './sprites/message.png',
  gameover: './sprites/gameover.png',
  yellowUp: './sprites/yellowbird-upflap.png',
  yellowMid: './sprites/yellowbird-midflap.png',
  yellowDown: './sprites/yellowbird-downflap.png',
  blueUp: './sprites/bluebird-upflap.png',
  blueMid: './sprites/bluebird-midflap.png',
  blueDown: './sprites/bluebird-downflap.png',
  redUp: './sprites/redbird-upflap.png',
  redMid: './sprites/redbird-midflap.png',
  redDown: './sprites/redbird-downflap.png',
  digit0: './sprites/0.png',
  digit1: './sprites/1.png',
  digit2: './sprites/2.png',
  digit3: './sprites/3.png',
  digit4: './sprites/4.png',
  digit5: './sprites/5.png',
  digit6: './sprites/6.png',
  digit7: './sprites/7.png',
  digit8: './sprites/8.png',
  digit9: './sprites/9.png',
});

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite: ${src}`));
    img.src = src;
  });
}

export async function loadAssets(onProgress) {
  const entries = Object.entries(SPRITE_PATHS);
  const raw = {};
  let loadedCount = 0;

  await Promise.all(
    entries.map(async ([key, path]) => {
      const img = await loadImage(path);
      raw[key] = img;
      loadedCount += 1;
      if (typeof onProgress === 'function') {
        onProgress(loadedCount / entries.length);
      }
    }),
  );

  return {
    bgDay: raw.bgDay,
    bgNight: raw.bgNight,
    base: raw.base,
    pipes: {
      green: raw.pipeGreen,
      red: raw.pipeRed,
    },
    message: raw.message,
    gameover: raw.gameover,
    birds: {
      yellow: [raw.yellowUp, raw.yellowMid, raw.yellowDown, raw.yellowMid],
      blue: [raw.blueUp, raw.blueMid, raw.blueDown, raw.blueMid],
      red: [raw.redUp, raw.redMid, raw.redDown, raw.redMid],
    },
    digits: [
      raw.digit0,
      raw.digit1,
      raw.digit2,
      raw.digit3,
      raw.digit4,
      raw.digit5,
      raw.digit6,
      raw.digit7,
      raw.digit8,
      raw.digit9,
    ],
  };
}
