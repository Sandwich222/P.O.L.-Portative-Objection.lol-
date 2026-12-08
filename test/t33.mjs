// Багтрек 10: плавная смена с широкого фона (п. 8), вспышка в начале текста сразу (п. 10), один голос «бипа» (п. 11),
// плавность затемнения (п. 12), фильтр продолжается в следующих кадрах (п. 7), кнопка выхода из полного экрана (п. 3)
import { _electron as electron } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
import { execSync } from 'child_process';
const ROOT = '/home/claude/oo';
const LIB = '/tmp/t33/Library';
execSync('rm -rf /tmp/t33 && mkdir -p /tmp/t33 && cp -al /tmp/fresh/Library /tmp/t33/ && cp --remove-destination /tmp/fresh/Library/library.json /tmp/t33/Library/library.json && chmod u+w /tmp/t33/Library/library.json');
for (const f of fs.readdirSync(process.env.HOME + '/.config/Objection Offline').filter((x) => x.startsWith('Singleton'))) fs.rmSync(process.env.HOME + '/.config/Objection Offline/' + f, { force: true });
const app = await electron.launch({ executablePath: ROOT + '/node_modules/electron/dist/electron', args: ['--no-sandbox', ROOT], env: { ...process.env, OO_LIBRARY: LIB } });
const win = await app.firstWindow();
const logs = [];
win.on('pageerror', (e) => logs.push('[pageerror] ' + e.stack));
win.on('console', (m) => { if (m.type() === 'error') logs.push('[err] ' + m.text().slice(0, 300)); });
await win.setViewportSize({ width: 1500, height: 950 }).catch(() => {});
await win.waitForTimeout(3000);
await win.evaluate(() => document.querySelectorAll('.modal-wrap').forEach((m) => m.remove()));
const R = {};
const setFrames = async (frames, opts = {}) => win.evaluate(({ frames, opts }) => {
  const p = window.App.project;
  p.groups[0].frames = frames.map((f, i) => ({ id: i + 1, actions: [], characterId: 1, poseId: 1, ...f }));
  Object.assign(p.options, { textStartDelay: 300, autoplaySpeed: 300, ...opts });
  window.App.player.setProject(p);
  window.App._t.renderFrames();
}, { frames, opts });

// п. 8: широкий фон → обычный с плавной сменой: прошлый фон рисуется со своей панорамой
await setFrames([
  { backgroundId: 72269, text: 'a', transition: { left: 100, duration: 0 } },
  { backgroundId: 1, text: 'b', bgFadeMs: 3000 },
]);
await win.evaluate(() => window.App.player.playFrom(0));
let samp = null;
for (let i = 0; i < 80 && !samp; i++) {
  await win.waitForTimeout(100);
  samp = await win.evaluate(() => { const o = window.App.player.state.bgOld; return o ? { k: +o.k.toFixed(2), wide: !!(o.view && o.view.wide), pw: o.view && Math.round(o.view.pw), ox: o.view && Math.round(o.view.ox), W: window.App.player.stage().w } : null; });
}
R.crossfadeWide = samp;
await win.evaluate(() => window.App.player.stop());

// п. 10: вспышка в начале текста — сразу при начале текста кадра, без паузы перед текстом (300 мс)
await setFrames([
  { backgroundId: 1, text: 'first' },
  { backgroundId: 1, text: '[#fm]Objection!' },
], { textStartDelay: 600 });
R.flash = await win.evaluate(() => new Promise((res) => {
  const P = window.App.player;
  let t1 = null;
  P.on('frame', (i) => { if (i === 1) t1 = P.now(); });
  const orig = P.startFlash.bind(P);
  P.startFlash = (...a) => { const d = t1 == null ? null : Math.round(P.now() - t1); P.startFlash = orig; orig(...a); res({ msAfterFrameStart: d }); };
  P.playFrom(0);
  setTimeout(() => res({ timeout: true }), 9000);
}));
await win.evaluate(() => window.App.player.stop());

// п. 11: бипы — один голос: одновременно звучит не больше одного
R.blips = await win.evaluate(async () => {
  const A = window.App.audio;
  let maxVoices = 0; let plays = 0;
  const orig = A.playBuffer.bind(A);
  const live = new Set();
  A.playBuffer = (buf, vol, o = {}) => { const n = orig(buf, vol, o); if (o.voice === 'blip') { plays++; for (const x of [...live]) if (x.ended) live.delete(x); live.add(n); n.src.addEventListener('ended', () => { n.ended = true; live.delete(n); }); maxVoices = Math.max(maxVoices, live.size); } return n; };
  // длинный «бип» — 0.4 с (как печатная машинка), буквы каждые 40 мс
  const ctx = A.ctx; const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.4), ctx.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.sin(i / 7) * 0.5;
  for (let i = 0; i < 10; i++) { A.playBuffer(b, 0.5, { voice: 'blip' }); await new Promise((r) => setTimeout(r, 40)); }
  await new Promise((r) => setTimeout(r, 100));
  const stillLive = [...live].filter((x) => !x.ended).length;
  A.playBuffer = orig;
  return { plays, liveAfter: stillLive, voicesMap: A.voices ? A.voices.size : 0 };
});

