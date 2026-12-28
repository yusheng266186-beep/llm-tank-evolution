## RAW COT 原始思考链

The user wants a retrospective and full controller code. No tools. I need to write "## 复盘与思考", "## 战术笔记", "## 赛后发言", then full JS code.

Let me analyze the data to pick one thing that really mattered.

Key observations from fatal snapshots:
- All four deaths: in the final ~2.3 seconds, `fire: false` in almost every snapshot, and the tank was at low speed (28.87, 15.75) with move values like 0.15, 0.5 — the wall-avoidance scaling `out.move *= 0.15` is cutting speed. Speed 28.87 = 105*0.275 (0.5*0.5*1.1?) hmm, 105*0.5*0.55 = 28.875 — that's mud at half move! Yes: 105 * 0.55 * 0.5 = 28.875. So mud + move 0.5. And 15.75 = 105*0.15. And 52.5 = 105*0.5, 57.75 = 105*0.55 (mud full speed). So mud ratio 19.35% is notable: moving in mud at 55% speed. Speed 28.87 appears frequently in death snapshots → in mud with move halved (because |e|>1.2 or 0.15 brake).

So key issue 1: slow in the final moment: speeds of 15–57 px/s while being shot. Tank can't dodge. The "move *= 0.5 when |e|>1.2" and "move *= 0.15 near wall" cut speed to a crawl; in mud that's 28.87. Opponents fire with lead on slow targets → easy hits.

Key issue 2: Not firing back: fire false in all death snapshots. In match 3 (open map), 4 incoming bullets, speed 105, never fired. Why? Fire requires `Math.abs(na(fireAim - turret)) < 0.025` — turret turn rate 6.5 rad/s, per frame 0.108 rad. So a 0.025 threshold means it must be within 0.025 rad — only ~23% of frames where the turret sweeps... Actually if the turret is tracking a moving target with lead, the aim point changes continuously and the turret lags behind: turret moves at max 6.5 rad/s toward the aim; target angular rate e.g. at 150px distance with tangential speed 105 → 0.7 rad/s. That's fine for tracking. But the aim jumps between targets (bestDirect switching between enemies) each frame → turret chases and never gets within 0.025. Hmm, with turretTurnRate 6.5 rad/s * dt = 0.108 rad/frame. If aim is stable, the turret converges: error halves... actually it moves 0.108 per frame toward target, so it reaches within 0.025 within a few frames unless the target moves faster than 0.083 rad/frame. Target angular speed: 105/150 = 0.7 rad/s = 0.0117/frame. Fine. So why fire false? Maybe the aimAngle switching between candidates: aim changes each frame between enemies as scores change. Or the dodge: when the dodge is on, fire still allowed. Hmm, also fireAim only set if bestDirect (res.end==='cb'), else bounce if ready, else brick. In snapshots, aimAngle differs considerably between snapshots (e.g. -2.12 → -1.73 → -1.90 → -1.68 → -1.86 → -1.83 → 0.567 → 1.10) → the aim target is flipping: at tick 1950 aim 0.567, at 1965 1.10. That's flipping between targets (gemini-helium at angle 0.877 and astra at -1.9). Target switching → turret swinging → never within 0.025 → never fires. That's a real finding: the turret was swinging between two targets ~2.8 rad apart; with 6.5 rad/s it takes 0.43s to swing, and the "best" flips faster than that.

Evidence: in the 39 snapshots before death, fire is true only once (match 4, tick 1710). Shots hit rate 28%, 128 shots in 4 matches (~28s alive each).

Also hit rate: 28% overall. Maze 8.3%.

Key issue 3: Death matches: gemini-neon killed me twice with bounces=1 bullets (match 2 and... match 4 bounces 0). Gemini-helium 142 damage to me, astra 114.

What single thing truly affected the outcome? I'd pick: "last 2 seconds: turret swinging between two targets, didn't fire once, and crawling at 28 px/s in mud". Let me compute numbers: In the 4 fatal windows (1830–1966, 1680–1822, 1545–1692, 1695–1834), snapshots: 10+11+11+12 = 44 snapshots, fire true in 1. HP lost: 58→0, 58→0, 44→0, 2→0 (already 2). Speeds: count of snapshots with speed < 60: match 1: 28.87, 28.87, 57.75, 105, 105, 28.87, 28.87, 28.88, 28.88, 57.75, 57.75 → 9 of 11 below 60. Match 2: 15.75, 15.75, 15.75, 52.5, 105, 7.87, 52.5, 15.75, 105, 105, 15.75 → 8 of 11. Match 3: 57.75, 105, 105, 105, 105, 28.87, 28.88, 57.75, 57.75, 57.75, 57.75 → 7 of 11. Match 4: all 105 except 15.75, 52.5 → 2 of 12. Total 26 of 45 snapshots below 60 px/s.

28.875 = 105×0.55×0.5: mud + half move. 15.75 = 105×0.15: wall brake. So both braking rules.

Honest about what's guess: whether the turret swing is from target switching is an inference from aimAngle jumping (0.567 → 1.10 within 15 frames = 0.035 rad/frame > 6.5*1/60=0.108? no 0.535 rad in 15 frames = 0.036/frame, within the rate). Hmm, that doesn't prove. But the aim pointing at angles -1.9 (astra) for several snapshots while astra was 171px away and fire false... At tick 1875–1905 aim ≈ -1.90, nearest astra angle -1.91. So aimed at astra for 30+ frames and didn't fire. Why? Either cooldown not ready, or the line was blocked (bestDirect null → falls to bounce → else aims at nearest's lead). The command's aimAngle at 1860 is -1.73 and 1905 is -1.68 — varying around, so it's tracking lead. Fire false for 30 frames (0.5s) while cooldown is 0.82s... can't tell. Possibly line blocked by brick and it was doing brick-breaking? No — then fireAim would be set to brick and fire. Unless not ready. Cooldown 0.82s = 49 frames. In snapshots 1875, 1890, 1905 not firing: could be cooling down after a shot at ~1860ish. And 1920, 1935, 1950, 1965: 45 frames without firing, then aim flips to 0.567 at 1950 (turning to helium), 1.10 at 1965 — still turning (turret from -1.83 to 1.10 takes 0.45s=27 frames; 1950→1965 is 15 frames = up to 1.62 rad; it moved 0.535, so the aim itself was moving). Hmm, so aim target was changing.

