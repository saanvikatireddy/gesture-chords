# Gesture Chords

A browser instrument that tracks your hands with a webcam and plays chords based on which fingers you hold up. Both hands work at the same time, and each can play a different chord.

Built with TypeScript, [Vite](https://vite.dev), [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker), and [Tone.js](https://tonejs.github.io).

## How it works

1. MediaPipe finds 21 landmarks on each hand in the webcam video.
2. The code checks which of the five fingers are extended and builds a pattern like `01100` (thumb, index, middle, ring, pinky; 1 = up).
3. That pattern is looked up in a chord table, and Tone.js plays the matching chord.
4. A short hold time (150 ms) stops the chord from flickering when tracking is jittery.

## Run it locally

You need [Node.js](https://nodejs.org) (LTS) and a webcam.

```
git clone https://github.com/saanvikatireddy/gesture-chords.git
cd gesture-chords
npm install
npm run dev
```

Open the address it prints (usually `http://localhost:5173`), click **Start**, and allow camera access. An internet connection is needed because the hand-tracking model loads from Google's servers.

## Chord map

Pattern order: thumb, index, middle, ring, pinky.

| Pattern | Chord |
|---------|-------|
| 01000   | C     |
| 01100   | Dm    |
| 01110   | Em    |
| 01111   | F     |
| 11111   | G     |
| 11000   | Am    |
| 10001   | Bdim  |
| 00000   | Rest  |

To change or add chords, edit the `CHORDS` table in `src/main.ts`.

## Ideas for next steps

- Hand height controls volume or a filter
- Right hand plays melody notes while the left plays chords
- Different instrument sounds for each hand