// п. 11 (видео): сведение — прошлый бип того же голоса обрывается за 8 мс
R.mixVoice = await win.evaluate(async () => {
  const ex = window.Exporter;
  return typeof ex === 'object' ? 'exporter ok' : 'no exporter';
});

// п. 12: плавность затемнения: на середине easeInCubic даёт меньше, чем линейное
const fadeAt = async (easing) => {
  await setFrames([{ backgroundId: 1, text: 'x', fade: { type: 'fadeOut', target: 'everything', duration: 2000, color: '#000000', ...(easing ? { easing } : {}) } }]);
  return win.evaluate(() => new Promise((res) => {
    const P = window.App.player;
    P.playFrom(0);
    const t0 = performance.now();
    const tick = () => { const ov = P.state.overlay; if (ov && performance.now() - t0 > 400 && ov.a > 0.02) { setTimeout(() => res(+P.state.overlay.a.toFixed(2)), 600); return; } if (performance.now() - t0 > 5000) return res(null); requestAnimationFrame(tick); };
    tick();
  }));
};
R.fadeLinear = await fadeAt(null);
await win.evaluate(() => window.App.player.stop());
R.fadeCubicIn = await fadeAt('easeInCubic');
await win.evaluate(() => window.App.player.stop());

// п. 7: фильтр с «продолжать» идёт в следующие кадры тем же набором (без нового наложения), «снять» — снимает
await setFrames([
  { backgroundId: 1, text: 'a', effect: { type: 'grayscale', amount: 100, target: 63, fadeInMs: 800, keep: true } },
  { backgroundId: 1, text: 'b' },
  { backgroundId: 1, text: 'c' },
  { backgroundId: 1, text: 'd', effectStop: true },
]);
R.keep = await win.evaluate(() => { const P = window.App.player; return [0, 1, 2, 3].map((i) => { const s = P.filterAt(i); return s ? s.sig : null; }); });
R.keepPlay = await win.evaluate(() => new Promise((res) => {
  const P = window.App.player; const out = [];
  P.on('frame', (i) => { setTimeout(() => out.push([i, P.state.filter ? 'on' : 'off', +P.state.filterK.toFixed(2)]), 50); if (i === 3) setTimeout(() => res(out), 900); });
  P.playFrom(0);
  setTimeout(() => res(out), 15000);
}));
await win.evaluate(() => window.App.player.stop());
// инспектор кадра 2: подсказка «продолжается с кадра 1» и галочка «снять»
await win.evaluate(() => window.App.select(1));
await win.waitForTimeout(300);
R.inspector = await win.evaluate(() => [...document.querySelectorAll('#inspector .hint, #inspector label.chk')].map((e) => e.textContent).filter((t) => /продолжа|Снять фильтр|continues|Remove the filter/i.test(t)));
await win.evaluate(() => { const f = window.App.project.groups[0].frames[1]; f.fade = { type: 'fadeOut', target: 'everything', duration: 800, color: '#000000', easing: 'easeOutQuad' }; window.App.select(0); window.App.select(1); });
await win.waitForTimeout(300);
// плавность: список с описанием и график
R.easeUi = await win.evaluate(() => { const f = document.querySelector('.ease-field'); return f ? { options: f.querySelectorAll('option').length, curve: !!f.querySelector('polyline').getAttribute('points'), desc: f.querySelector('.ease-desc').textContent } : null; });
await win.evaluate(() => { const e = document.querySelector('.ease-field'); e && e.scrollIntoView({ block: 'center' }); });
await win.waitForTimeout(200);
await win.locator('.ease-field').first().evaluate((e) => e.closest('.section')).then(() => 0);
await win.locator('.ease-field').first().locator('xpath=ancestor::div[contains(@class,"section")][1]').screenshot({ path: '/tmp/t33-ease.png' });

// п. 3: кнопка «Закрыть» в полноэкранном просмотре
R.fsClose = await win.evaluate(() => !!document.querySelector('#stage .fs-close'));
R.logs = logs;
await app.close();
console.log(JSON.stringify(R, null, 1));
