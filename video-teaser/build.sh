#!/usr/bin/env bash
# ShadowPay teaser video builder.
# Stitches the Sepolia walkthrough screenshots into a 24s MP4 with crossfades
# and Ivory + Saffron title / outro cards. Designed to be re-runnable: drop new
# screenshots into `assets/screenshots/`, tweak the `scenes` array, re-run.

set -euo pipefail
shopt -s expand_aliases

# Resolve the FFmpeg binary regardless of where the user dropped it. We prefer
# the portable copy in the user dir because Windows PATHs are unreliable.
FFMPEG_BIN="${FFMPEG_BIN:-/c/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe}"
if [[ ! -x "$FFMPEG_BIN" ]]; then
  FFMPEG_BIN="$(command -v ffmpeg || true)"
fi
[[ -z "$FFMPEG_BIN" ]] && { echo "ffmpeg not found"; exit 1; }
echo "Using ffmpeg: $FFMPEG_BIN"

# Output canvas — 1080p is fine for X / OpenBuild + small file.
W=1920
H=1080

# Color tokens lifted from the live dApp's tailwind theme (Ivory + Saffron).
BG="#F5EFE0"        # main ivory
INK_PRIMARY="#1A1611"
INK_ACCENT="#B8860B"
INK_MUTED="#6B5D4A"

# Each scene = 4 seconds of the named PNG, with a 0.5s xfade between scenes.
# Paths are absolute — the script may be invoked from any cwd.
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HERO="$REPO_ROOT/assets/screenshots/01-hero.png"
DEMO_BAR="$REPO_ROOT/assets/screenshots/14-demo-bar-expanded.png"
EMPLOYER="$REPO_ROOT/assets/screenshots/11-live-employer.png"
EMPLOYEE="$REPO_ROOT/assets/screenshots/12-live-employee.png"
AUDITOR="$REPO_ROOT/assets/screenshots/13-live-auditor.png"

OUT_DIR="$(dirname "$0")"
TMP_DIR="$OUT_DIR/_tmp"
mkdir -p "$TMP_DIR"

# ffmpeg's drawtext filter on Windows chokes on the `:` in `C:/...`. Copying
# the fonts into the local temp dir lets us reference them by relative path
# (where the colon doesn't appear) without escape-quoting hell.
[[ -f "$TMP_DIR/bold.ttf" ]] || cp "/c/Windows/Fonts/seguisb.ttf" "$TMP_DIR/bold.ttf"
[[ -f "$TMP_DIR/reg.ttf"  ]] || cp "/c/Windows/Fonts/segoeui.ttf" "$TMP_DIR/reg.ttf"
FONT_BOLD="${TMP_DIR}/bold.ttf"
FONT_REG="${TMP_DIR}/reg.ttf"

# Helper: render a single text card to PNG using ffmpeg + drawtext.
render_card() {
  local out="$1" primary="$2" secondary="$3"
  local vf="drawtext=fontfile=${FONT_BOLD}:text='${primary}':fontcolor=${INK_PRIMARY}:fontsize=84:x=(w-text_w)/2:y=(h-text_h)/2-40,drawtext=fontfile=${FONT_REG}:text='${secondary}':fontcolor=${INK_MUTED}:fontsize=36:x=(w-text_w)/2:y=(h-text_h)/2+80"
  "$FFMPEG_BIN" -y -loglevel error -f lavfi -i "color=${BG}:s=${W}x${H}:d=1" -vf "$vf" -frames:v 1 "$out"
  echo "  rendered $(basename "$out")"
}

# Helper: scale a screenshot to canvas with letterboxing on ivory.
prep_scene() {
  local in="$1" out="$2"
  local vf="scale='min(${W}*0.94,iw)':'min(${H}*0.90,ih)':force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${BG}"
  "$FFMPEG_BIN" -y -loglevel error -i "$in" -vf "$vf" "$out"
  echo "  prepped $(basename "$out")"
}

