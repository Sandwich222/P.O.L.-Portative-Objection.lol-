// Багтрек 11 (Release 1.1.6): скорость текста (п. 3, 4), фильтр «продолжается» списком (п. 5), линии скорости (п. 6),
// комментарии (п. 7), отражение в паре (п. 8), выезд персонажа (п. 9), образец текста (п. 11), кадр в PNG (п. 12),
// сцена в конец и текст кадров в файл и обратно (п. 1), кадры в другой проект (п. 2), ресурсы с другого устройства (п. 13)
import { _electron as electron } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
import { execSync } from 'child_process';
const ROOT = '/home/claude/oo';
const LIB = '/tmp/t34/Library';
execSync('rm -rf /tmp/t34 && mkdir -p /tmp/t34 && cp -al /tmp/fresh/Library /tmp/t34/ && cp --remove-destination /tmp/fresh/Library/library.json /tmp/t34/Library/library.json && chmod u+w /tmp/t34/Library/library.json');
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
  p.nextFrameId = frames.length + 1;
  Object.assign(p.options, { textStartDelay: 0, autoplaySpeed: 300, textSpeed: 35, ...opts });
  window.App.player.setProject(p);
  window.App._t.renderFrames();
}, { frames, opts });
// время печати текста кадра i (от начала текста до конца)
const typeTime = (i) => win.evaluate((i) => new Promise((res) => {
  const P = window.App.player;
  const orig = P.typeText.bind(P);
  P.typeText = async (...a) => { const t0 = P.now(); const r = await orig(...a); if (P.index === i || a) { res(Math.round(P.now() - t0)); P.typeText = orig; } return r; };
  P.playFrom(i, { manual: false });
  setTimeout(() => res(null), 15000);
}), i);

// п. 4: [#ts100] в начале кадра — текст печатается медленно (100 мс на букву), а не быстро
await setFrames([{ backgroundId: 1, text: '[#ts100]abcdefghij' }]);
R.tsLeading = await typeTime(0);
await win.evaluate(() => window.App.player.stop());
await setFrames([{ backgroundId: 1, text: 'abcdefghij' }]);
R.tsDefault = await typeTime(0);
await win.evaluate(() => window.App.player.stop());
// п. 3: «с этого кадра и дальше» (действие 13) — скорость держится во всех следующих кадрах
await setFrames([{ backgroundId: 1, text: 'abcdefghij', actions: [{ actionId: 13, actionParam: '100' }] }, { backgroundId: 1, text: 'abcdefghij' }]);
R.tsKeep = await win.evaluate(() => new Promise((res) => {
  const P = window.App.player; const out = [];
  const orig = P.typeText.bind(P);
  P.typeText = async (...a) => { const t0 = P.now(); const r = await orig(...a); out.push(Math.round(P.now() - t0)); if (out.length === 2) { P.typeText = orig; res(out); } return r; };
  P.playFrom(0);
  setTimeout(() => res(out), 15000);
}));
await win.evaluate(() => window.App.player.stop());
// меню «⏩ Скорость»: пункт «с этого кадра и дальше» ставит действие 13
await setFrames([{ backgroundId: 1, text: 'x' }]);
await win.evaluate(() => { window.App.sel = 0; window.App._t.renderFrames(); });
const speedBtn = win.locator('.frame').first().locator('button', { hasText: '⏩' }).first();
await speedBtn.click({ force: true }).catch((e) => console.error('speedBtn', e.message.slice(0, 200)));
await win.waitForTimeout(200);
R.speedMenu = await win.evaluate(() => [...document.querySelectorAll('.dropdown button, .dropdown div, .dropdown a')].map((b) => b.textContent).filter((t) => /дальше|до конца кадра/.test(t)).slice(0, 12));
await win.evaluate(() => { const b = [...document.querySelectorAll('.dropdown button, .dropdown div')].reverse().find((x) => /С этого кадра и дальше: очень медленно/.test(x.textContent)); b && b.click(); });
await win.waitForTimeout(200);
R.speedAction = await win.evaluate(() => window.App.project.groups[0].frames[0].actions);