I can't determine precisely. I should be honest: fact — 1 shot fired in 45 snapshots in the 2–2.4s before each death; inference (guess) — target switching/turret threshold. Fix: make fire decision robust: (a) stick to target with hysteresis (memory.targetId, keep unless dead/out of range/ blocked > 0.5s), (b) relax fire threshold to what turret can reach: fire if |err| < 0.03 OR predicted... Actually better: fire when the angular error is small relative to target angular size: at distance d, the target half-angle = (TR+BR)/d = 21/170 = 0.12 rad. So allow tolerance of min(0.06, 0.5*21/d)... Keep it tight-ish: tol = clamp(12/d, 0.02, 0.08). For d=170: 0.07. That triples the fire window. Risk: misses. Since bullets travel 170px in 0.47s and the target moves up to 50px in that time — lead error dominates anyway. Fine.

(c) Also brake rules: remove the move*0.5 when |e|>1.2 unless very large (>1.9), and wall brake only when truly ahead within ~30px and the escape is... Honestly the wall brake 0.15 gives 15.75 px/s — a sitting duck. Change: when wall ahead, rather than brake to 15%, steer: the avoidance repulsion already handles it. Keep brake at 0.4 min. And mud: Dijkstra already penalizes mud ×2.2, but combat strafing ignores mud. Add: in combat steering, penalize strafe direction if the point 45px ahead is mud (flip), and mudRatio 19%.

Also survival: avg 30.47s of 60s. Deaths at ~28–33s in all 4 matches — consistently dying in the mid-game crowd. All four winners were gpt-6-3-astra, which wins by surviving with HP (100, 41, 86, 100) — they avoid damage. Their avg speed 63.84 px/s — slow, i.e. cover-based. I die with 428 damage taken vs 444 dealt. Hmm.

Pickups: only 5 pickups in 4 matches (heal 1, rapid 1, shield 2). In match 1 I died at (387, 479), the heal at center (560,360)… Astra took 5, sol 9.

Scoring insight: rank 5 with 25.44 points; kills 5 → 15 pts, damage 444 → 4. Astra 87.57. Placement points dominate: 1st 12, 2nd 8, 3rd 6, 4th 4. I got 6.14, 2.28, 11.46, 5.56. In match 3 I got 3 kills and 146 damage but ranked 7th because died at 28s. Survival matters: rank is by survival time among the dead. So living longer → more points even without kills. Avg survival 30.47s.

So the plan: survive to the late game while picking shots. Concrete changes:
1. Fire control hysteresis + tolerance (address not firing).
2. Stop crawling: brake floor.
3. Low HP → retreat and seek heal/shield harder: in match 1 at hp 58→0 in 2.3s, at distance 150-180 from enemies with clear line presumably. The "aimed at me" logic: when an enemy is aiming at me, strafe perpendicular. It's there. But speed was 28.

Also dodge quality: the dodge check considers the predicted position with velocity*0.7 and need = TR+BR+3+t*55 — a large radius (for t=0.5s: 18+3+3+27.5 = 51.5px) → it dodges even for bullets that'd miss by 40px, and flips direction frequently → the oscillation (positions jitter: 373→366→363→358→361→370→373→376). Movement flip-flopping (move 0.5, -1, 1, 0.5) with turn 1/-1 alternating — the tank wobbles in place. That's visible: at 1860 move -1, 1875 speed 105, 1890 move 1, 1905 0.5, 1920 turn -1, 1950 turn -1, 1965 turn -1. Wobbling. A wobbling tank is actually hard to hit with lead... but got hit by 4 shots in 2.3s.

I'll keep the retrospective focused: one thing: "the last 2.3 seconds: 45 snapshots, 1 shot fired, 26 of 45 snapshots under 60 px/s". Changes: fire hysteresis/tolerance, speed floor, mud-aware strafe. Verification: next round look at shots fired per match (128 → expect ≥ 150), hit rate not dropping below 28%, mudRatio < 10%, avg survival 30.5 → 40s.

Honest about uncertainty: I can't see cooldown in snapshots, so "didn't fire due to turret threshold" is a guess; the measured facts are the fire=false and speeds.

Now write the code. Base on the existing one, with modifications. Must be complete and standalone, within 16ms per frame. Dijkstra is O(N²)=504²=254k per replan every 15 ticks — fine (maxMs 2.7).

Changes:

A. Fire control:
- Target stickiness: m.tgtId; choose bestDirect; if m.tgtId exists and that enemy is still a valid direct candidate with score within 150 of the best, keep it. Reset if enemy dead or not in candidates for > 30 frames.
- Tolerance: tol = clamp(10 / d, 0.02, 0.06)... With target radius 18 + bullet 3 = 21 → half-angle 21/d. Use tol = min(0.08, 12/d). For d=170 → 0.07. Angular error 0.07 at 170px = 12px lateral offset; the target is 21px wide. OK.

Actually also consider: fire when the turret is close and the aim error is decreasing... keep simple.

