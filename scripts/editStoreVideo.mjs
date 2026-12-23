#!/usr/bin/env node
// 녹화본(assets/footage/store/*.mp4)을 스토어 소개 영상 한 편으로 편집한다.
//
//   node scripts/editStoreVideo.mjs      → assets/footage/bokgwon_preview_v2.mp4
//
// 틀(빨간 배경 + 왼쪽 문구 + 오른쪽 폰)은 이전 영상과 같다. 폰이 화면 아래로 잘리는 구도라
// 녹화본의 위 1,771px만 쓰이고, 2,045px부터 있는 광고 배너는 화면에 들어올 수 없다.
//
// QR·지도·끝 화면은 새로 못 찍는 장면이라 이전 영상(bokgwon_preview.mp4)에서 잘라 쓴다.
// 필요한 것: ffmpeg, Edge(문구를 그림으로 뽑는 데 쓴다).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOOTAGE = path.join(ROOT, "assets", "footage");
const OLD = path.join(FOOTAGE, "bokgwon_preview.mp4");
const OUT = path.join(FOOTAGE, "bokgwon_preview_v2.mp4");
const EDGE = process.env.EDGE ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FADE = 0.35;

// 폰 화면 자리(1920x1080 기준)와, 녹화본에서 상태표시줄을 뺀 시작 높이.
const SCREEN = { x: 1190, y: 96, w: 600, h: 984 };
const SRC_TOP = 108;
const SRC_H = Math.round((SCREEN.h * 1080) / SCREEN.w); // 1771
const AD_TOP = 2045;
if (SRC_TOP + SRC_H > AD_TOP) throw new Error("광고 배너가 화면에 들어온다");

// start~end는 원본의 초, speed는 배속. old가 있으면 이전 영상에서 그대로 자른다.
const SCENES = [
  { old: true, start: 0.3, end: 4.3 },
  { clip: "home", start: 1.2, end: 5.4, speed: 1, lines: ["최신 회차 결과", "켜자마자 첫 화면에"], sub: "저장한 번호는 보관함에 쌓여요" },
  { clip: "saju", start: 1.0, end: 8.0, speed: 1.1, lines: ["내 생일로 뽑는", "오늘의 사주 번호"], sub: "번호마다 풀이까지 보여드려요" },
  { clip: "report", start: 1.4, end: 12.2, speed: 1.6, lines: ["내가 고른 번호", "숫자로 본 리포트"], sub: "지난 1,255회 기록과 나란히 비교" },
  { old: true, start: 9.95, end: 13.5 },
  { clip: "ranking", start: 1.4, end: 6.4, speed: 1.2, lines: ["1등 많이 나온", "로또 명당 순위"], sub: "전국 · 시도별 TOP100" },
  { clip: "generator", start: 4.2, end: 9.8, speed: 1.15, lines: ["수학자의 방식으로", "로또 번호 생성"], sub: "아르키메데스 · 피보나치 · 파스칼 · 가우스 · 오일러" },
  { clip: "replay", start: 0.8, end: 8.4, speed: 1.4, lines: ["이 번호, 그동안", "몇 번 당첨됐을까?"], sub: "지난 회차 전체에 대입해 보기" },
  { old: true, start: 31.0, end: 33.4 },
];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "store-video-"));
const ff = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
const ENCODE = ["-an", "-r", "30", "-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p"];