// п. 5: кадр, куда продолжается фильтр, показывает список фильтров (как обычно)
await setFrames([
  { backgroundId: 1, text: 'a', effect: { type: 'tint', amount: 50, color: '#ff8800', blend: 'multiply', target: 63, keep: true }, extraEffects: [{ type: 'grain', amount: 42, target: 63 }] },
  { backgroundId: 1, text: 'b' },
  { backgroundId: 1, text: 'c' },
]);
await win.evaluate(() => { window.App.sel = 2; window.App._t.renderFrames(); });
await win.locator('.frame').nth(2).locator('.frame-num').click();
await win.waitForTimeout(400);
R.inheritedFilterUi = await win.evaluate(() => {
  const sec = [...document.querySelectorAll('.section')].find((s) => s.querySelector('h4')?.textContent === 'Фильтр');
  return sec ? { items: sec.querySelectorAll('.eff-item').length, types: [...sec.querySelectorAll('.eff-item select')].map((s) => s.value).filter((v) => v), hint: sec.querySelector('.eff-inherited')?.textContent.slice(0, 40), own: [...sec.querySelectorAll('button')].some((b) => b.textContent.includes('Сделать свой фильтр')) } : null;
});
// правка в продолжающем кадре меняет фильтр в кадре 1
await win.evaluate(() => {
  const sec = [...document.querySelectorAll('.section')].find((s) => s.querySelector('h4')?.textContent === 'Фильтр');
  const inp = sec.querySelector('.eff-item input[type=number]');
  inp.value = '77'; inp.dispatchEvent(new Event('change'));
});
await win.waitForTimeout(200);
R.inheritedEdit = await win.evaluate(() => ({ src: window.App.project.groups[0].frames[0].effect.amount, here: window.App.project.groups[0].frames[2].effect || null }));
await win.locator('button', { hasText: 'Сделать свой фильтр' }).first().click();
await win.waitForTimeout(200);
R.ownCopy = await win.evaluate(() => { const f = window.App.project.groups[0].frames[2]; return { type: f.effect && f.effect.type, amount: f.effect && f.effect.amount, extra: (f.extraEffects || []).length }; });

// п. 6: фон «Линии скорости» в списке фонов и рисуется
R.speedlinesInList = await win.evaluate(() => { const b = window.Assets.Lib.bg('speedlines'); return b ? { name: b.name, url: b.url } : null; });
await setFrames([{ backgroundId: 'speedlines', text: 'zoom' }]);
await win.evaluate(() => window.App.player.showStill(0));
await win.waitForTimeout(1200);
R.speedlinesDrawn = await win.evaluate(() => { const st = window.App.player.state; return !!(st.bg && st.bg.img); });

// п. 7: комментарий к кадру — в карточке, в видео не попадает (проигрыватель его не читает)
await setFrames([{ backgroundId: 1, text: 'hello' }]);
await win.locator('.frame').first().locator('button', { hasText: '💬' }).click();
await win.locator('.frame').first().locator('.frame-comment').fill('напоминание');
R.comment = await win.evaluate(() => window.App.project.groups[0].frames[0].comment);

// п. 8: «Отразить» у участника пары — отражён во всех кадрах с парой; вместе с галочкой кадра — отменяются
const pairRes = await win.evaluate(async () => {
  const p = window.App.project;
  p.pairs = [{ id: 'pp1', name: 'P', pairs: [{ characterId: 1, front: 0, offsetX: -20, offsetY: 0, size: 100 }, { characterId: 2, front: 0, offsetX: 20, offsetY: 0, size: 100, flip: true }] }];
  p.groups[0].frames = [{ id: 1, actions: [], characterId: 1, poseId: 1, backgroundId: 1, text: 'a', pair: { id: 'pp1', poseIds: {} } }, { id: 2, actions: [], characterId: 1, poseId: 1, backgroundId: 1, text: 'b', flipped: 4, pair: { id: 'pp1', poseIds: {} } }];
  const P = window.App.player; P.setProject(p);
  const out = [];
  for (const i of [0, 1]) { await P.showStill(i); out.push(P.state.chars.map((c) => [c.c.id, c.flipped])); }
  return out;
});
R.pairFlip = pairRes;

