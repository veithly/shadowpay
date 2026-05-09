# ShadowPay — Recording Setup

> Companion to [`recording-script.md`](recording-script.md). Read this once
> *before* you hit “record” to make sure your final cut looks crisp on Twitter,
> the OpenBuild submission portal, and an embed in `README.md`.

---

## 1. Browser preparation

The dApp is calibrated for the Ivory + Saffron palette in **light mode**, at a
viewport width of **≥ 1024 px**. Match these or the screenshots in the README
will look subtly different from your live recording.

- **Browser**: Chrome / Brave / Edge (any Chromium 121+). Safari technically
  works but its scrollbar tinting clashes with the saffron accents.
- **Window size**: 1280 × 800. This crops nicely to 1080 × 720 after a small
  trim and stays under Twitter’s 25 MB limit.
- **Zoom**: `100 %` (Cmd/Ctrl + 0).
- **Theme**: light. The site does not yet ship a dark mode (deliberate — the
  Ivory + Saffron palette is light-first).
- **Open tabs**: just the one. Browser profiles, sync banners, password manager
  pop-ups all show up in screen recordings.
- **Cursor**: enable a high-contrast cursor in your OS accessibility settings —
  the default macOS / Windows cursor is invisible against the ivory background
  in compressed video.

### Hide everything you don’t want in frame

```text
Bookmarks bar      → Cmd/Ctrl + Shift + B (off)
Dev tools panel    → Cmd/Ctrl + Shift + I (toggle off)
Browser extensions → Hide via toolbar / use a clean profile
Notifications      → Mac: enable Do Not Disturb · Windows: Focus assist
```

### Optional: Window Frame

For a polished result, run the browser inside a *thin* frame (no extension
chrome). Two easy options:

- macOS: open a fresh **Safari** window in “Distraction-Free” mode, then
  navigate the dApp inside Chrome but record only the Chrome viewport rect.
