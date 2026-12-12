// Auto-captured share clip: the game canvas is composited into a 9:16 frame (title band, action, watermark)
// and recorded with MediaRecorder. Recording restarts every 12 s until Kumar is drowsy, then runs through
// the capture and stops 2.3 s into the cutscene, so the kept clip is the last few seconds of the catch.
import { fmtTime } from './util.js';

const W = 540, H = 960;
export class Clip {
  constructor(src, low) {
    this.src = src; this.fps = low ? 20 : 24;
    this.ok = !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
    this.cv = document.createElement('canvas'); this.cv.width = W; this.cv.height = H; this.g = this.cv.getContext('2d');
    this.mime = this.ok ? ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)) : null;
    if (!this.mime) this.ok = false;
    this.reset();
  }
  reset() { this.stopRec(false); this.blob = null; this.last = 0; this.done = null; this.locked = false; }
  begin(now) {
    const rec = new MediaRecorder(this.stream ||= this.cv.captureStream(this.fps), { mimeType: this.mime, videoBitsPerSecond: 2.5e6 });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    this.done = new Promise(res => { rec.onstop = () => { if (rec.keep) this.blob = new Blob(chunks, { type: this.mime.split(';')[0] }); res(this.blob); }; });
    rec.start(500); this.rec = rec; this.recT = now;
  }
  stopRec(keep) { const r = this.rec; this.rec = null; if (r && r.state !== 'inactive') { r.keep = keep; r.stop(); } }
  // Called right after renderer.render, in the same frame (no preserveDrawingBuffer needed).
  frame(G, now) {
    if (!this.ok || !G.running || G.introT > 0) return;
    const T = G.tiger;
    if (T.state === 'drowsy' || G.over) this.locked = true;
    if (G.over) { if (this.rec && G.cutT > 2.3) this.stopRec(G.win); if (!this.rec) return; }
    else if (!this.rec || (!this.locked && now - this.recT > 12000)) { this.stopRec(false); this.begin(now); }
    if (now - this.last < 1000 / this.fps) return; this.last = now;
    const g = this.g, s = this.src, sw = s.width, sh = s.height, ch = 640, cw = Math.min(sw, sh * W / ch);
    g.fillStyle = '#111'; g.fillRect(0, 0, W, H);
    g.drawImage(s, (sw - cw) / 2, 0, cw, sh, 0, 150, W, ch);
    g.fillStyle = '#e8862a'; g.fillRect(0, 0, W, 150);
    g.fillStyle = '#111'; g.font = '900 44px system-ui'; g.textAlign = 'center';
    g.fillText(G.over && G.win ? `${G.tigerName.toUpperCase()} CAUGHT!` : `CATCHING ${G.tigerName.toUpperCase()}`, W / 2, 70);
    g.font = '800 24px system-ui'; g.fillText(`${G.M.title} · ${fmtTime(G.M.timer - G.timeLeft)}`, W / 2, 115);
    g.fillStyle = '#fff'; g.font = '800 26px system-ui'; g.fillText(`Dose ${Math.round(Math.min(1, T.dose) * 100)}%  ·  ${'⭐'.repeat(Math.min(5, Math.floor(G.panic / 20)))}`, W / 2, 850);
    g.font = '700 20px system-ui'; g.globalAlpha = 0.8; g.fillText('jsoumyanarayanan.github.io/vettai-raja', W / 2, 895); g.fillText('GAME · FICTION', W / 2, 928); g.globalAlpha = 1;
  }
  async share(title) {
    if (!this.blob) return 'none';
    const ext = this.blob.type.includes('mp4') ? 'mp4' : 'webm', file = new File([this.blob], `kutti-raja-capture.${ext}`, { type: this.blob.type });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title, text: title + ' (Game · fiction)' }); return 'shared'; } catch { /* cancelled: fall through to download */ } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'downloaded';
  }
}
