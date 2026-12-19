#!/usr/bin/env bash
# Сборка для macOS 11 Big Sur и новее (в том числе macOS 26 Tahoe).
#   ARCH=arm64 bash build-mac.sh   — Mac с процессором Apple (M1 и новее)
#   ARCH=x64   bash build-mac.sh   — Mac с процессором Intel
# Electron тот же, что в версиях для Windows и Linux. Программа не подписана сертификатом Apple:
# перед первым запуском её подпись обновляется одной командой в «Терминале» (см. README).
set -euo pipefail
cd "$(dirname "$0")"
ARCH="${ARCH:-arm64}"
VER=33.4.11
ZIP="/tmp/macdl/e33-$ARCH.zip"
mkdir -p /tmp/macdl
[ -f "$ZIP" ] || curl -sSL -o "$ZIP" "https://github.com/electron/electron/releases/download/v$VER/electron-v$VER-darwin-$ARCH.zip"
DIST="dist-mac-$ARCH"
APP="$DIST/Objection Offline.app"
rm -rf "$DIST" && mkdir -p "$DIST"
unzip -q "$ZIP" -d "$DIST"
mv "$DIST/Electron.app" "$APP"
rm -f "$APP/Contents/Resources/default_app.asar"
# оставляем только русскую и английскую локали
find "$APP/Contents/Frameworks/Electron Framework.framework/Versions/A/Resources" -maxdepth 1 -name '*.lproj' ! -name 'ru.lproj' ! -name 'en.lproj' -exec rm -rf {} +
mkdir -p "$APP/Contents/Resources/app"
cp -r main.js preload.js zipimport.js storage.js app "$APP/Contents/Resources/app/"
node -e "const p=require('./package.json');delete p.devDependencies;delete p.scripts;require('fs').writeFileSync('$APP/Contents/Resources/app/package.json',JSON.stringify(p,null,2))"
APPVER=$(node -p "require('./package.json').version")
python3 - "$APP" "$APPVER" <<'PY'
import sys, plistlib
from PIL import Image
app, ver = sys.argv[1], sys.argv[2]
p = app + '/Contents/Info.plist'
d = plistlib.load(open(p, 'rb'))
d.update({'CFBundleName': 'Objection Offline', 'CFBundleDisplayName': 'Objection Offline', 'CFBundleIdentifier': 'lol.objection.offline',
          'CFBundleShortVersionString': ver, 'CFBundleVersion': ver, 'LSMinimumSystemVersion': '11.0', 'NSHumanReadableCopyright': 'Objection Offline'})
d['CFBundleDocumentTypes'] = [{'CFBundleTypeName': 'Objection project', 'CFBundleTypeExtensions': ['objection'], 'CFBundleTypeRole': 'Editor'}]
plistlib.dump(d, open(p, 'wb'))
im = Image.open('app/icon.png').convert('RGBA')
im.save(app + '/Contents/Resources/electron.icns', sizes=[(16, 16), (32, 32), (64, 64), (128, 128), (256, 256), (512, 512)])
PY
# скрипт первого запуска: снять «карантин» и заново подписать (без сертификата, «ad-hoc»)
cat > "$DIST/Подготовить к запуску.command" <<'SH'
#!/bin/bash
# Снимает пометку «скачано из интернета» и обновляет подпись программы (нужно один раз после распаковки).
cd "$(dirname "$0")"
APP="Objection Offline.app"
[ -d "/Applications/$APP" ] && APP="/Applications/$APP"
xattr -cr "$APP"
codesign --force --deep --sign - "$APP" && echo "Готово: $APP можно запускать." || echo "Не получилось — см. README.txt"
SH
chmod +x "$DIST/Подготовить к запуску.command"
cp README.txt "$DIST/README.txt"
if [ "$ARCH" = arm64 ]; then KIND="Apple (M1, M2, M3, M4 и новее)"; else KIND="Intel"; fi
cat >> "$DIST/README.txt" <<TXT

macOS ($KIND), macOS 11 Big Sur и новее, в том числе macOS 26 Tahoe
-------------------------------------------------------------------
Программа не подписана сертификатом Apple, поэтому перед ПЕРВЫМ запуском нужно один раз
обновить её подпись (без этого macOS пишет, что программа «повреждена» или «не может быть открыта»):

1. Распакуйте архив и перетащите «Objection Offline.app» в папку «Программы».
2. Откройте «Терминал» (Программы → Утилиты → Терминал) и выполните две команды:
      xattr -cr "/Applications/Objection Offline.app"
      codesign --force --deep --sign - "/Applications/Objection Offline.app"
   (Если программа лежит в другом месте — перетащите её в окно «Терминала» вместо пути в кавычках.)
   То же самое делает файл «Подготовить к запуску.command»: в «Терминале» наберите «bash », перетащите
   этот файл в окно и нажмите Enter.
3. Запустите программу обычным двойным щелчком.
   Если macOS всё равно не открывает её: «Системные настройки» → «Конфиденциальность и безопасность» →
   внизу «Objection Offline» → «Всё равно открыть».
Библиотека лежит в «Документы/Objection Offline/Library», как и на Windows.
Для Mac с процессором Apple нужен архив «MacAppleSilicon», для Mac с Intel — «MacIntel».
TXT
if [ "$ARCH" = arm64 ]; then NAME="ObjectionOfflineMacAppleSilicon_Release${APPVER}.zip"; else NAME="ObjectionOfflineMacIntel_Release${APPVER}.zip"; fi
# -y: внутри .app есть символические ссылки (фреймворки), их нужно сохранить
(cd "$DIST" && zip -qr -y -9 "$NAME" "Objection Offline.app" README.txt "Подготовить к запуску.command")
echo "Собрано: $DIST/$NAME"
ls -la "$DIST"
