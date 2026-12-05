#!/bin/bash
set -euo pipefail
native_dir="$(cd "$(dirname "$0")" && pwd)"
profile=release
if [[ "${1:-}" == "--debug" ]]; then
  profile=debug
  cargo build --manifest-path "$native_dir/Cargo.toml"
else
  cargo build --manifest-path "$native_dir/Cargo.toml" --release
fi
bundle="$native_dir/bundle/Lazy Starcraft.app"
mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources/assets"
cp "$native_dir/target/$profile/lazy-starcraft" "$bundle/Contents/MacOS/lazy-starcraft.new"
strip -x "$bundle/Contents/MacOS/lazy-starcraft.new"
chmod 755 "$bundle/Contents/MacOS/lazy-starcraft.new"
mv -f "$bundle/Contents/MacOS/lazy-starcraft.new" "$bundle/Contents/MacOS/lazy-starcraft"
for asset in terrain-verdant-v6 terrain-ember-v6 structures-v3 infantry-actions-v5 infantry-fire-v5 creature-actions-v5 infantry-death-source-v5 worker-directions-v5 weapon-fx-v5 hero-assault-v6 hero-bastion-v6 hero-scout-v6 hud-v2 hero-assault-combat-v7 hero-bastion-combat-v7 hero-scout-combat-v7 creature-combat-v7 infantry-combat-v7; do
  cp "$native_dir/../prototype/dist/assets/$asset.png" "$bundle/Contents/Resources/assets/"
done
cat > "$bundle/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Lazy Starcraft</string>
<key>CFBundleDisplayName</key><string>Lazy Starcraft</string>
<key>CFBundleIdentifier</key><string>com.xiyuzhai.lazy-starcraft</string>
<key>CFBundleExecutable</key><string>lazy-starcraft</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.2.0</string>
<key>CFBundleVersion</key><string>2</string>
<key>NSHighResolutionCapable</key><true/>
<key>LSMinimumSystemVersion</key><string>12.0</string>
</dict></plist>
PLIST
codesign --force --sign - "$bundle"
printf '%s\n' "$bundle"