/** 폰 화면 자리만 뚫린 1920x1080 그림. 녹화본 위에 얹는다. */
function overlay(scene, file) {
  const icon = pathToFileURL(path.join(ROOT, "assets/images/icon.png")).href;
  const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
html,body{width:1920px;height:1080px;overflow:hidden;background:transparent;font-family:"Noto Sans KR",sans-serif;color:#fff}
.bg{position:absolute;inset:0;background:linear-gradient(165deg,#FF6044 0%,#E23A28 45%,#BF0D0A 100%);
 mask:url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><path fill-rule="evenodd" d="M0 0H1920V1080H0Z M1190 1080V136a40 40 0 0 1 40-40H1750a40 40 0 0 1 40 40V1080Z"/></svg>')}
.phone{position:absolute;left:1178px;top:84px;width:624px;height:1100px;border:12px solid #14151a;border-radius:52px;box-shadow:0 10px 60px rgba(60,0,0,.35)}
.brand{position:absolute;left:140px;top:110px;display:flex;align-items:center;gap:20px;font-size:38px;font-weight:700}
.brand img{width:72px;height:72px;border-radius:16px}
h1{position:absolute;left:140px;top:352px;font-size:98px;line-height:130px;font-weight:800;letter-spacing:-3px;white-space:nowrap}
h1 span{color:#FFD98A}
p{position:absolute;left:140px;top:650px;font-size:38px;line-height:60px;font-weight:400;color:#FFE9DF;white-space:nowrap}
</style><div class="bg"></div><div class="phone"></div>
<div class="brand"><img src="${icon}">복권명당</div>
<h1>${scene.lines[0]}<br><span>${scene.lines[1]}</span></h1><p>${scene.sub}</p>`;
  const page = file.replace(/png$/, "html");
  fs.writeFileSync(page, html);
  execFileSync(EDGE, [
    "--headless", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
    "--default-background-color=00000000", "--force-device-scale-factor=1", "--window-size=1920,1080",
    `--user-data-dir=${path.join(tmp, "edge")}`, `--screenshot=${file}`, pathToFileURL(page).href,
  ], { stdio: "ignore" });
  if (!fs.existsSync(file)) throw new Error("문구 그림을 못 만들었다 (Edge 실행 실패)");
}

try {
  const parts = SCENES.map((scene, i) => {
    const file = path.join(tmp, `part${i}.mp4`);
    const seconds = (scene.end - scene.start) / (scene.speed ?? 1);
    if (scene.old) {
      ff("-i", OLD, "-vf", `trim=${scene.start}:${scene.end},setpts=PTS-STARTPTS,fps=30`, "-crf", "14", ...ENCODE, file);
    } else {
      const png = path.join(tmp, `text${i}.png`);
      overlay(scene, png);
      // 화면이 멈춰 있으면 녹화본에 프레임이 없다. fps로 채우고, 끝이 모자라면 마지막 장면을 늘린다.
      ff(
        "-i", path.join(FOOTAGE, "store", `${scene.clip}.mp4`), "-i", png,
        "-filter_complex",
        `[0:v]fps=60,tpad=stop_mode=clone:stop_duration=15,trim=${scene.start}:${scene.end},setpts=(PTS-STARTPTS)/${scene.speed},` +
          `crop=1080:${SRC_H}:0:${SRC_TOP},scale=${SCREEN.w}:${SCREEN.h}:flags=lanczos,fps=30,` +
          `pad=1920:1080:${SCREEN.x}:${SCREEN.y}[phone];[phone][1:v]overlay=0:0,format=yuv420p`,
        "-t", String(seconds), "-crf", "14", ...ENCODE, file,
      );
    }
    console.log(`${(scene.clip ?? "이전 영상").padEnd(10)} ${seconds.toFixed(1)}초`);
    return { file, seconds };
  });

  let chain = parts.map((_, i) => `[${i}:v]settb=AVTB,setsar=1[v${i}]`).join(";");
  let last = "v0";
  let at = parts[0].seconds;
  parts.slice(1).forEach((part, i) => {
    const next = `x${i + 1}`;
    chain += `;[${last}][v${i + 1}]xfade=transition=fade:duration=${FADE}:offset=${(at - FADE).toFixed(3)}[${next}]`;
    at += part.seconds - FADE;
    last = next;
  });
  ff(...parts.flatMap((p) => ["-i", p.file]), "-filter_complex", chain, "-map", `[${last}]`, "-crf", "17", ...ENCODE, "-movflags", "+faststart", OUT);
  console.log(`끝: ${OUT} (${at.toFixed(1)}초)`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
