// Vídeo automático "¡VÓTAME!" para los nominados al 8 de la semana.
// La app dibuja las capas (fondo, titular, carta y pie) como PNG con la misma
// estética que el resto de tarjetas y aquí se animan con ffmpeg en un MP4
// vertical 1080x1920 listo para historia o reel. El jugador no graba nada.
import { spawn } from 'node:child_process';

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_SECONDS = 7;
const FPS = 30;

// Dónde va cada capa (en píxeles del vídeo) y su tamaño.
export const LAYERS = {
  bg: { width: VIDEO_WIDTH, height: VIDEO_HEIGHT },
  headline: { width: VIDEO_WIDTH, height: 480, top: 270 },
  card: { width: 780, height: 1060, top: 680 },
  footer: { width: VIDEO_WIDTH, height: 220, top: 1670 },
};

/**
 * Argumentos de ffmpeg. Línea de tiempo (s):
 *  0.0  el fondo aparece desde negro
 *  0.4  la carta entra creciendo (0.55→1) y después flota suave
 *  1.0  el titular baja desde arriba y "¡VÓTAME!" late
 *  1.8  aparece el pie con cómo votar
 *  6.4  todo se funde a negro para que el bucle de Instagram no corte en seco
 */
export function buildFfmpegArgs({ bg, headline, card, footer }, output) {
  const T = VIDEO_SECONDS;
  const c = LAYERS.card;
  const h = LAYERS.headline;
  const f = LAYERS.footer;
  // Entrada de la carta: easing (1-(1-p)^3) sobre 0.7 s y luego respiración ±1,5 %.
  const cardScale = `if(lt(t,0.4),0.55,if(lt(t,1.1),0.55+0.45*(1-pow(1-(t-0.4)/0.7,3)),1+0.015*sin(2*PI*(t-1.1)/2.4)))`;
  const headScale = `if(lt(t,1.0),1,1+0.03*abs(sin(PI*(t-1.0)/0.9)))`;
  // Cada capa se lleva primero a su tamaño exacto: los móviles la capturan a su densidad (2x, 3x…).
  const fit = (name) => `scale=${LAYERS[name].width}:${LAYERS[name].height}:flags=lanczos`;
  const filter = [
    `[0:v]${fit('bg')},format=rgba,fade=t=in:st=0:d=0.5[bg]`,
    `[2:v]${fit('card')},format=rgba,scale=w='trunc(${c.width}*(${cardScale})/2)*2':h='trunc(${c.height}*(${cardScale})/2)*2':eval=frame,fade=t=in:st=0.4:d=0.4:alpha=1[card]`,
    `[1:v]${fit('headline')},format=rgba,scale=w='trunc(${h.width}*(${headScale})/2)*2':h='trunc(${h.height}*(${headScale})/2)*2':eval=frame,fade=t=in:st=1.0:d=0.5:alpha=1[head]`,
    `[3:v]${fit('footer')},format=rgba,fade=t=in:st=1.8:d=0.6:alpha=1[foot]`,
    `[bg][card]overlay=x='(W-w)/2':y='${c.top}+(${c.height}-h)/2+if(lt(t,1.1),0,10*sin(2*PI*(t-1.1)/2.4))':eval=frame[v1]`,
    `[v1][head]overlay=x='(W-w)/2':y='${h.top}+(${h.height}-h)/2-if(lt(t,1.5),120*pow(1-max(t-1.0,0)/0.5,2),0)':eval=frame[v2]`,
    `[v2][foot]overlay=x=0:y=${f.top},fade=t=out:st=${T - 0.6}:d=0.6,format=yuv420p[out]`,
  ].join(';');

  const loop = (file) => ['-loop', '1', '-framerate', String(FPS), '-t', String(T), '-i', file];
  return [
    '-y', '-hide_banner', '-loglevel', 'error',
    ...loop(bg), ...loop(headline), ...loop(card), ...loop(footer),
    // Pista de audio en silencio: algunos móviles e Instagram la esperan.
    '-f', 'lavfi', '-t', String(T), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex', filter,
    '-map', '[out]', '-map', '4:a',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '64k', '-shortest',
    '-movflags', '+faststart',
    output,
  ];
}

/** Lanza ffmpeg (FFMPEG_PATH o el del sistema). Rechaza si falla o tarda más de 60 s. */
export function renderVoteMeVideo(layers, output, { ffmpegPath = process.env.FFMPEG_PATH || 'ffmpeg', timeoutMs = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, buildFfmpegArgs(layers, output), { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error.code === 'ENOENT' ? new Error('ffmpeg no está instalado en el servidor') : error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error(`ffmpeg terminó con código ${code}: ${stderr.trim()}`));
    });
  });
}