// п. 9: выезд персонажа слева — в начале персонаж за краем, потом на месте
await setFrames([{ backgroundId: 1, text: 'hello there', charEnter: { from: 'left', ms: 1500 } }], { textStartDelay: 0 });
R.slideIn = await win.evaluate(() => new Promise((res) => {
  const P = window.App.player;
  const xs = [];
  const orig = P.drawCharacter.bind(P);
  P.drawCharacter = (bmp, ch) => { const r = P.charRect(bmp, ch, P.stage().w); if (ch.enter) { const k = Math.min(1, (P.now() - ch.enter.start) / ch.enter.ms); xs.push(Math.round(k * 100)); } orig(bmp, ch); };
  P.playFrom(0);
  setTimeout(() => { P.drawCharacter = orig; P.stop(); res({ samples: xs.length, first: xs[0], last: xs[xs.length - 1], doneAfter: !P.state.chars.some((c) => c.enter) }); }, 2500);
}));

// п. 1: текст кадров в файл и обратно (по id кадра), теги сохраняются
await setFrames([{ backgroundId: 1, text: '[#ts50]Hello [#/r]world[/#]' }, { backgroundId: 1, text: 'Line\nsecond', customName: 'Bob' }]);
await win.evaluate(() => { window.App.project.aliases = [{ from: 'Phoenix', to: 'Phoenix' }]; });
R.textOut = await win.evaluate(() => window.App._t.framesToText());
const translated = R.textOut.replace('Hello', 'Привет').replace('world', 'мир').replace('Line\nsecond', 'Строка\nвторая').replace(/(· name ===\n)Bob/, '$1Боб').replace(/(alias · Phoenix ===\n)Phoenix/, '$1Феникс')
  .split('\n').filter((l) => !/^=== 1 ·/.test(l) || true).join('\r\n');
R.textIn = await win.evaluate((t) => { const r = window.App._t.textToFrames(t); const fr = window.App.project.groups[0].frames; return { r, f1: fr[0].text, f2: fr[1].text, name: fr[1].customName, alias: window.App.project.aliases[0].to }; }, translated);

// п. 1: «Добавить сцену в конец» — кадры второго файла после последнего, пары переносятся, настройки — действиями
await setFrames([{ backgroundId: 1, text: 'scene A' }], { textSpeed: 35, chatbox: '0' });
const B = { type: 'scene', options: { textSpeed: 60, chatbox: '1', autoplaySpeed: 500, textBlipFrequency: 64 }, aliases: [{ from: 'Edgeworth', to: 'Miles' }], pairs: [{ id: 'pairB', name: 'B', pairs: [{ characterId: 1, front: 0, offsetX: 0, offsetY: 0, size: 100 }] }], groups: [{ id: 'g', comments: {}, name: 'Main', type: 'normal', frames: [{ id: 1, characterId: 1, poseId: 1, backgroundId: 2, text: 'scene B1', actions: [], pair: { id: 'pairB', poseIds: {} } }, { id: 2, characterId: 1, poseId: 1, backgroundId: 2, text: 'scene B2', actions: [] }] }], version: 5, nextFrameId: 3 };
fs.writeFileSync('/tmp/t34/B.objection', Buffer.from(JSON.stringify(B)).toString('base64'));
R.append = await win.evaluate(async () => {
  await window.App._t.appendScene(await window.api.project.readPath('/tmp/t34/B.objection'));
  await new Promise((r) => setTimeout(r, 300));
  document.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
  const p = window.App.project; const fr = p.groups[0].frames;
  return { texts: fr.map((f) => f.text), ids: fr.map((f) => f.id), firstB: fr[1].actions, pair: fr[1].pair && fr[1].pair.id, pairs: p.pairs.map((x) => x.id), aliases: p.aliases.map((a) => a.from) };
});

