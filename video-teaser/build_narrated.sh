#!/usr/bin/env bash
# Build the narrated walkthrough video:
#   - reuses the same screenshots + title/outro cards as build.sh
#   - extends each scene to 4.5–5.5s so the SAPI voice line fits
#   - mixes the per-scene MP3s into a single audio track with proper offsets
#   - burns the SRT subtitles directly into the video frames
#   - outputs assets/shadowpay-teaser-narrated.mp4 (≈32 s)
#
# Re-run it after changing CAPTIONS in narrate.py:
#   SHADOWPAY_TTS=sapi python video-teaser/narrate.py
#   bash video-teaser/build_narrated.sh

set -euo pipefail

FFMPEG_BIN="${FFMPEG_BIN:-/c/Users/Ricky/ffmpeg-portable/ffmpeg-master-latest-win64-gpl/bin/ffmpeg.exe}"
if [[ ! -x "$FFMPEG_BIN" ]]; then
  FFMPEG_BIN="$(command -v ffmpeg || true)"
fi
[[ -z "$FFMPEG_BIN" ]] && { echo "ffmpeg not found"; exit 1; }
echo "Using ffmpeg: $FFMPEG_BIN"

W=1920
H=1080
BG="#F5EFE0"
INK_PRIMARY="#1A1611"
INK_MUTED="#6B5D4A"

# Scene durations MUST mirror narrate.py.
DUR_TITLE=4.5
DUR_HERO=5.0
DUR_BAR=5.0
DUR_EMP=5.0
DUR_EE=5.0
DUR_AUD=5.0
DUR_OUT=5.5
XF=0.5

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HERO="$REPO_ROOT/assets/screenshots/01-hero.png"
DEMO_BAR="$REPO_ROOT/assets/screenshots/14-demo-bar-expanded.png"
EMPLOYER="$REPO_ROOT/assets/screenshots/11-live-employer.png"
EMPLOYEE="$REPO_ROOT/assets/screenshots/12-live-employee.png"
AUDITOR="$REPO_ROOT/assets/screenshots/13-live-auditor.png"

OUT_DIR="$(dirname "$0")"
TMP_DIR="$OUT_DIR/_tmp_narrated"
AUD_DIR="$OUT_DIR/_audio"
mkdir -p "$TMP_DIR"

# Sanity-check that narrate.py has been run.
for n in 1 2 3 4 5 6 7; do
  if [[ ! -f "$AUD_DIR/scene-$n.mp3" ]]; then
    echo "Missing $AUD_DIR/scene-$n.mp3 — run narrate.py first." >&2
    exit 1
  fi
done
[[ -f "$AUD_DIR/narration.srt" ]] || { echo "Missing narration.srt"; exit 1; }

# Local fonts (Windows path with `:` upsets ffmpeg's filter parser).
[[ -f "$TMP_DIR/bold.ttf" ]] || cp "/c/Windows/Fonts/seguisb.ttf" "$TMP_DIR/bold.ttf"
[[ -f "$TMP_DIR/reg.ttf"  ]] || cp "/c/Windows/Fonts/segoeui.ttf"  "$TMP_DIR/reg.ttf"
FONT_BOLD="${TMP_DIR}/bold.ttf"
FONT_REG="${TMP_DIR}/reg.ttf"

# ---- 1. Title + outro cards (same as build.sh, slightly different copy) ----
render_card() {
  local out="$1" primary="$2" secondary="$3"
  local vf="drawtext=fontfile=${FONT_BOLD}:text='${primary}':fontcolor=${INK_PRIMARY}:fontsize=84:x=(w-text_w)/2:y=(h-text_h)/2-40,drawtext=fontfile=${FONT_REG}:text='${secondary}':fontcolor=${INK_MUTED}:fontsize=36:x=(w-text_w)/2:y=(h-text_h)/2+80"
  "$FFMPEG_BIN" -y -loglevel error -f lavfi -i "color=${BG}:s=${W}x${H}:d=1" -vf "$vf" -frames:v 1 "$out"
  echo "  rendered $(basename "$out")"
}
prep_scene() {
  local in="$1" out="$2"
  local vf="scale='min(${W}*0.94,iw)':'min(${H}*0.90,ih)':force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${BG}"
  "$FFMPEG_BIN" -y -loglevel error -i "$in" -vf "$vf" "$out"
  echo "  prepped $(basename "$out")"
}

