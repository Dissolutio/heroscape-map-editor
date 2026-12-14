#!/usr/bin/env bash
# Checks a built AppImage the way the AppImage catalog does: file modes,
# desktop file, and a start as another user without network.
#
#   sudo scripts/check-appimage.sh path/to/App.AppImage [screenshot.png]
#
# Needs root: the files are unpacked as root and the app is started as a
# throwaway user. An AppImage started normally shows its files as owned by
# whoever starts it, which hides an owner-only mode. Root-mounting sandboxes
# such as firejail (which the catalog uses) don't.
#
# Packages: squashfs-tools desktop-file-utils xvfb xauth x11-utils imagemagick
set -euo pipefail

appimage=$(realpath "$1")
screenshot=${2:-}
run_seconds=20
test_user=appimage-check

if [ "$(id -u)" != 0 ]; then
  echo "Run this as root (see the comment at the top)." >&2
  exit 2
fi

work=$(mktemp -d)
chmod 755 "$work"
trap 'rm -rf "$work"' EXIT
appdir=$work/AppDir

# The squashfs starts right after the ELF runtime. Take the first magic number
# that really is a superblock, so the AppImage itself needn't run for this.
offset=
while IFS=: read -r candidate _; do
  if unsquashfs -s -o "$candidate" "$appimage" >/dev/null 2>&1; then
    offset=$candidate
    break
  fi
done < <(LC_ALL=C grep -abo hsqs "$appimage")
if [ -z "$offset" ]; then
  echo "FAIL: no squashfs found in $appimage" >&2
  exit 1
fi

failed=0

echo "== File modes"
unsquashfs -lln -o "$offset" "$appimage" >"$work/modes.txt"
# Column 1 is the mode, e.g. -rwxrwx---. Symlinks have no mode of their own.
bad_modes=$(awk '
  /^[-d][-rwxsStT]+ / {
    everyone_reads = $1 ~ /^.r..r..r../
    runnable = $1 ~ /^(d|...[xs]|......[xs]|.........[xt])/
    everyone_runs = $1 ~ /^...[xs]..[xs]..[xt]/
    seen++
    if (!everyone_reads || (runnable && !everyone_runs)) print
  }
  END { if (!seen) print "no files listed" }
' "$work/modes.txt")
if [ -n "$bad_modes" ]; then
  echo "FAIL: not readable (or not executable) by everyone:"
  echo "$bad_modes"
  failed=1
else
  echo "ok"
fi

unsquashfs -no-progress -o "$offset" -d "$appdir" "$appimage" >/dev/null

echo "== Desktop file"
shopt -s nullglob
desktop_files=("$appdir"/*.desktop)
if [ ${#desktop_files[@]} != 1 ]; then
  echo "FAIL: expected 1 desktop file at the top, got ${#desktop_files[@]}"
  failed=1
elif desktop-file-validate "${desktop_files[0]}"; then
  echo "ok"
else
  echo "FAIL: desktop-file-validate"
  failed=1
fi

echo "== Start as another user, without network, for ${run_seconds}s"
id "$test_user" >/dev/null 2>&1 || useradd --create-home "$test_user"
out=$work/out
install -d -o "$test_user" "$out"

cat >"$work/start.sh" <<'START'
#!/usr/bin/env bash
# Runs as the test user, inside xvfb-run. $1 AppDir, $2 output dir, $3 seconds
cd "$HOME"
"$1/AppRun" &
app=$!
for _ in $(seq "$3"); do
  sleep 1
  if ! kill -0 "$app" 2>/dev/null; then
    wait "$app"
    echo "FAIL: the app exited early with status $?"
    exit 1
  fi
done
import -window root "$2/screenshot.png" || echo "(no screenshot)"
status=0
if ! xwininfo -root -tree | grep '"Hexoscape"'; then
  echo "FAIL: the app is running but has no window"
  status=1
fi
kill "$app"
exit "$status"
START
chmod 755 "$work/start.sh"

# unshare -n: a network namespace with no interfaces up. Xvfb is reached
# through its socket in /tmp, so it doesn't need one.
if unshare -n runuser -u "$test_user" -- \
  env -i HOME="/home/$test_user" USER="$test_user" PATH="$PATH" LANG=C.UTF-8 \
  xvfb-run -a -s '-screen 0 1280x960x24' \
  "$work/start.sh" "$appdir" "$out" "$run_seconds"; then
  echo "ok"
else
  echo "FAIL: did not start"
  failed=1
fi

if [ -n "$screenshot" ] && [ -f "$out/screenshot.png" ]; then
  cp "$out/screenshot.png" "$screenshot"
fi

exit "$failed"
