#!/usr/bin/env node
// 스토어 소개 영상에 쓸 앱 화면을 adb로 폰에서 녹화한다.
//
//   node scripts/recordStoreVideo.mjs            전부 녹화
//   node scripts/recordStoreVideo.mjs saju map   고른 장면만
//   node scripts/recordStoreVideo.mjs --check    녹화 없이 폰·앱만 확인
//
// 화면 이동은 손으로 누르지 않고 앱 주소(lottomap://…)로 연다. 메뉴 위치가 바뀌어도 안 깨지고,
// 매번 같은 화면에서 시작한다. 결과는 assets/footage/store/<장면>.mp4에 쌓인다.
//
// 앱의 데이터는 건드리지 않는다. 하는 일은 화면 열기와 위아래로 밀기뿐이다.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE = "com.gzc.lottomap";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "assets", "footage", "store");
const LOAD_MS = 4000; // 화면을 열고 데이터가 뜰 때까지

// swipes: [녹화 시작 뒤 몇 초, 화면 높이의 몇 %를 밀지]. 음수면 위로 되돌린다.
const SCENES = {
  home: { url: "lottomap:///", seconds: 7, swipes: [[3, 25]] },
  map: { url: "lottomap:///map", seconds: 7, swipes: [] },
  ranking: { url: "lottomap:///ranking", seconds: 8, swipes: [[2.5, 30], [5, 30]] },
  saju: { url: "lottomap:///more/saju", seconds: 12, swipes: [[2.5, 35], [5.5, 35], [8.5, 35]] },
  report: { url: "lottomap:///more/report", seconds: 14, swipes: [[2.5, 40], [5, 40], [7.5, 40], [10, 40]] },
  generator: { url: "lottomap:///more/generator", seconds: 10, swipes: [[2, 40], [4.5, 40], [7, 40]] },
  replay: { url: "lottomap:///replay", seconds: 8, swipes: [[4, 30]] },
};

function findAdb() {
  if (process.env.ADB) return process.env.ADB;
  const sdk = process.env.ANDROID_HOME ?? path.join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk");
  const bundled = path.join(sdk, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb");
  return fs.existsSync(bundled) ? bundled : "adb";
}
const ADB = findAdb();
const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check() {
  let list;
  try {
    list = adb("devices");
  } catch {
    throw new Error(`adb를 실행하지 못했다 (${ADB}). ADB 환경변수로 경로를 지정할 수 있다.`);
  }
  const devices = list.split(/\r?\n/).slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c.length >= 2);
  if (devices.some((d) => d[1] === "unauthorized")) throw new Error("폰 화면에서 'USB 디버깅 허용'을 눌러야 한다.");
  const ready = devices.filter((d) => d[1] === "device");
  if (ready.length !== 1) throw new Error(`폰이 정확히 한 대 연결돼 있어야 한다 (지금 ${ready.length}대).`);
  if (!adb("shell", "pm", "list", "packages", PACKAGE).includes(PACKAGE)) throw new Error(`${PACKAGE}가 폰에 없다.`);

  // "Physical size: 1080x2340" 뒤에 "Override size: …"가 붙으면 그게 실제로 쓰는 크기다.
  const size = [...adb("shell", "wm", "size").matchAll(/(\d+)x(\d+)/g)].pop();
  if (!size) throw new Error("화면 크기를 못 읽었다.");
  const [width, height] = [Number(size[1]), Number(size[2])];
  console.log(`폰 ${ready[0][0]} · 화면 ${width}x${height}`);
  return { width, height };
}

const open = (url) => adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-d", url, PACKAGE);

async function record(name, scene, { width, height }) {
  const remote = `/sdcard/store-${name}.mp4`;
  open(scene.url);
  await sleep(LOAD_MS);

  const recorder = spawn(
    ADB,
    ["shell", "screenrecord", "--bit-rate", "16000000", "--time-limit", String(scene.seconds), remote],
    { stdio: "inherit" },
  );
  const finished = new Promise((resolve, reject) => {
    recorder.on("error", reject);
    recorder.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${name}: 녹화 실패 (코드 ${code})`))));
  });

  const started = Date.now();
  const swiping = (async () => {
    for (const [at, percent] of scene.swipes) {
      await sleep(Math.max(0, at * 1000 - (Date.now() - started)));
      const x = Math.round(width / 2);
      const from = Math.round(height * (percent > 0 ? 0.75 : 0.35));
      const to = Math.round(from - (height * percent) / 100);
      adb("shell", "input", "swipe", String(x), String(from), String(x), String(to), "900");
    }
  })();
  await Promise.all([finished, swiping]);

  const local = path.join(OUT, `${name}.mp4`);
  adb("pull", remote, local);
  adb("shell", "rm", remote);
  const { size } = fs.statSync(local);
  if (size < 50_000) throw new Error(`${name}: 파일이 너무 작다 (${size}바이트) - 화면이 꺼져 있었는지 확인.`);
  console.log(`${name.padEnd(10)} ${scene.seconds}초  ${(size / 1e6).toFixed(1)}MB`);
}

const args = process.argv.slice(2);
const wanted = args.filter((a) => !a.startsWith("--"));
const unknown = wanted.filter((n) => !SCENES[n]);

try {
  if (unknown.length > 0) {
    throw new Error(`모르는 장면: ${unknown.join(", ")} (가능: ${Object.keys(SCENES).join(", ")})`);
  }
  const screen = check();
  if (!args.includes("--check")) {
    fs.mkdirSync(OUT, { recursive: true });
    // 꺼져 있던 앱은 첫 화면이 늦다. 한 번 띄워 두고 시작한다.
    open("lottomap:///");
    await sleep(LOAD_MS * 2);
    for (const name of wanted.length > 0 ? wanted : Object.keys(SCENES)) await record(name, SCENES[name], screen);
    console.log(`끝: ${OUT}`);
  }
} catch (err) {
  console.error(`\n실패: ${err.message}`);
  process.exit(1);
}