echo "1) Title + outro cards"
render_card "$TMP_DIR/01-title.png"  "ShadowPay"        "Confidential payroll on Zama FHEVM"
render_card "$TMP_DIR/07-outro.png"  "One truth, three views" "Employer 109.31  -  Employee 109.31  -  Auditor 109.31 USDT"

echo "2) Prepping screenshots"
prep_scene "$HERO"     "$TMP_DIR/02-hero.png"
prep_scene "$DEMO_BAR" "$TMP_DIR/03-bar.png"
prep_scene "$EMPLOYER" "$TMP_DIR/04-employer.png"
prep_scene "$EMPLOYEE" "$TMP_DIR/05-employee.png"
prep_scene "$AUDITOR"  "$TMP_DIR/06-auditor.png"

echo "3) Mixing per-scene narration into one audio track"
# Audio offsets: each scene's narration starts at its scene's visible start
# (which is the running "cursor" timeline). Within the scene window the
# audio is naturally <= duration so we just adelay it and amix everything.
to_ms() { awk -v t="$1" 'BEGIN{printf "%.0f", t*1000}'; }
S1=$(to_ms "0.0")                                                   # title
S2=$(to_ms "$(awk "BEGIN{print $DUR_TITLE - $XF}")")                # hero
S3=$(to_ms "$(awk "BEGIN{print $DUR_TITLE + $DUR_HERO - 2*$XF}")")  # bar
S4=$(to_ms "$(awk "BEGIN{print $DUR_TITLE + $DUR_HERO + $DUR_BAR - 3*$XF}")")
S5=$(to_ms "$(awk "BEGIN{print $DUR_TITLE + $DUR_HERO + $DUR_BAR + $DUR_EMP - 4*$XF}")")
S6=$(to_ms "$(awk "BEGIN{print $DUR_TITLE + $DUR_HERO + $DUR_BAR + $DUR_EMP + $DUR_EE - 5*$XF}")")
S7=$(to_ms "$(awk "BEGIN{print $DUR_TITLE + $DUR_HERO + $DUR_BAR + $DUR_EMP + $DUR_EE + $DUR_AUD - 6*$XF}")")
echo "   audio start offsets (ms): $S1 $S2 $S3 $S4 $S5 $S6 $S7"

"$FFMPEG_BIN" -y -loglevel error \
  -i "$AUD_DIR/scene-1.mp3" \
  -i "$AUD_DIR/scene-2.mp3" \
  -i "$AUD_DIR/scene-3.mp3" \
  -i "$AUD_DIR/scene-4.mp3" \
  -i "$AUD_DIR/scene-5.mp3" \
  -i "$AUD_DIR/scene-6.mp3" \
  -i "$AUD_DIR/scene-7.mp3" \
  -filter_complex "[0:a]adelay=${S1}|${S1}[a0];[1:a]adelay=${S2}|${S2}[a1];[2:a]adelay=${S3}|${S3}[a2];[3:a]adelay=${S4}|${S4}[a3];[4:a]adelay=${S5}|${S5}[a4];[5:a]adelay=${S6}|${S6}[a5];[6:a]adelay=${S7}|${S7}[a6];[a0][a1][a2][a3][a4][a5][a6]amix=inputs=7:duration=longest:dropout_transition=0,volume=2.0[aout]" \
  -map "[aout]" -c:a libmp3lame -b:a 128k \
  "$TMP_DIR/narration-mix.mp3"
echo "   narration-mix.mp3 written"

echo "4) Stitching narrated MP4 with subtitles burned in"

