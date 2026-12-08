// Багтрек 10, п. 9: библиотека не теряет ресурсы — проверка при запуске ничего не удаляет, регистр букв чинится,
// пропавшие из library.json ресурсы собираются по папкам, копии library.json
import { _electron as electron } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
import { execSync } from 'child_process';
const ROOT = '/home/claude/oo';
const LIB = '/tmp/t32/Library';
execSync('rm -rf /tmp/t32 && mkdir -p /tmp/t32 && cp -al /tmp/fresh/Library /tmp/t32/ && cp --remove-destination /tmp/fresh/Library/library.json /tmp/t32/Library/library.json && chmod u+w /tmp/t32/Library/library.json');
const R = {};
const read = () => JSON.parse(fs.readFileSync(LIB + '/library.json', 'utf8'));
let L = read();
const customs = (t) => L[t].filter((a) => !a.isPreset);
// 1) у фона и персонажа удалены файлы
const bg = customs('backgrounds')[0];
fs.rmSync(LIB + '/' + bg.url);
const ch = customs('characters')[0];
const chDir = ch.poses[0].idleImageUrl.split('/').slice(0, -2).join('/');
// 2) у другого персонажа папка переименована в другой регистр (как после переноса с Windows)
const ch2 = customs('characters')[1];
const ch2Dir = ch2.poses[0].idleImageUrl.split('/').slice(0, -2).join('/');
const ch2New = ch2Dir.replace(/[^/]+$/, (n) => n.toUpperCase());
fs.renameSync(LIB + '/' + ch2Dir, LIB + '/' + ch2New);
// 3) персонаж и музыка «пропали» из library.json, файлы остались (папка персонажа 1 тоже удалена с диска — его не вернуть)
fs.rmSync(LIB + '/' + chDir, { recursive: true });
const lost = customs('characters').slice(2, 6);
const lostMusic = customs('music').slice(0, 3);
L.characters = L.characters.filter((a) => !lost.includes(a) && !lost.some((x) => x.id === a.id));
L.music = L.music.filter((a) => !lostMusic.some((x) => x.id === a.id));
fs.writeFileSync(LIB + '/library.json', JSON.stringify(L));
R.setup = { bg: bg.name, ch: ch.name, ch2: ch2.name, lost: lost.map((a) => a.name + ' (' + a.poses.length + ')'), lostMusic: lostMusic.map((a) => a.name) };

for (const f of fs.readdirSync(process.env.HOME + '/.config/Objection Offline').filter((x) => x.startsWith('Singleton'))) fs.rmSync(process.env.HOME + '/.config/Objection Offline/' + f, { force: true });
const app = await electron.launch({ executablePath: ROOT + '/node_modules/electron/dist/electron', args: ['--no-sandbox', ROOT], env: { ...process.env, OO_LIBRARY: LIB } });
const win = await app.firstWindow();
const logs = [];
win.on('pageerror', (e) => logs.push('[pageerror] ' + e.stack));
await win.waitForTimeout(3500);
R.toast = await win.evaluate(() => document.getElementById('toast').textContent);
L = read();
R.afterStart = {
  bgKept: L.backgrounds.some((a) => a.id === bg.id),
  chKept: L.characters.some((a) => a.id === ch.id),
  ch2Fixed: L.characters.find((a) => a.id === ch2.id).poses.every((p) => p.idleImageUrl.startsWith(ch2New + '/') && fs.existsSync(LIB + '/' + p.idleImageUrl)),
  backup: fs.existsSync(LIB + '/library.json.bak1'),
};
R.check = await win.evaluate(async () => { const r = await window.api.lib.checkFiles(); return { missing: r.missing.map((m) => m.type + ':' + m.name), missingPoses: r.missingPoses, recovered: r.recovered }; });
R.recover = await win.evaluate(async () => { const r = await window.api.lib.recoverFromFolders(); await window.Assets.Lib.load(); return r; });
L = read();
const back = L.characters.filter((a) => a.recovered);
R.recovered = {
  chars: back.map((a) => a.name + ' (' + a.poses.length + ') ' + a.folder),
  music: L.music.filter((a) => a.recovered).map((a) => a.name),
  filesOk: back.every((a) => a.poses.every((p) => fs.existsSync(LIB + '/' + p.idleImageUrl) && fs.existsSync(LIB + '/' + p.speakImageUrl))),
  again: await win.evaluate(async () => (await window.api.lib.recoverFromFolders()).total),
};
R.apply = await win.evaluate(async () => { const r = await window.api.lib.checkFiles({ apply: true }); return { removed: r.removed.map((m) => m.name), fixedPoses: r.fixedPoses }; });
R.backups = await win.evaluate(() => window.api.lib.backups());
R.restore = await win.evaluate(async () => { await window.api.lib.restoreBackup(1); await window.Assets.Lib.load(); return { bg: window.Assets.Lib.list('backgrounds').length, chars: window.Assets.Lib.list('characters').length }; });
R.logs = logs;
await app.close();
console.log(JSON.stringify(R, null, 1));