echo "1) Building title cards"
render_card "$TMP_DIR/01-title.png"  "ShadowPay"        "Confidential payroll on Zama FHEVM"
render_card "$TMP_DIR/07-outro.png" "One truth, three views" "$(printf 'Employer 109.31  -  Employee 109.31  -  Auditor 109.31 USDT')"

echo "2) Prepping screenshots"
prep_scene "$HERO"     "$TMP_DIR/02-hero.png"
prep_scene "$DEMO_BAR" "$TMP_DIR/03-bar.png"
prep_scene "$EMPLOYER" "$TMP_DIR/04-employer.png"
prep_scene "$EMPLOYEE" "$TMP_DIR/05-employee.png"
prep_scene "$AUDITOR"  "$TMP_DIR/06-auditor.png"

echo "3) Stitching teaser MP4 with xfade crossfades"

# Each scene gets its own duration; transition is the last 0.5s of the prior
# scene blending into the next. So the visible duration of each scene =
# scene_duration - 0.5 (except the first/last which lose only one fade).
DUR_TITLE=2.5
DUR_HERO=3.5
DUR_BAR=3.0
DUR_EMP=4.0
DUR_EE=4.0
DUR_AUD=4.0
DUR_OUT=3.5
XF=0.5  # crossfade duration

# Cumulative offsets for xfade
O1=$(awk "BEGIN{printf \"%.2f\", $DUR_TITLE - $XF}")                                       # title -> hero
O2=$(awk "BEGIN{printf \"%.2f\", $O1 + $DUR_HERO - $XF}")                                  # hero  -> bar
O3=$(awk "BEGIN{printf \"%.2f\", $O2 + $DUR_BAR  - $XF}")                                  # bar   -> employer
O4=$(awk "BEGIN{printf \"%.2f\", $O3 + $DUR_EMP  - $XF}")                                  # employer -> employee
O5=$(awk "BEGIN{printf \"%.2f\", $O4 + $DUR_EE   - $XF}")                                  # employee -> auditor
O6=$(awk "BEGIN{printf \"%.2f\", $O5 + $DUR_AUD  - $XF}")                                  # auditor  -> outro

FILTER="[0:v]format=yuv420p,fps=30[v0];[1:v]format=yuv420p,fps=30[v1];[2:v]format=yuv420p,fps=30[v2];[3:v]format=yuv420p,fps=30[v3];[4:v]format=yuv420p,fps=30[v4];[5:v]format=yuv420p,fps=30[v5];[6:v]format=yuv420p,fps=30[v6];[v0][v1]xfade=transition=fade:duration=${XF}:offset=${O1}[x1];[x1][v2]xfade=transition=fade:duration=${XF}:offset=${O2}[x2];[x2][v3]xfade=transition=fade:duration=${XF}:offset=${O3}[x3];[x3][v4]xfade=transition=fade:duration=${XF}:offset=${O4}[x4];[x4][v5]xfade=transition=fade:duration=${XF}:offset=${O5}[x5];[x5][v6]xfade=transition=fade:duration=${XF}:offset=${O6}[vout]"

"$FFMPEG_BIN" -y -loglevel error \
  -loop 1 -t "$DUR_TITLE" -i "$TMP_DIR/01-title.png" \
  -loop 1 -t "$DUR_HERO"  -i "$TMP_DIR/02-hero.png" \
  -loop 1 -t "$DUR_BAR"   -i "$TMP_DIR/03-bar.png" \
  -loop 1 -t "$DUR_EMP"   -i "$TMP_DIR/04-employer.png" \
  -loop 1 -t "$DUR_EE"    -i "$TMP_DIR/05-employee.png" \
  -loop 1 -t "$DUR_AUD"   -i "$TMP_DIR/06-auditor.png" \
  -loop 1 -t "$DUR_OUT"   -i "$TMP_DIR/07-outro.png" \
  -filter_complex "$FILTER" \
  -map "[vout]" \
  -c:v libx264 -pix_fmt yuv420p -preset medium -crf 20 -movflags +faststart \
  "$OUT_DIR/shadowpay-teaser.mp4"

echo
echo "Done. Output:"
ls -lh "$OUT_DIR/shadowpay-teaser.mp4"