# Cumulative xfade offsets, identical pattern to build.sh.
O1=$(awk "BEGIN{printf \"%.2f\", $DUR_TITLE - $XF}")
O2=$(awk "BEGIN{printf \"%.2f\", $O1 + $DUR_HERO - $XF}")
O3=$(awk "BEGIN{printf \"%.2f\", $O2 + $DUR_BAR  - $XF}")
O4=$(awk "BEGIN{printf \"%.2f\", $O3 + $DUR_EMP  - $XF}")
O5=$(awk "BEGIN{printf \"%.2f\", $O4 + $DUR_EE   - $XF}")
O6=$(awk "BEGIN{printf \"%.2f\", $O5 + $DUR_AUD  - $XF}")

# Subtitles: the `subtitles` filter wants a relative path with no `:` → copy.
cp "$AUD_DIR/narration.srt" "$TMP_DIR/narration.srt"

# Subtitle styling. ASS colours are &HAABBGGRR (alpha first, then BGR — note
# that's the inverse of normal CSS / hex). Conversions:
#   #1A1611 (ink)    -> &H00111622 (RR=1A GG=16 BB=11 reversed)
#   #F5EFE0 (ivory)  -> &H00E0EFF5
#   #6B5D4A (muted)  -> &H004A5D6B
# We use BorderStyle=1 (outline only, no box) with a thick semi-warm
# outline so the caption reads cleanly over both the ivory cards and the
# screenshot scenes without a coloured pill behind it.
SUBS_STYLE="FontName=Segoe UI Semibold,FontSize=14,PrimaryColour=&H00111622&,OutlineColour=&H00E0EFF5&,BackColour=&H00E0EFF5&,BorderStyle=3,Outline=6,Shadow=0,MarginV=24,Alignment=2"

VF_FILTER="[0:v]format=yuv420p,fps=30[v0];[1:v]format=yuv420p,fps=30[v1];[2:v]format=yuv420p,fps=30[v2];[3:v]format=yuv420p,fps=30[v3];[4:v]format=yuv420p,fps=30[v4];[5:v]format=yuv420p,fps=30[v5];[6:v]format=yuv420p,fps=30[v6];[v0][v1]xfade=transition=fade:duration=${XF}:offset=${O1}[x1];[x1][v2]xfade=transition=fade:duration=${XF}:offset=${O2}[x2];[x2][v3]xfade=transition=fade:duration=${XF}:offset=${O3}[x3];[x3][v4]xfade=transition=fade:duration=${XF}:offset=${O4}[x4];[x4][v5]xfade=transition=fade:duration=${XF}:offset=${O5}[x5];[x5][v6]xfade=transition=fade:duration=${XF}:offset=${O6}[base];[base]subtitles=${TMP_DIR}/narration.srt:fontsdir=${TMP_DIR}:force_style='${SUBS_STYLE}'[vout]"

"$FFMPEG_BIN" -y -loglevel error \
  -loop 1 -t "$DUR_TITLE" -i "$TMP_DIR/01-title.png" \
  -loop 1 -t "$DUR_HERO"  -i "$TMP_DIR/02-hero.png" \
  -loop 1 -t "$DUR_BAR"   -i "$TMP_DIR/03-bar.png" \
  -loop 1 -t "$DUR_EMP"   -i "$TMP_DIR/04-employer.png" \
  -loop 1 -t "$DUR_EE"    -i "$TMP_DIR/05-employee.png" \
  -loop 1 -t "$DUR_AUD"   -i "$TMP_DIR/06-auditor.png" \
  -loop 1 -t "$DUR_OUT"   -i "$TMP_DIR/07-outro.png" \
  -i "$TMP_DIR/narration-mix.mp3" \
  -filter_complex "$VF_FILTER" \
  -map "[vout]" -map 7:a \
  -c:v libx264 -pix_fmt yuv420p -preset medium -crf 20 -movflags +faststart \
  -c:a aac -b:a 128k \
  -shortest \
  "$REPO_ROOT/assets/shadowpay-teaser-narrated.mp4"

echo
echo "Done. Output:"
ls -lh "$REPO_ROOT/assets/shadowpay-teaser-narrated.mp4"