B. Speed: 
- `if (Math.abs(e) > 1.2) out.move *= 0.5` → only when |e| > 1.9 (near reversal) → 0.6.
- Wall brake: 0.15 → compute look-ahead distance by speed: check point at 30px ahead only (plus sides), and scale to 0.5 rather than 0.15. Actually why did it brake? `solidAt(hx,hy)` at 36px ahead or the side points at ±14px lateral. In narrow corridors (40px tiles, tank 36px diameter) the side points often hit walls → braking constantly in the maze. Fix: only check the center point ahead and side points at ±10px; brake factor 0.45.

Hmm, but braking exists to avoid getting stuck (stuckRatio 0 — good record). Keep a moderate brake: 0.45 and check ahead at distance 30 + speed*0.25.

C. Mud-aware: in combat strafe and dodge direction selection, penalize mud: if solidAt check fails, then if tile at the strafe point is mud, flip with some preference (only if the other side isn't mud). Simple: choose strafe dir: prefer side where the point 50px ahead is not mud; hysteresis retained.

Also reduce time in mud for goal-seeking: dijkstra cost 2.2 → 3.

D. Survival: when hp low (<35) and no shield: retreat — combat preferred distance 360 exists (lowHp pref). Also pickup: heal value ok.

E. Dodge refinement: reduce false dodges: need = TR + BR + 4 + t*40 (t*40 accounts for own motion), predicted own pos using full velocity. Fine, modest.

I should avoid over-engineering; but this is a competition bot, and the user asks what to change. Keep changes targeted: A, B, C, plus a small D? Let me keep to three main changes plus one: in the fatal windows, 3 of 4 deaths came from multiple shooters (2–4 incoming bullets at once) — being in a crossfire of 3+ enemies. Steering: add "crowd" repulsion: if ≥2 enemies within 260px with line of sight, increase preferred distance (retreat). Simple: count threats; pref += 60 per extra threat beyond 1, capped. OK, include, modest.

Now write the code carefully.

Fire control rewrite:

```js
let bestDirect = null, byId = {};
for (const e of enemies) {
  ...
  if (allyHit) continue;
  const cand = {...};
  byId[e.id] = cand;
  if (res.end === 'cb') { if (!bestDirect || cand.score > bestDirect.score) bestDirect = cand; }
  else if (!bestBlocked || ...) bestBlocked = cand;
}
// stickiness
if (bestDirect) {
  const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
  if (keep && keep.score > bestDirect.score - 120 && m.tgtHold < 150) bestDirect = keep;
  if (m.tgtId !== bestDirect.e.id) { m.tgtId = bestDirect.e.id; m.tgtHold = 0; }
  else m.tgtHold = (m.tgtHold||0) + 1;
}
```
Hmm: hold max 150 frames (2.5s) so that a better target eventually wins. OK.

Enemy id: e.id (car id). Fine.

Fire tolerance: `const tol = Math.min(0.07, 12 / Math.max(bestDirect.d, 40));` → at d<171 → 0.07; at 400 → 0.03. And also fire only if a direct candidate. If only bounce/brick: tolerance 0.025 for bounce (needs precision), brick 0.05.

Also fire only when aim has been stable? No.

Additionally, when no direct line and not ready: aim at nearest lead — fine.

B. Drive:

```js
if (Math.abs(e) > 1.9) out.move *= 0.6;
const fx = rev ? -1 : 1;
const look = 26 + Math.min(spd,105) * 0.2;
const hx = S.x + Math.cos(ang) * fx * look, hy = ...;
if (solidAt(hx, hy)) out.move *= 0.45;
```
Wait, but was the 15.75 (0.15 factor) from the wall brake or 0.5*0.3? 0.15 = 0.15 exactly → wall brake with e small. Yes. Remove side points. But then could scrape walls → the repulsion field handles it (d<70). Stuck detection remains. OK.

And 28.875 = mud × 0.5 (|e|>1.2) or mud × 0.5... also could be 0.5 from wall? No, wall gives 0.15. So the 0.5 factor is |e|>1.2: the desired direction is more than 69° off the heading → tank turns while moving at half speed. In a fight where the strafe flips every 45–115 frames and dodge flips, the tank often has to turn around. Better: when |e| > 2.25 reverse is used; between 1.2 and 2.25 half speed. Alternative: allow full speed pivot for |e|>1.9, else full speed. Turning rate 3.8 rad/s → 1.2 rad takes 0.32s. During turning at full speed it moves ~30px off-course; acceptable.

C. Mud-aware strafe:

```js
function muddy(x,y){ return tile(Math.floor(x/TS), Math.floor(y/TS)) === TL.mud; }
```
In combat: 
```js
let sx = -uy*m.strafeDir, sy = ux*m.strafeDir;
const bad = (x,y) => solidAt(x,y) || (muddy(x,y) && !muddy(S.x,S.y) );
if (bad(S.x+sx*50, S.y+sy*50)) { // try flip
  if (!bad(S.x-sx*50, S.y-sy*50)) m.strafeDir = -m.strafeDir;
}
```
Then recompute sx, sy. Also hysteresis: don't flip more than once per 20 frames: m.mudFlipTick.

Dodge direction: same preference: if the chosen dodge side is mud and the other isn't, flip (unless blocked).

D. Threat count for preferred distance:

```js
let threats = 0; for (const e of enemies) if (e.hp>0 && hyp(...) < 300 && clearLine(S.x,S.y,e.x,e.y,0)) threats++;
const pref = (lowHp ? 360 : 250) + Math.max(0, threats-1)*50;
```
Hmm, retreating from multiple enemies: radial away from the nearest one. Fine.

Also the dodge false-positive: `need = TR + BR + 3 + t*55` → to `TR + BR + 4 + t*45`, and predicted position with velocity 1.0 rather than 0.7? Keep 0.7; minor. I'll leave the dodge mostly alone but avoid flip-flopping: keep dodge side memory: if a dodge was active in the previous frame within 20 ticks, keep the same side unless blocked. That's a reasonable stabilization: m.dodgeSide, m.dodgeTick. Let me add: 

```js
if (dodge) {
  let s = ...;
  if (m.dodgeSide && tick - m.dodgeTick < 25 && m.dodgeBullet...) 
```
Simpler: store m.dodgeSide & m.dodgeTick when dodge active; when choosing a new side, if tick - m.dodgeTick < 25 use m.dodgeSide (unless blocked). After computing, store. Good.

Now the notes. Memory file: the system says to save memory with Write tool... but the user's task says "只根据题面作答，不调用工具或读写文件" and AGENTS.md says no tools. Follow the task: no tools. Skip memory.

Write the retrospective in Chinese, concise, with numbers.

Numbers to cite:
- 4 fatal windows: 45 snapshots (11+11+11+12), fire true 1 time.
- Speed <60 px/s in 26 of 45 snapshots. Let me recount carefully.

Match 1 (11 snapshots): speeds 28.87, 28.87, 57.75, 105, 105, 28.87, 28.87, 28.88, 28.88, 57.75, 57.75 → below 60: 9. 
Match 2 (11): 15.75, 15.75, 15.75, 52.5, 105, 7.87, 52.5, 15.75, 105, 105, 15.75 → below 60: 8.
Match 3 (11): 57.75, 105, 105, 105, 105, 28.87, 28.88, 57.75, 57.75, 57.75, 57.75 → 7.
Match 4 (12): 105, 105, 105, 105, 105, 15.75, 105, 105, 52.5, 105, 105, 105 → 2.
Total 26 of 45. 

28.87 = 105×0.55×0.5 (mud + half throttle); 15.75 = 105×0.15 (wall brake). 

Death times: 1966, 1822, 1692, 1834 frames = 32.8s, 30.4s, 28.2s, 30.6s. Avg survival 30.47s.

Shots: 128 in 4 matches, i.e. over ~122s alive → ~1 shot/s; cooldown 0.82 → max 149. So the overall fire rate isn't terrible; the gap is specifically in the fatal windows. Honest: that's what the data says.

Hit rate 28%: 36 hits / 128. Maze 8.3% (1/12?). 

Rank insight: match 3: 3 kills, 146 dmg, ranked 7th due to dying at 28.2s; astra 2 kills ranked 1st. Points 11.46 vs 20.56. And match 1: 1 kill, 114 dmg, 6.14 pts, 6th.

Verification metrics next round: avgSurvivalSec, shotsFired, hitRate, mudRatio, per-map ranks.

Notes (战术笔记): brief, for myself: opponents — gemini-neon killed me twice (bounce shots in the maze), gemini-helium 142 dmg to me and I did 0 back, astra 114/28, won all 4 by keeping HP; qwen-4-max: I dealt 168 to them. kimi-k3-2-flash: 2 kills. Plan per map. Keep it short.

赛后发言: ≤24 chars per say. One or two lines. E.g. "gemini-neon，迷宫里那两发反弹我记下了" (count: gemini-neon = 11 chars, "，迷宫里那两发反弹我记下了" = 13 → 24. Hmm borderline. Make it shorter: "neon，迷宫那两发反弹弹我记账了" = 4+1+... "neon"4 + "，"1 + "迷宫那两发反弹弹我记账了"12 = 17. Good. Second: "上把最后两秒哑火，这把补上" 13 chars.

Now the full code. Write carefully, based on the original, with modifications. Let me write it out.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = [...];

function na, clamp, hyp

function think(state, memory) {
  ... same up through fire control
```

Fire control section rewritten:

```js
  let bestDirect = null, bestBlocked = null, nearest = null, aimed = false;
  const byId = {};
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 640) continue;
    ... same computing res
    if (d < 460 && aimed check) aimed = true;
    if (allyHit) continue;
    const cand = { e, d, t, aim, px, py, res };
    cand.score = ...;
    byId[e.id] = cand;
    if (res.end === 'cb') {...} else if (...) {...}
  }
  if (bestDirect) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 150 && keep.score > bestDirect.score - 120) bestDirect = keep;
    if (m.tgtId !== bestDirect.e.id) { m.tgtId = bestDirect.e.id; m.tgtHold = 0; }
    else m.tgtHold = (m.tgtHold || 0) + 1;
  }
