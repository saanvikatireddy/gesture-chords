import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import * as Tone from "tone";

// ---------- Page elements ----------
const video = document.getElementById("video") as HTMLVideoElement;
const canvas = document.getElementById("overlay") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const startBtn = document.getElementById("start") as HTMLButtonElement;
const chordLabel = document.getElementById("chord") as HTMLDivElement;
const legend = document.getElementById("legend") as HTMLDivElement;

// ---------- Chord table ----------
// Key = finger pattern: thumb, index, middle, ring, pinky (1 = up, 0 = down)
const CHORDS: Record<string, { name: string; notes: string[] }> = {
  "00000": { name: "Rest", notes: [] },
  "01000": { name: "C",    notes: ["C4", "E4", "G4"] },
  "01100": { name: "Dm",   notes: ["D4", "F4", "A4"] },
  "01110": { name: "Em",   notes: ["E4", "G4", "B4"] },
  "01111": { name: "F",    notes: ["F4", "A4", "C5"] },
  "11111": { name: "G",    notes: ["G4", "B4", "D5"] },
  "11000": { name: "Am",   notes: ["A3", "C4", "E4"] },
  "10001": { name: "Bdim", notes: ["B3", "D4", "F4"] },
};

// ---------- Legend ----------
const legendRows: Record<string, HTMLDivElement> = {};

function buildLegend() {
  // sorted by pattern so the order is predictable
  const entries = Object.entries(CHORDS).sort(([a], [b]) => a.localeCompare(b));
  for (const [key, chord] of entries) {
    const row = document.createElement("div");
    row.className = "row";

    const pattern = document.createElement("div");
    pattern.className = "pattern";
    pattern.textContent = key;

    const name = document.createElement("div");
    name.className = "name";
    name.textContent = chord.name;

    row.append(pattern, name);
    legend.appendChild(row);
    legendRows[key] = row; // remembered so we can highlight it later
  }
}
buildLegend();

// ---------- Hand math ----------
type Point = { x: number; y: number; z: number };

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Returns [thumb, index, middle, ring, pinky] as true (up) / false (down)
function getFingerStates(lm: Point[]): boolean[] {
  const wrist = lm[0];
  const states: boolean[] = [];

  // thumb: tip farther from the pinky base than the thumb's second joint
  states.push(dist(lm[4], lm[17]) > dist(lm[3], lm[17]));

  // index, middle, ring, pinky: tip farther from wrist than middle knuckle
  const pairs: [number, number][] = [[8, 6], [12, 10], [16, 14], [20, 18]];
  for (const [tip, pip] of pairs) {
    states.push(dist(lm[tip], wrist) > dist(lm[pip], wrist));
  }
  return states;
}

// ---------- State ----------
let synths: Tone.PolySynth[] = [];
let landmarker: HandLandmarker;
const HOLD_MS = 150; // a gesture must be steady this long before the chord changes

// One slot per hand: [0] = "Left" label, [1] = "Right" label
const slots = [
  { current: "", candidate: "", since: 0 },
  { current: "", candidate: "", since: 0 },
];

// ---------- Chord changes ----------
function setChord(i: number, key: string) {
  const s = slots[i];
  if (key === s.current) return;
  const chord = CHORDS[key];
  if (!chord) return; // unassigned pattern: keep the current chord

  s.current = key;
  synths[i].releaseAll();
  if (chord.notes.length) synths[i].triggerAttack(chord.notes);
  updateDisplay();
}

function updateDisplay() {
  // clear all highlights, then light up each hand's current row
  Object.values(legendRows).forEach(r => r.classList.remove("active"));
  for (const s of slots) legendRows[s.current]?.classList.add("active");

  chordLabel.textContent = slots
    .map(s => CHORDS[s.current]?.name ?? "-")
    .join("  +  ");
}

// ---------- Drawing ----------
function drawHand(lm: Point[]) {
  ctx.fillStyle = "#de4abe";
  for (const p of lm) {
    ctx.beginPath();
    ctx.arc(p.x * canvas.width, p.y * canvas.height, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- Main loop ----------
let lastVideoTime = -1;

function loop() {
  if (video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const result = landmarker.detectForVideo(video, performance.now());
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // default: both hands "rest" (not detected)
    const keys = ["00000", "00000"];

    result.landmarks.forEach((hand, i) => {
      drawHand(hand);
      const label = result.handedness[i][0].categoryName; // "Left" or "Right"
      const slot = label === "Left" ? 0 : 1;
      keys[slot] = getFingerStates(hand).map(s => (s ? "1" : "0")).join("");
    });

    // debounce each hand separately
    const now = performance.now();
    slots.forEach((s, i) => {
      if (keys[i] !== s.candidate) {
        s.candidate = keys[i];
        s.since = now;
      } else if (now - s.since > HOLD_MS) {
        setChord(i, s.candidate);
      }
    });
  }
  requestAnimationFrame(loop);
}

// ---------- Startup ----------
async function start() {
  startBtn.disabled = true;
  startBtn.textContent = "Loading...";

  await Tone.start(); // browsers need a click before audio can play

  // one synth per hand so one hand changing chords doesn't cut off the other
  synths = [0, 1].map(() => {
    const s = new Tone.PolySynth(Tone.Synth).toDestination();
    s.volume.value = -15; // quieter, since two synths add together
    return s;
  });

  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 640, height: 480 },
  });
  video.srcObject = stream;
  await video.play();

  const fileset = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
  );
  landmarker = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    },
    runningMode: "VIDEO",
    numHands: 2,
  });

  startBtn.style.display = "none";
  loop();
}

startBtn.addEventListener("click", start);