// п. 2: кадры в другой проект: пара добавляется в новый проект, буфер переживает открытие другого проекта
R.crossPaste = await win.evaluate(async () => {
  const p = window.App.project;
  p.pairs = [{ id: 'pX', name: 'X', pairs: [{ characterId: 1, front: 0, offsetX: 10, offsetY: 0, size: 100 }] }];
  p.groups[0].frames = [{ id: 1, characterId: 1, poseId: 1, backgroundId: 1, text: 'flashback', actions: [], pair: { id: 'pX', poseIds: {} } }];
  window.App.player.setProject(p);
  window.App.sel = 0; window.App.multi = new Set();
  window.App._t.copyFrames(true, 0);
  const stored = !!localStorage.getItem('oo.clip');
  window.App._t.setProject({ type: 'scene', options: {}, aliases: [], pairs: [], groups: [{ id: 'g2', comments: {}, name: 'Main', type: 'normal', frames: [{ id: 1, text: 'other', actions: [] }] }] });
  window.App._t.pasteFrames(1);
  await new Promise((r) => setTimeout(r, 200));
  document.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
  const q = window.App.project;
  return { stored, texts: q.groups[0].frames.map((f) => f.text), ids: q.groups[0].frames.map((f) => f.id), pair: q.groups[0].frames[1].pair, pairs: q.pairs.map((x) => [x.id, x.pairs[0].offsetX]) };
});

// п. 12: кадр в PNG — размер по выбору, текст целиком
await setFrames([{ backgroundId: 1, text: 'PNG test frame' }]);
R.png = await win.evaluate(async () => {
  const data = await window.App._t.renderFramePng(0, { H: 720 });
  const bmp = await createImageBitmap(new Blob([data], { type: 'image/png' }));
  const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
  let nonBlack = 0; for (let i = 0; i < d.length; i += 4000) if (d[i] + d[i + 1] + d[i + 2] > 30) nonBlack++;
  return { w: bmp.width, h: bmp.height, nonBlack, samples: Math.floor(d.length / 4000) };
});
// диалог открывается
R.pngDialog = await win.evaluate(async () => { window.App._t.framePng(0); await new Promise((r) => setTimeout(r, 300)); const t = document.querySelector('.modal-wrap')?.textContent || ''; document.querySelectorAll('.modal-wrap').forEach((m) => m.remove()); return t.includes('Сохранить PNG'); });

// п. 11: образец текста в редакторе текстбокса
R.tbSample = await win.evaluate(async () => {
  const el = window.LibraryUI.textboxEditor(window.LibraryUI.newTextbox ? window.LibraryUI.newTextbox() : { id: 1, name: 't', text: {}, nameplate: {}, nextButton: {} }, { audio: window.App.audio, aspectRatio: '16:9' });
  const root = el.el || el;
  return !!(root.querySelector && root.querySelector('.tb-sample textarea'));
});

// п. 13: ресурсы, добавленные вручную на другом устройстве — объяснение вместо скачивания
R.localMissing = await win.evaluate(async () => {
  const p = window.App.project;
  p.groups[0].frames = [{ id: 1, characterId: 900123456, poseId: 1, backgroundId: 900123457, text: 'x', actions: [] }];
  window.App.player.setProject(p);
  setTimeout(() => {}, 0);
  const pr = window.App.checkMissing ? window.App.checkMissing(true) : null;
  await new Promise((r) => setTimeout(r, 400));
  const txt = document.querySelector('.modal-wrap')?.textContent || '';
  document.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
  return { hasNote: txt.includes('добавлены в программу вручную'), noDownloadBtn: !txt.includes('Скачать'), pr: !!pr };
});

R.logs = logs.filter((l) => !/favicon|ERR_FILE_NOT_FOUND|net::/.test(l)).slice(0, 10);
console.log(JSON.stringify(R, null, 1));
await app.close();