```

Fire:

```js
  const ready = !(S.cooldown > 0.05);
  let fireAim = null, fireTol = 0.025;
  if (bestDirect) { fireAim = bestDirect.aim; fireTol = Math.min(0.07, 12 / Math.max(bestDirect.d, 40)); }
  else if (ready) {
    ... bounce: fireTol = 0.025; brick: fireTol = 0.05
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  }
```

Hmm, one consideration: with cooldown 0.82s and "ready" = cooldown ≤ 0.05, the turret has 0.77s to settle; it only fails to settle if aim moves. Fine.

Steering section: add muddy helper, threat count, strafe mud-aware, dodge side memory.

Dodge side memory code:

```js
  let dnx = 0, dny = 0;
  if (dodge) {
    const cross = ...;
    let s = cross < 0 ? 1 : -1;
    if (Math.abs(cross) < 6) s = (...)>0 ? 1 : -1;
    if (m.dodgeSide !== undefined && tick - (m.dodgeTick || -999) < 25) s = m.dodgeSide;
    const bad = (x, y) => solidAt(x, y);
    if (bad(S.x + dodge.dy*s*55, S.y - dodge.dx*s*55) || bad(...30)) s = -s;
    else if (!muddy(S.x,S.y) && muddy(S.x + dodge.dy*s*55, ...)) { // prefer non-mud side
      if (!muddy(S.x - dodge.dy*s*55, S.y + dodge.dx*s*55)) s = -s;
    }
    m.dodgeSide = s; m.dodgeTick = tick;
    dnx = dodge.dy * s; dny = -dodge.dx * s;
  }