- Use [Hyperdesk](https://github.com/jasonsalter/hyperdesk) or any “tab-only”
  browser like Min if you want a true bezel-less recording.

---

## 2. OBS Studio (recommended for X / YouTube uploads)

Free, open-source, MP4 output, deterministic — all good. Settings tuned for
the ShadowPay flow:

### Output

| Field | Value |
|------|-------|
| Output mode | Advanced |
| Recording format | `mp4` |
| Encoder | `x264` (CPU) or `h264_nvenc` if you have an NVIDIA GPU |
| Rate control | `CRF` |
| CRF | `20` (visually lossless for screenshots) |
| Keyframe interval | `2` |
| Preset | `medium` |

### Video

| Field | Value |
|------|-------|
| Base (canvas) resolution | `1920 × 1080` |
| Output (scaled) resolution | `1920 × 1080` |
| FPS | `30` (don’t go to 60 — file size doubles for zero perceived gain) |

### Sources

1. **Display Capture** of your primary monitor.
2. **Window Capture** of the Chrome window — drag-resize so it fills exactly
   `1280 × 800` of the canvas at the centre.
3. **Audio Input Capture** — your USB / built-in mic.
4. **Audio Output Capture** — system audio (only if you want UI clicks; the
   dApp doesn’t play sound by default).

### Filters

Add a **Compressor** filter to your mic source (`Threshold -18 dB · Ratio 4:1
· Attack 6 ms · Release 60 ms`) to keep your voice level steady when you get
excited about FHE.

---

## 3. QuickTime / Screen Recorder (mac only, fast & lazy)

If you don’t want to install anything:

1. Open **QuickTime Player** → File → New Screen Recording.
2. Set the cropping rectangle to your browser viewport.
3. Pick a microphone in the dropdown.
4. Hit record. Run through the script. Hit stop.
5. Open in QuickTime → Trim → Export As → 1080p.

QuickTime exports at native screen resolution; if you’re on a Retina display
the file will be huge. Pipe the result through `ffmpeg` to crunch it:

```bash
ffmpeg -i raw.mov -vf "scale=1920:-2,format=yuv420p" -c:v libx264 -crf 20 \
       -c:a aac -b:a 128k -movflags +faststart shadowpay-demo.mp4
```

---

## 4. Pre-flight checklist

Run through this list once **immediately before** hitting record:

- [ ] `npm run dev` is up and the page loads in &lt; 1 s (no `[Fast Refresh]`
      red banner in the dev console).
- [ ] `web/.env.local` exists and the floating **Demo · &lt;Role&gt;** pill is
      visible.
- [ ] Bottom-right pill says **Demo · Employer** and the header shows
      `0x28B4…5116`. (Whatever role you start with is fine; just make sure
      something is connected so you don’t open with `Connect Wallet`.)
- [ ] Page transitions feel snappy: switch Employer → Employee → Auditor
      once, confirm each is &lt; 2 s and instantly shows data.
- [ ] You have at least **one** ready-to-unlock period in the auditor table
      and at least **some** accrued amount on at least one stream
      (otherwise *Claim now* will say `0.00 USDT` and the screen recording
      will look broken). If everything is empty, run a fresh cycle:
      1. As Employer: top-up + new stream
      2. Wait at least one period (5 minutes by default)
      3. As Employee: claim
      4. Now record from the top.

---

## 5. Recording cadence — practice once, then go

The script is calibrated for **2:30**. The biggest mistake is talking too
slowly during scene 1 (the pitch). Time yourself — if scene 1 lands at 25 s
instead of 15 s, your viewer will tap away before they see Zama’s
encryption do anything interesting.

> Rough cadence target: **140 words per minute** (Anthropic-corporate-comms
> standard). The voiceover blocks in `recording-script.md` were sized for
> exactly this rate.

---

## 6. Post-production

### Trim only — *no* speed-ramping

Don’t speed-ramp the FHE decryption beats. The whole pitch of ShadowPay is
that decryption is **fast enough not to need editing**. If your viewer sees
you cut to 2× during *Reveal*, they’ll assume it’s slow and you’re hiding
it. Show the actual second of relayer round-trip — it’s a feature.

### Subtitle track

Generate a subtitle track via Whisper:

```bash
# in the recording's directory
whisper shadowpay-demo.mp4 --model small --output_format srt --output_dir .
```

Then re-burn the subtitles into the MP4 (or use them as a side-car file for
YouTube auto-CC):

```bash
ffmpeg -i shadowpay-demo.mp4 -vf "subtitles=shadowpay-demo.srt:force_style='Fontname=Inter,FontSize=22,PrimaryColour=&Hffffff&,OutlineColour=&H00000000&,BorderStyle=3'" \
       -c:a copy shadowpay-demo-subbed.mp4
```

### Recommended exports

| Channel | Resolution | Format | Notes |
|--------|-----------|--------|-------|
| OpenBuild submission | 1920 × 1080 | MP4 (H.264 + AAC) | ≤ 50 MB if possible |
| Twitter / X | 1920 × 1080 | MP4 (H.264 + AAC) | ≤ 25 MB, 30 fps, ≤ 2:20 |
| README embed | 1280 × 720 | MP4 (H.264) | Use a `<video controls>` tag with `preload="metadata"` |
| GIF teaser | 1280 × 720 | GIF (palette pass) | First 10 s only, ~4 MB |

GIF teaser one-liner:

```bash
ffmpeg -y -i shadowpay-demo.mp4 -t 10 -vf "fps=24,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" \
       assets/demo-teaser.gif
```

---

## 7. Distribution

1. Drop the final MP4 into `assets/shadowpay-demo.mp4` (gitignore it if it’s
   over 50 MB) and the GIF into `assets/demo-teaser.gif`.
2. Update the README hero block to embed the GIF instead of the static
   `01-hero.png` for a few weeks.
3. Drop the MP4 into:
   - The OpenBuild submission form (link `assets/shadowpay-demo.mp4`).
   - A pinned X thread.
   - A YouTube unlisted upload — use the URL in the OpenBuild form too if
     it’s &gt; 50 MB.

---

*Companion docs:* [`recording-script.md`](recording-script.md) ·
[`../README.md#recording-walkthrough`](../README.md#recording-walkthrough)