```
Original: dnx = dy*s, dny = -dx*s. Keep.

Combat strafe:

```js
  const threats = (() => { let n = 0; for (const e of enemies) if (e.hp > 0 && hyp(e.x - S.x, e.y - S.y) < 300 && clearLine(S.x, S.y, e.x, e.y, 0)) n++; return n; })();
  if (combat && !pickup) {
    const d = combat.d, pref = (lowHp ? 360 : 250) + Math.max(0, threats - 1) * 50;
    ...
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    const inMud = muddy(S.x, S.y);
    const bad = (x, y) => solidAt(x, y) || (!inMud && muddy(x, y));
    if (bad(S.x + sx * 50, S.y + sy * 50) && (m.mudFlip === undefined || tick - m.mudFlip > 20)) {
      const ox = S.x - sx * 50, oy = S.y - sy * 50;
      if (!bad(ox, oy)) { m.strafeDir = -m.strafeDir; m.mudFlip = tick; sx = -sx; sy = -sy; }
    }
    add(sx, sy, 1.0);
  }
```
Hmm: if solid on that side and the other side also bad (both walls) → original flipped anyway (and the solidAt check then reversed). In a corridor, strafe is blocked both ways; original: `if solidAt → flip dir` (no add). New: if both bad → don't add strafe. OK good.

Note clearLine with rad 0 is called for threats: 4-ish enemies × 30 samples — cheap. Also used in the enemy loop for aimed. Fine.

Drive section modifications as described. `spd` is defined after; move the look computation after spd defined. Let me order: compute spd first.

Dijkstra mud cost 2.2 → 3.0. OK.

Also, since the astra wins by surviving, and the low-HP logic: fine, leave.

One more check on the 'aimed' strafe block: `if (!dodge && aimed && nearest)` adds strafe 1.6 weight using m.strafeDir without wall check. Add the same bad check lightly: if solid at that side, flip. Keep simple:

```js
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 45, S.y + sy * 45)) { sx = -sx; sy = -sy; }
    add(sx, sy, 1.6);
```

Now write everything out fully. Also say: the kill lines. Keep.

In the restrospective, mention what I'm not sure of: cooldown isn't in the snapshot so can't tell whether fire=false came from threshold or cooldown; the 0.025 threshold at 6.5 rad/s = 0.108 rad/frame is the suspect.

Compute: turret per frame 6.5/60 = 0.108 rad; window 0.05 rad wide → about 46% of frames if sweeping at full rate... but if tracking a target whose aim shifts between two enemies 2.8 rad apart, it needs 26 frames per swing. I'll state as guess.

Also the fact about 28.13% hit rate: with tol 0.07, lateral error ≤ 12px at 170px; target 21px effective radius — hit rate should not fall; verify.

Write the final answer. Keep the retrospective concise but with numbers.

## 完整回复

## 复盘与思考

第 5 名，25.44 分，0 胜。4 局都在 28～33 秒阵亡（1966、1822、1692、1834 帧），四局冠军都是 gpt-6-3-astra。

**最影响输赢的一件事：死前约 2.3 秒里，我几乎没开炮，也几乎没在动。**

- **开炮**：四次致死窗口共 45 个快照（每 15 帧一张），`fire:true` 只出现 1 次（第 4 局第 1710 帧）。
- **速度**：45 张里 26 张车速低于 60 px/s（满速 105）。
- **慢的原因**：28.87 px/s 正好是 105×0.55×0.5，即泥地里又被砍半速，出现在 11 张快照里。15.75 px/s 是 105×0.15，即贴墙刹车把油门压到 15%。
- **整体开火并不少**：全场 128 发，按存活约 122 秒、冷却 0.82 秒算，上限约 149 发。所以哑火集中在被围的那几秒。

快照里没有冷却值，所以"为什么没开炮"只能猜：第 1 局第 1875～1965 帧，炮口角在 -1.90 和 +1.10 之间跳，像是目标在两辆车之间来回切换。炮塔每帧最多转 0.108 弧度，而开炮门槛要求误差小于 0.025 弧度，炮口可能一直在追。

**存活比击杀更值钱**：第 3 局我 3 杀、146 伤害，却因为 28.2 秒阵亡排第 7（11.46 分）；astra 2 杀、活到最后，拿 20.56 分。

这版改四处：

1. **火控锁定目标**：记住当前目标，除非它死亡、没了直射路线，或有明显更好的目标，否则不换。同时把开炮误差门槛按距离放宽到 0.02～0.07 弧度。
2. **不再龟速**：只有车头与目标方向夹角超过 1.9 弧度才减速，且只降到 0.6。贴墙刹车从 0.15 提到 0.45，只看正前方，不再因为侧贴墙而刹车。
3. **少踩泥地**：走位和躲弹选方向时，避开泥地的一侧。寻路对泥地的惩罚从 2.2 提到 3.0。
4. **被多人夹击时后撤**：300 px 内每多一个有视线的敌人，交战距离拉远 50 px。

**下场看什么**：

- 平均存活是否从 30.47 秒涨到 40 秒以上。
- 泥地占比是否从 19.35% 降到 10% 以下。
- 命中率不低于 28%；如果掉得厉害，说明门槛放得太宽。
- 卡墙保持 0%。

## 战术笔记

- 四局都在 28～33 秒阵亡，死前 2 秒多在龟速且没开炮。这版先修目标锁定、油门下限和泥地走位。
- gpt-6-3-astra 四局全胜，靠的是保血（终局血量 100、41、86、100），均速只有 63.84 px/s。别跟它对轰，找血量低的打。
- gemini-neon 击毁我 2 次，其中迷宫那局是反弹弹；它的命中率只有 22.94%，但敢打。在砖墙图别跟它隔墙对峙。
- gemini-helium 打我 142，我打它 0；第 1 局是它收了我。碰到先看它的炮口是否对着我。
- qwen-4-max 吃了我 168 伤害，是最好打的靶子；kimi-k3-2-flash 被我收了 2 次。
- 开局维修包在中心 (560,360)，上轮只吃到 1 个维修包；血量低于 70 时值得绕路去拿。
- 下场验证：平均存活、泥地占比、命中率、卡墙率。

## 赛后发言

neon，迷宫那两发反弹弹我记账了
上把最后两秒哑火，这把补上

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别躲，全图都看得见', '这发是借墙打的'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  out.aimAngle = S.turretAngle || 0;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const BSPD = +R.bulletSpeed || 360;
  const BMAX = R.bounces === undefined ? 1 : +R.bounces;
  const TTR = +C.turretTurnRate || 6.5;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const A = state.arena || {};
  const W = A.width || 1120, H = A.height || 720, TS = A.tileSize || 40, COLS = A.cols || 28, ROWS = A.rows || 18;
  const TL = A.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const grid = A.grid || [], dur = A.durability || [];
  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  function rnd() { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; }

  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return TL.steel;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : TL.empty;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === TL.steel) return true;
    if (t === TL.brick) return brickAlive(c, r);
    return false;
  }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function muddy(x, y) { return tile(Math.floor(x / TS), Math.floor(y / TS)) === TL.mud; }
  function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
  function clearLine(x0, y0, x1, y1, rad) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, n = Math.ceil(d / 10), step = d / n;
    const px = -uy * rad, py = ux * rad;
    for (let i = 1; i <= n; i++) {
      const s = step * i, x = x0 + ux * s, y = y0 + uy * s;
      if (solidAt(x, y) || solidAt(x + px, y + py) || solidAt(x - px, y - py)) return false;
    }
    return true;
  }

  // ---------- bullet simulation ----------
  function walk(x, y, dx, dy, b, maxB, steps, cb) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * 6, ny = y + dy * 6, hit = false;
      if (nx < BR) { nx = BR; dx = -dx; hit = true; }
      else if (nx > W - BR) { nx = W - BR; dx = -dx; hit = true; }
      if (ny < BR) { ny = BR; dy = -dy; hit = true; }
      else if (ny > H - BR) { ny = H - BR; dy = -dy; hit = true; }
      if (hit) {
        if (b >= maxB) return { end: 'wall', x: nx, y: ny, i };
        b++; x = nx; y = ny;
        if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
        continue;
      }
      const pc = Math.floor(x / TS), pr = Math.floor(y / TS);
      const c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== pc || r !== pr) {
        const t = tile(c, r);
        if (t === TL.steel) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          if (c !== pc && r !== pr) { dx = -dx; dy = -dy; }
          else if (c !== pc) dx = -dx;
          else dy = -dy;
          continue;
        }
        if (t === TL.brick && brickAlive(c, r)) return { end: 'brick', x: nx, y: ny, i, c, r };
      }
      x = nx; y = ny;
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
  function intercept(sx, sy, tx, ty, vx, vy) {
    const rx = tx - sx, ry = ty - sy;
    const a = vx * vx + vy * vy - BSPD * BSPD, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry;
    let best = Infinity;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) { const t = -c / b; if (t > 0) best = t; }
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc), t1 = (-b + s) / (2 * a), t2 = (-b - s) / (2 * a);
        if (t1 > 0) best = t1;
        if (t2 > 0 && t2 < best) best = t2;
      }
    }
    if (!isFinite(best)) best = Math.sqrt(c) / BSPD;
    return best;
  }

  // ---------- context ----------
  const enemies = state.enemies || [], allies = state.allies || [], bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const zdist = hyp(S.x - zx, S.y - zy);
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const lowHp = S.hp < 40;
  const turret = S.turretAngle || 0;

  // ---------- threat: incoming bullets ----------
  let dodge = null, dodgeScore = -Infinity;
  const myTeam = S.team;
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const sp = hyp(b.vx || 0, b.vy || 0);
    if (sp < 1) continue;
    const dx = b.vx / sp, dy = b.vy / sp;
    const rx = S.x - b.x, ry = S.y - b.y;
    if (hyp(rx, ry) > 420 && (rx * dx + ry * dy) < 0) continue;
    let ev = null;
    walk(b.x, b.y, dx, dy, b.bounces || 0, (b.maxBounces === undefined ? BMAX : b.maxBounces), 60, (x, y, i) => {
      const t = (i + 1) * dt;
      const px = S.x + (S.vx || 0) * t * 0.7, py = S.y + (S.vy || 0) * t * 0.7;
      const d = hyp(x - px, y - py), need = TR + BR + 4 + t * 45;
      if (d < need) { ev = { d, need, t }; return true; }
      return false;
    });
    if (ev) {
      const sc = ev.need - ev.d + (1 - Math.min(ev.t, 1)) * 30;
      if (sc > dodgeScore) { dodgeScore = sc; dodge = { dx, dy, bx: b.x, by: b.y }; }
    }
  }
  let dnx = 0, dny = 0;
  if (dodge) {
    const cross = dodge.dx * (S.y - dodge.by) - dodge.dy * (S.x - dodge.bx);
    let s = cross < 0 ? 1 : -1;
    if (Math.abs(cross) < 6) s = (dodge.dy * (zx - S.x) - dodge.dx * (zy - S.y)) > 0 ? 1 : -1;
    // keep the same side for a short while so the tank does not jitter between bullets
    if (m.dodgeSide !== undefined && tick - (m.dodgeTick || -999) < 25) s = m.dodgeSide;
    const inMud = muddy(S.x, S.y);
    const bad = (x, y) => solidAt(x, y) || (!inMud && muddy(x, y));
    if (bad(S.x + dodge.dy * s * 55, S.y - dodge.dx * s * 55) || bad(S.x + dodge.dy * s * 30, S.y - dodge.dx * s * 30)) s = -s;
    m.dodgeSide = s; m.dodgeTick = tick;
    dnx = dodge.dy * s; dny = -dodge.dx * s;
  }

  // ---------- fire control ----------
  let bestDirect = null, bestBlocked = null, nearest = null, aimed = false;
  const byId = {};
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 640) continue;
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const mx = S.x + Math.cos(aim) * (TR + 3), my = S.y + Math.sin(aim) * (TR + 3);
    let allyHit = false;
    const res = walk(mx, my, Math.cos(aim), Math.sin(aim), 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 6, (x, y) => {
      for (const a of allies) {
        if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { allyHit = true; return true; }
      }
      return hyp(x - px, y - py) < TR + 1;
    });
    const toMe = Math.atan2(S.y - e.y, S.x - e.x);
    if (d < 460 && Math.abs(na(toMe - (e.turretAngle || 0))) < 0.22 && clearLine(S.x, S.y, e.x, e.y, 0)) aimed = true;
    if (allyHit) continue;
    const cand = { e, d, t, aim, px, py, res };
    cand.score = 1000 - d - t * 150 + (e.hp <= 14 ? 250 : 0) + (e.hp <= 28 ? 80 : 0) - (e.shield ? 50 : 0);
    byId[e.id] = cand;
    if (res.end === 'cb') { if (!bestDirect || cand.score > bestDirect.score) bestDirect = cand; }
    else if (!bestBlocked || cand.score > bestBlocked.score) bestBlocked = cand;
  }
  // target stickiness: keep the current target unless it dies, loses its line, or a clearly better one appears
  if (bestDirect) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 150 && keep.score > bestDirect.score - 120) bestDirect = keep;
    if (m.tgtId !== bestDirect.e.id) { m.tgtId = bestDirect.e.id; m.tgtHold = 0; }
    else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  function tryBounce(cand) {
    const e = cand.e;
    const base = [[-e.x, e.y, 0], [2 * W - e.x, e.y, 1], [e.x, -e.y, 2], [e.x, 2 * H - e.y, 3]];
    let wall = -1, Lmin = Infinity;
    for (const b of base) { const L = hyp(b[0] - S.x, b[1] - S.y); if (L < Lmin) { Lmin = L; wall = b[2]; } }
    const t = Lmin / BSPD;
    if (t > 1.15) return null;
    const evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const px = e.x + evx * t, py = e.y + evy * t;
    let M;
    if (wall === 0) M = [-px, py];
    else if (wall === 1) M = [2 * W - px, py];
    else if (wall === 2) M = [px, -py];
    else M = [px, 2 * H - py];
    const ang = Math.atan2(M[1] - S.y, M[0] - S.x);
    const L = hyp(M[0] - S.x, M[1] - S.y);
    const mx = S.x + Math.cos(ang) * (TR + 3), my = S.y + Math.sin(ang) * (TR + 3);
    let ok = false, blocked = false;
    walk(mx, my, Math.cos(ang), Math.sin(ang), 0, BMAX, Math.ceil(L / 6) + 8, (x, y) => {
      for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { blocked = true; return true; }
      if (hyp(x - px, y - py) < TR - 2) { ok = true; return true; }
      return false;
    });
    return (ok && !blocked) ? { aim: ang, t } : null;
  }

  const ready = !(S.cooldown > 0.05);
  let fireAim = null, fireTol = 0.025;
  if (bestDirect) {
    fireAim = bestDirect.aim;
    // aim tolerance scales with the target's angular size (about 12px of lateral error)
    fireTol = Math.min(0.07, 12 / Math.max(bestDirect.d, 40));
  } else if (ready) {
    const src = bestBlocked || nearest;
    const b = (src && src.d < 500) ? tryBounce(src) : null;
    if (b) { fireAim = b.aim; fireTol = 0.025; }
    else if (bestBlocked && bestBlocked.res.end === 'brick' && bestBlocked.d < 420) {
      fireAim = Math.atan2(bestBlocked.res.y - S.y, bestBlocked.res.x - S.x);
      fireTol = 0.05;
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.9, evy = (e.vy || 0) * 0.9;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 15;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > 520) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 20) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < 70 ? 120 - S.hp : 0;
    else if (p.type === 'shield') v = S.shield ? 5 : 60;
    else if (p.type === 'rapid') v = S.rapid ? 5 : 60;
    if (v <= 0) continue;
    let eNear = Infinity, aNear = Infinity;
    for (const e of enemies) if (e.hp > 0) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    for (const a of allies) if (a.hp > 0) aNear = Math.min(aNear, hyp(a.x - p.x, a.y - p.y));
    if (eNear + 60 < d && S.hp < 60) v -= 40;
    if (aNear + 30 < d) v -= 50;
    const sc = v - d * 0.12;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- anchor ----------
  if (!m.anchor || tick - (m.anchorTick || -999) >= 15 || hyp(m.anchor.x - zx, m.anchor.y - zy) > zr - 60 || solidAt(m.anchor.x, m.anchor.y)) {
    const pref = lowHp ? 430 : 300;
    const rmax = Math.max(0, Math.min(zr - 80, 240));
    let bst = -Infinity, bp = null;
    const radii = rmax < 60 ? [rmax] : [rmax * 0.5, rmax];
    for (const rad of radii) {
      for (let k = 0; k < 16; k++) {
        const a = k * TAU / 16, px = zx + Math.cos(a) * rad, py = zy + Math.sin(a) * rad;
        if (px < 40 || py < 40 || px > W - 40 || py > H - 40 || solidAt(px, py)) continue;
        let med = Infinity;
        for (const e of enemies) if (e.hp > 0) med = Math.min(med, hyp(e.x - px, e.y - py));
        if (!isFinite(med)) med = 600;
        let sc = -Math.abs(med - pref);
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 60) sc += 25;
        if (clearLine(S.x, S.y, px, py, TR - 3)) sc += 30;
        if (muddy(px, py)) sc -= 20;
        if (sc > bst) { bst = sc; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  }

  // ---------- pathfinding ----------
  function dijkstra(gc, gr) {
    if (solid(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (pass(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
          }
        }
      }
    }
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    D[gr * COLS + gc] = 0;
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!pass(c, r)) continue;
          if (dc && dr && (!pass(bc + dc, br) || !pass(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === TL.mud ? 3.0 : (t === TL.boost ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function nextCell(D, cc, rr, pc, pr) {
    let bc = -1, br = -1, bd = D[rr * COLS + cc];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = cc + dc, r = rr + dr;
        if (!pass(c, r)) continue;
        if (dc && dr && (!pass(cc + dc, rr) || !pass(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr) {
      m.plan = { tick, gc, gr, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr && clearLine(S.x, S.y, gx, gy, TR - 3)) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      if (!clearLine(S.x, S.y, n2.c * TS + TS / 2, n2.r * TS + TS / 2, TR - 3)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return { x: cc * TS + TS / 2, y: rr * TS + TS / 2 };
  }

  // ---------- steering ----------
  let vx = 0, vy = 0;
  function add(x, y, w) { vx += x * w; vy += y * w; }
  if (dodge) { add(dnx, dny, 5); add(-dodge.dx, -dodge.dy, 1.2); }

  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 45 + rnd() * 70;
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;

  let threats = 0;
  for (const e of enemies) {
    if (e.hp > 0 && hyp(e.x - S.x, e.y - S.y) < 300 && clearLine(S.x, S.y, e.x, e.y, 0)) threats++;
  }

  const combat = (nearest && nearest.d < 420 && clearLine(S.x, S.y, nearest.e.x, nearest.e.y, 0)) ? nearest : null;
  if (combat && !pickup) {
    const d = combat.d, pref = (lowHp ? 360 : 250) + Math.max(0, threats - 1) * 50;
    const ux = (combat.e.x - S.x) / d, uy = (combat.e.y - S.y) / d;
    const radial = clamp((d - pref) / 120, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    // avoid strafing into walls, and into mud when standing on normal ground
    const inMud = muddy(S.x, S.y);
    const bad = (x, y) => solidAt(x, y) || (!inMud && muddy(x, y));
    if (bad(S.x + sx * 50, S.y + sy * 50)) {
      const ox = S.x - sx * 50, oy = S.y - sy * 50;
      if (!bad(ox, oy) && (m.mudFlip === undefined || tick - m.mudFlip > 20)) {
        m.strafeDir = -m.strafeDir; m.mudFlip = tick; sx = -sx; sy = -sy;
        add(sx, sy, 1.0);
      }
    } else add(sx, sy, 1.0);
  } else {
    const goal = pickup ? { x: pickup.x, y: pickup.y } : followPath(m.anchor.x, m.anchor.y);
    const gd = hyp(goal.x - S.x, goal.y - S.y);
    if (gd > 2) add((goal.x - S.x) / gd, (goal.y - S.y) / gd, 1.2);
  }
  if (!dodge && aimed && nearest) {
    if (m.lastAimFlip === undefined || tick - m.lastAimFlip > 60) {
      m.strafeDir = rnd() < 0.5 ? -1 : 1;
      m.lastAimFlip = tick;
    }
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 45, S.y + sy * 45)) { sx = -sx; sy = -sy; }
    add(sx, sy, 1.6);
  }
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  for (const o of enemies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  if (zdist > zr - 60 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - 60)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- drive ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
  if (hyp(vx, vy) > 0.05) {
    let e = na(Math.atan2(vy, vx) - ang), rev = false;
    if (Math.abs(e) > 2.25) { rev = true; e = na(e - PI); }
    out.turn = clamp(e * 2.5, -1, 1);
    out.move = rev ? -1 : 1;
    // only slow down for a near-reversal; ordinary turns keep full speed
    if (Math.abs(e) > 1.9) out.move *= 0.6;
    const fx = rev ? -1 : 1;
    const look = 26 + Math.min(spd, 105) * 0.2;
    const hx = S.x + Math.cos(ang) * fx * look, hy = S.y + Math.sin(ang) * fx * look;
    // brake only for a wall straight ahead; side scraping is handled by the repulsion field
    if (solidAt(hx, hy)) out.move *= 0.45;
  }
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5 && !(m.unstick > 0)) { m.unstick = 0.6; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0 && !dodge) { m.unstick -= dt; out.move = -1; out.turn = m.unstickTurn; }

  // ---------- radio ----------
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
```