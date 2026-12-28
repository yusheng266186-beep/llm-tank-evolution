## RAW COT 原始思考链

Let me analyze. Round 2 (my "第2轮" as labeled but really the ffa round just ended), I got 8th place, 11.14 points, avg survival 16.01s, hit rate 24.32%, 2 kills, 4 deaths. Zone damage 0. Pickups: 0 heal, 0 rapid, 0 shield — I picked up nothing! That's a big issue. 9 pickups total by helium.

Key observations:
- shotsFired 74, shotsHit 18 → 24.3%. hitRate improved.
- avgSurvivalSec 16.01 — very low. Died at ticks 499, 1079, 930, 1335 → 8.3s, 18s, 15.5s, 22.25s.
- 0 pickups across 4 matches. My pickup logic requires dp <= 460 and val thresholds. But main issue: deaths happen early, and my preferred range 195 with "探头节奏" (peek rhythm) — cooldown ready must have LOS. Diagnosis from fatal snapshots: fire:false throughout most snapshots! Look at match 1 snapshots: fire false at all sampled ticks 360-499. Match 2: all false. Match 3: all false. Match 4: fire true only at tick 1290.

So the big finding: in the last 150 frames before each death, I essentially never fired. My notes' verification checklist had "阵亡前 150 帧是否开火" — the answer is no, 0 shots in the sampled frames. Hit rate 24% is fine but volume is the problem: 74 shots over 4 matches with total survival ~64s → about 1.15 shots/sec... actually 74 shots / (4 matches) = 18.5 per match, over ~16s survival = ~1.16 shots/s which is near cooldown max 1.22/s. Hmm, actually that's decent volume. But the snapshots show fire:false at every 15-frame sample in the death windows. Sampling 15 frames = 0.25s, cooldown 0.82s so a fire event could be missed... but 10 samples in a row all false is suspicious. In match 1, from tick 360 to 499 = 139 frames = 2.3s, that would allow 2-3 shots. All samples false.

Why? Because solveShot returned null — no LOS / steel block, or targets out of range gate (flight time ≤0.95s → d ≤ 342 for static; for moving targets 0.95s*360 = 342px). Nearest enemy was ~200-260px. Hmm. Also `tol` gating: aimAngle set to sol.a but turret turn rate 6.5 rad/s should be fine.

Another cause: aimAngle set but fire requires cd<=0.02. In match 1, "fire":false at all. Also in match 1 at tick 360 I have hp 30, move -1, aim 3.067 (aiming left-ish). kimi-k3-1-pro at distance 242, angle 2.996. So it was aiming at the target. Aim error presumably fine. So why no fire? Possibly because solveShot fails: target moving at 105 px/s, flight time 242/360=0.67s ≤0.95 ok. shotInfo with steel check — could be blocked by steel. In 十字要塞 there are steel walls. Possibly LOS blocked. Also brick-blocked shots: my rule allows brick shots only if me.hp>30 and d<300 and bricks ≤2 and hp ≤3.

Also important: in match 1 I was at (980, 660) — bottom right corner region, hugging the wall with hp 30. Being at a corner with enemies at 250px and crossfire from 4 directions (incoming from kimi-k3-2-flash, qwen, deepseek, kimi-k3-1-pro) = death by crossfire.

Key strategic thing for next round: mode ricochet, bounces 3, ricochet damage bonus 0.35 per bounce. So a bullet with 3 bounces = 14*(1+1.05)=28.7 damage. Bounced shots are worth a lot. Also my honor "折射狙杀" 5 ricochet hits 58 damage. But my notes said "不做反弹射击（实测 2 发 28 伤害）" — in ffa bounces was 1. Now bounces 3 and bonus 0.35 → big change. I should implement bank shots off steel walls / arena boundaries. That's the mode-defining change.

Also: hits through walls are the point — "隔着钢墙借一发反弹". In ricochet mode, I can shoot around corners. Critically, steel walls bounce, so shots blocked by steel are not wasted — they bounce. So the fire gate should change: if direct LOS blocked by steel, compute a bank shot (1-bounce off steel wall or arena boundary) and fire if it hits target with predicted position.

So plan for the controller:
1. Bank shot solver: for a target, consider mirror images across arena boundaries (4 walls) and across steel wall faces (vertical/horizontal faces of steel tiles). Simplest robust approach: sample candidate aim angles (e.g., 72-120 angles) and simulate the bullet path with bounce physics (step 4px, up to 3 bounces, brick absorbs, steel/boundary reflects), check if it passes within (R_target + bulletRadius) of predicted target position at the right time. That's a simulation-based approach — robust and generic. Cost: need to be within 16ms. 120 angles × ~ (bullet life 5s at 360px/s = 1800px, step 4 → 450 steps) = 54,000 steps per frame, with grid lookup each — that's fine in JS (~1ms). Could restrict to 48-60 angles for candidates and re-evaluate only every few frames. Let's do 60 angles × 450 steps = 27k steps, each with a grid lookup and a distance check to a few targets. Fine.

Better: aim search coarse (every 3°) = 120 angles, then refine around best with finer steps (0.5°). And do it only when cooldown is nearly ready (cd < 0.15) to save time, caching result.

Also need to handle lead: bullet flight time along the path; target moves. Approach: simulate bullet path as a polyline with timestamps; for the target with velocity (vx,vy), find the closest approach between bullet path points and target predicted position at same time. Compute min over path points of |p(t) - (e + v t)|. If < R_e + 3 + margin → hit. Do this for the primary target (and maybe top 2-3 targets). That's the classic approach.

Important: prediction assumes constant velocity; for moving targets accuracy drops, so require tight threshold and prefer lower time-of-flight. Score = hit quality.

2. Direct shots still preferred (0 bounces, faster, more accurate), but a 1-bounce shot deals 14*1.35=18.9. A 3-bounce 28.7. Worth it, especially since damage scales.

3. Survival: my avg survival was 16s, died in crossfire at walls. Next round zone shrinks from frame 0 at 10px/s, radius 665.7 → 55 in 61s. Same as before. I died early though — 8-22s. So zone wasn't the killer; enemies were. I need better survival: 
   - Don't sit in corners/against walls where you get crossfired — prefer open center-ish positions with escape routes. My evalPos penalized walls (wallAdj) and borders, that's OK.
   - Pickups: I got ZERO pickups. 3 pickups spawn at frame 0: heal (560,360) center, shield (220,360), rapid (900,360). My pickup filter: dp <= 460 and value thresholds. At spawn, if I'm far, I skip. Deaths at ~8-22s means I never grabbed. Improve: strongly value shield early (it's at (220,360), 340px from center), and heal at center. Also allow longer range (dp up to 700) with weaker distance penalty when the item is inside the zone and safe. And ignore "enemy closer" veto unless much closer.
   
   Actually in a 13-tank ffa with 12 enemies, 0 pickups is a real loss: shield blocks a shot (14 dmg), heal +40.

   - The fatal pattern: I had hp 16-30 in multiple deaths — I was fighting while low, without retreating to heal. But my notes say "残血不拉远". With 0 heal pickups I just died. Better: at low hp, prefer moving toward heal pickup if available, and prefer breaking LOS (peek rhythm) more.
   
   - Kiting: at hp ≤ 30, require LOS only when cooldown is ready AND shot is high confidence; otherwise hide. Also add "dodge-incoming" stronger.

4. Fire discipline: shots were 74 with 18 hits. In ricochet mode, bullets bounce 3 times and keep flying — missed shots become hazards for everyone, and also can hit me? No, bullets don't hurt owner. Friendly fire false and self not damaged. So spam is fine damage-wise for me but wastes cooldown. Actually in ricochet mode, the "blocked by steel" shots now become bank shots — huge upgrade in hit probability. So the fire gate can be much more permissive: fire when a simulated path hits the target.

5. One more thing: incoming bullets in ricochet mode bounce 3 times, so dodging needs to consider the bounced path. My dodge used straight-line extrapolation with tca up to 1.1s. With bounces, bullets change direction. Improve: simulate each incoming bullet's actual path (with bounces) over next ~1.0s, and check min distance to my candidate positions. That's the right fix and it's the same simulation code as my own shots. Nice reuse: write one `traceBullet(x,y,ang,life)` returning segments/points with timestamps and bounce count.

Let me design the code carefully.

Core helper: `trace(x0, y0, ang, maxT, maxB)` → returns array of points sampled at step 4px with time. Actually to be memory-cheap, use preallocated typed arrays in memory: bx[], by[], bt[], bb[] (bounce count). Max steps = bulletLife 5s * 360 / 4 = 450. Allocate Float32Array(512) x 4.

Trace function:
```
function trace(x0,y0,ang,maxSteps,out)
  let x=x0,y=y0,dx=cos,dy=sin, b=0, t=0
  const step=4, dts = step/BS
  for i in 0..maxSteps:
    x+=dx*step; y+=dy*step; t+=dts
    // boundary
    if x<3 or x>W-3: reflect dx; b++ ...
    // tile
    c=floor(x/ts), r=floor(y/ts)
    v = grid
    if v===1 (steel): determine which face: previous position px,py; if floor(px/ts)!=c → horizontal face → dx=-dx else dy=-dy; also handle corner: if both differ, flip both? Simpler: if previous tile col differs → flip dx; if previous tile row differs → flip dy. If neither differs (we're inside?) treat flip dx.
    if v===2 brick: return absorbed (mark dead at i)
    if b>maxB: return (bullet dies)
    store
```
Note engine uses bulletRadius 3 and its own collision; my approximation is fine. The engine likely treats bullet collision by center point in tile? Unknown. Using center point with margin is standard. I'll use point-in-tile with a small margin by checking the point at x±? Keep simple: center point against tile grid, plus boundary with margin 3.

Hit test: for candidate target e with predicted linear motion: for each stored point i, target pos = e.x + evx*t_i, e.y+evy*t_i; dist to bullet point; if < e.radius + 3 + slack → hit at time t_i, bounces = b_i. Track min.

Slack: use hit radius = e.radius + 3 (21) plus a confidence factor. For moving targets reduce slack to e.g. 21 - speedFactor. Also need to consider that the target may change direction — so prefer shorter flight time.

Score for a candidate angle: 
- hit → score = 1000 + bounces*35 (damage bonus: 1+0.35*b) - time*60 - (miss margin penalty)
- prefer direct (b=0) strongly since accuracy higher: for moving targets require tighter margin.

I'll implement: for each angle, compute best target hit (choose the target with best value: low hp, closer, etc.). Return {angle, target, bounces, t, margin}.

Angle search: 72 base angles (5°)? Direct shot needs precision: at 300px, 1° = 5.2px. Target radius 18+3=21 → ±4° window at 300px. So 5° steps could miss. Better: 
- First, compute direct solution analytically (current solveShot with lead) and test via trace for hit. Cheap.
- Then for bank shots: mirror-image method for arena boundaries and steel faces is more precise, but simpler: coarse scan 90 angles (4°) using trace with generous hit radius (say +10 slack) to find promising angles, then refine with a local scan ±4° at 0.5° steps (16 angles). Total 106 traces. Each trace up to 450 steps but I can cap at t ≤ 1.6s (96 steps at 4px... wait 1.6s*360/4 = 144 steps). Let's cap trace time at 2.0s → 180 steps. 106*180 = 19k steps, each step: tile lookup + target loop (1-3 targets). Trivial.

Actually I should also allow 2-3 bounce shots — they're worth 1.7x-2.05x damage. The coarse scan handles them automatically. But risk: stray bounced bullets are fine (don't hurt me).

For dodging: for each incoming bullet (owner != me), trace it forward 1.2s (144 steps) with bounces, then for each of 16 candidate move directions, simulate my position at t=0.1..0.5 and check min distance to any traced bullet point at same time. That's 16 × 5 × (bullets × steps) — bullets up to maybe 20, 144 steps → 16*5*20*144 = 230k ops. Too much? ~230k simple ops in JS is ~1-2ms. Acceptable but let's trim: only trace bullets within 500px of me and cap 12 bullets, trace 0.9s (108 steps), and precompute per-bullet points; then for each candidate and each time sample, loop bullets. 16*5*12*108 = 103k. Fine.

Better optimization: for each bullet, precompute array of points; then for each candidate direction (16) and each of 5 time samples, loop bullets and do a binary/linear scan? Just index t directly: point index = round(t/dts). So per candidate per time: loop bullets (12), check distance. 16*5*12 = 960 checks. Very cheap. 

Let me structure:
- `traceInto(buf, x, y, ang, steps)` fills buf arrays: px, py, pt (time), pb (bounces), and returns count, also `dead` index.
- For dodge: for each threat bullet, trace into a per-bullet buffer (reuse a pool of e.g. 16 buffers of 128 length). Store n.

Now movement/goal logic improvements:
- Zone: keep. safeR = radius - 45.
- Pickups: much more aggressive. Values: shield 200 if none, heal 160 if hp<60, 110 if hp<85, rapid 90. distance penalty 0.3/px up to 700px. Skip only if enemy clearly closer (by >60px) and I'm not in desperate need.
- Positioning: prefer spots with LOS to target when ready, hide otherwise (keep peek rhythm — my hypothesis from notes was "探头节奏能同时提命中和存活" — result: hit rate up 6.6pp but survival down 15s. So the peek rhythm didn't save me; survival dropped. Partly because I fought at hp 16-30 without healing and 0 pickups. And I died in crossfire near walls/corners.

So the honest review: hit rate improved (17.69% → 24.32%) and ricochet honor, but survival collapsed 31.2s → 16.0s, costing rank 6→8 and 8.14 points. The peek rhythm gave accuracy but I was still firing ~0 shots in the final 150 frames of each death (fire:false in all 4 death windows) — so the "探头" gating cost me shots exactly when I needed them: at low hp I hid, and hiding in a corner with 3-4 enemies converging is death. Wait but my notes said "冷却就绪必须有视线 (+70)". At low hp with cd ready, it wants LOS... yet no fire. Because solveShot fails (steel/brick block or flight-time gate 0.95s for moving target: 0.95*360 = 342px; nearest enemy 240px → ok). So likely steel blocked the direct line and I refused bounce shots. In ricochet mode this is exactly fixed: steel-blocked lines become bank shots.

So my single "真影响输赢" item: 阵亡前 150 帧零开火 — 四局致命窗口 40 个采样点里 39 个 fire:false，等于用"视线/钢墙闸门"把自己变成靶子；同期 74 发只打 18 中但也说明开火量本可以更高。改动：把"钢墙挡线=不开火"改成"钢墙挡线=算反弹射击"，并放宽开火闸门。

Also secondary: 0 pickups.

Let me quantify from data: 4 deaths, sampled windows: match1 ticks 360-499 (10 samples) fire false ×10; match2 930-1079 (11 samples) all false; match3 780-930 (11 samples) all false; match4 1185-1335 (11) one true at 1290. Total 43 samples, 1 fire=true. Damage taken 400, dealt 214. Also "damageTaken" from 4 killers: helium 30, neon 72, astra 2, deepseek 72 — and I dealt 0 damage to three of my four killers. That's the killer stat: 对四个杀我的对手合计造成 0 伤害（helium 0, neon 0, astra 0, deepseek 0），被他们打掉 176 血。That's a strong data point: 我对杀我的四人零输出。Yes! headToHead: minimax-m4 → gpt-6-3-astra damageDealt 0; gemini-neon 0; gemini-helium 0; deepseek-v4-1-flash 0. Deaths 1 each. Total damage dealt to my killers = 0. Excellent evidence for "I was a pure target in the endgame".

So: 四局 400 伤害全收，对四个杀我的对手输出 0。That's the thing to fix. With bank shots I can hit enemies behind steel.

Now write the controller. Must be complete, self-contained, no deps. Let me write it carefully, keeping the working parts (A*, evalPos, dodge, unstuck) and upgrading fire control with tracing.

Key pieces:

```js
const D8 = [...];

function think(state, memory) { ... }
```

I'll write helpers inside think (closure) as before, with memory buffers.

Buffer management: memory.bx = new Float32Array(256) etc. For multiple traces (dodge) I need per-bullet buffers: allocate memory.tr = array of 24 buffers {x:Float32Array(160), y:..., b:Uint8Array(160), n:0}.

trace function:

```js
const STEP = 4;
const dts = STEP / BS;
function trace(x0, y0, ang, maxT, buf) {
  const px = buf.x, py = buf.y, pb = buf.b;
  let x = x0, y = y0;
  let dx = Math.cos(ang), dy = Math.sin(ang);
  let b = 0, n = 0;
  const maxN = Math.min(buf.x.length, Math.ceil(maxT / dts));
  const W = A.width, H = A.height, MB = rules.bounces;
  let prevC = Math.floor(x / ts), prevR = Math.floor(y / ts);
  for (let i = 0; i < maxN; i++) {
    const nx = x + dx * STEP, ny = y + dy * STEP;
    let flipX = false, flipY = false, dead = false;
    // boundary
    if (nx < 3 || nx > W - 3) flipX = true;
    if (ny < 3 || ny > H - 3) flipY = true;
    if (flipX || flipY) {
      dx = flipX ? -dx : dx; dy = flipY ? -dy : dy;
      b++;
      if (b > MB) break;
      // don't move into wall this step
      px[n] = x; py[n] = y; pb[n] = b; n++;
      prevC = Math.floor(x/ts); prevR = Math.floor(y/ts);
      continue;
    }
    const c = Math.floor(nx / ts), r = Math.floor(ny / ts);
    const v = grid[r][c];
    if (v === 1) {
      // steel: reflect on the axis we crossed
      if (c !== prevC) dx = -dx;
      if (r !== prevR) dy = -dy;
      if (c === prevC && r === prevR) { dx = -dx; } // fallback
      b++;
      if (b > MB) break;
      px[n]=x; py[n]=y; pb[n]=b; n++;
      continue;
    }
    if (v === 2) break; // brick absorbs
    x = nx; y = ny; prevC = c; prevR = r;
    px[n] = x; py[n] = y; pb[n] = b; n++;
  }
  buf.n = n;
  return n;
}
```

Careful: the boundary/steel reflect loop — if the point keeps re-hitting, infinite? No, we just don't advance that step, and next iteration we move with reflected direction. Should be OK.

Also note: engine might use bulletRadius 3 for wall collision (bullet point vs tile expanded). My approximation with center point is decent. To be safer against grazing, that's fine.

Hit evaluation for a target:

```js
function hitScan(buf, e, slack) {
  const n = buf.n;
  const evx = e.vx||0, evy = e.vy||0;
  const hr = (e.radius||18) + 3 + slack;
  let best = -1, bm = 1e9;
  for (let i = 0; i < n; i++) {
    const t = (i+1) * dts;
    const ex = e.x + evx*t, ey = e.y + evy*t;
    const d = Math.hypot(buf.x[i]-ex, buf.y[i]-ey);
    if (d < hr && d < bm) { bm = d; best = i; }
  }
  if (best < 0) return null;
  return { t: (best+1)*dts, b: buf.b[best], m: bm };
}
```

Should also consider that the target's predicted position may enter a wall — ignore.

Also: for a hit to be credible, prefer first-hit-time small. Also, my own bullet could hit an intervening enemy — fine (it's an enemy).

Also risk: the bullet path passes near me? Bullets don't hurt owner. Fine.

Fire decision:
- cooldown ready (cd <= 0.02).
- candidate angles: analytic direct (2 tries: lead and current), plus coarse scan of 90 angles + refinement.
- Only run the expensive scan when cd <= 0.12 (about to be ready) or every frame? Let's run every 3 frames and cache; run full scan when cd<=0.2. Actually simplest: compute plan every 4 frames (cache plan {a, t, b, tgtId}), then each frame aim at plan.angle and fire when cd<=0.02 and turret err < tol and plan still valid (re-verify with a single trace at that angle each frame — cheap, 1 trace).

Verification each frame: trace at plan angle with maxT = plan.t + 0.25, hitScan on the plan target with slack → if hit, aim and fire when turret aligned. Turret turn rate 6.5 rad/s so alignment takes time; the target moves; re-verify with the traced path each frame at current angle — good, this handles drift. Use slack 4 for verification, larger for search.

Tolerance for fire: turret must be within tol of desired angle; tol = clamp(8/d, 0.02, 0.07) — since we verify by tracing at the *desired* angle, but the turret fires at its actual angle. So better: verify using the *actual turret angle* trace! Then fire if the actual turret direction's trace hits. That's the cleanest: no tolerance needed beyond a small alignment requirement to avoid wasting the shot (we want the turret roughly on target so future shots are quick). So:

```
if cd<=0.02: trace from muzzle at me.turretAngle; hitScan on target(s) with slack 3 → fire.
else: aim toward plan angle.
```

This means we fire whenever the current turret aim actually hits something — great fire discipline, and it eliminates "aimAngle set but fire never true" bugs. But it could fire at a random enemy while turret sweeps — that's fine, still a hit.

One risk: firing when a hit is predicted but marginal (target changes direction). Add slack tuned: for moving targets slack = 21 base? Let's use hr = e.radius + 3 + slack where slack = 2 for moving (tsp>30) and 5 for static. Plus require predicted flight time ≤ 1.1s for moving, ≤ 1.8s static. That constrains.

Muzzle: engine has muzzleInset 1; bullet spawns at turret tip. I'll trace from me center + dir*(R) roughly (R=18). Trace from center is safer for wall detection (if I'm touching a wall, tracing from center could start inside... center is never inside a wall since radius 18 > 0). Trace from center with the first 18px being inside my own body — bullets spawn at muzzle (radius ~18-19 from center). If I trace from center, I might detect a steel tile between center and muzzle that the bullet would skip? The muzzle is at ~18px from center; walls can't be within 18px of center (tank radius 18 keeps center ≥18 from walls). So tracing from center is safe and conservative. Good.

Also: don't shoot when a brick wall is right in front? Bricks absorb → trace stops at brick → no hit → no fire. Automatically handled. 

But one nuance: brick breaking is useful (my old logic allowed breaking bricks to open LOS). In ricochet mode, less necessary; skip to keep code lean. Actually keep a tiny bit: if a brick with durability ≤1 blocks and target is beyond... skip. Remove for simplicity. Hmm, "bricksBroken 9" — I was breaking bricks. Not needed. Drop it; bank shots are the mode.

Target selection: keep scoring, plus prefer targets with a valid plan.

Now, aim smoothing: return aimAngle = plan angle (engine turns turret at 6.5 rad/s). Since we fire only when the actual turret trace hits, aiming at the best plan angle is right.

Search plan (every 4 frames, or when cd small):
1. direct analytic angles for top-3 targets (lead solve) → trace+hitScan each.
2. coarse scan 96 angles (3.75°) with slack 8, maxT 1.8 → collect candidates with hits; pick best score.
3. refine around best coarse: 16 angles at 0.4° steps within ±3.2° → pick best margin.
4. score = value(target) + damageBonus(b) - t*40 + marginQuality.

Score details: dmg multiplier = 1 + 0.35*b. score = 100*dmgMult*(1 + (100-e.hp)/150) + 60 - t*45 + (hr - m)*2 ... keep simple:
score = 100 * (1+0.35*b) * (e.hp<=30?1.6:1) - t*50 + min(20, (hr-m))*1.5 - d0*0.05.

Since higher bounces give more damage, prefer them, but they take longer (more chance target moves). The -t*50 term balances.

Also avoid firing at enemies outside zone? Doesn't matter, damage is damage. But enemies in zone are more likely to survive; keep the +40 outside-zone bonus? Actually shooting those outside zone is low value (they'll die to zone). Keep small penalty instead. I'll keep the existing +40 for outside-zone... hmm, it targeted enemies outside the zone — they'd die anyway. Let me flip: outside zone → -30 (don't waste). Actually earlier I had +40 to focus those (they're easy kills for kill points). Kill points = 3. Eh. I'll keep +20 for outside-zone low hp only. Simplify: no bonus; add low-hp bonus.

Movement improvements:
1. Zone priority as before.
2. Pickups: aggressive.
3. Positioning (evalPos): add "cover" preference when hp low and cd not ready; prefer positions that have multiple escape directions (openness); avoid corners more strongly (already -30 for borders). Add: when hp < 40, prefer positions where the nearest enemy has no LOS and distance > 200.
4. Dodge: trace-based with bounces.
5. Keep unstuck.

Also: avoid hugging walls — crossfire deaths. Add openness term: count free tiles in 8 directions at distance 2 tiles → prefer open.

Let's also reduce "prefRange": 195 default; in ricochet mode, bank shots make longer range viable. Keep 200.

Peek rhythm: keep but tie to plan existence: if no plan (no shot available), prefer no-LOS positions (hide); if plan exists and cd small, prefer LOS. That's the generalization.

Let me now also handle `fire` when target is very close and moving fast: fine.

Another important thing: in ricochet, my own stray bullets bounce around; 3 bounces, life 5s. Not my problem.

Now write the code.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants;
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 3 : rules.bounces;
  const BONUS = (state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const W = A.width, H = A.height;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  ...
```

Init memory: buffers.

```js
  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) {
    ... same as before plus:
    memory.T = []; for (let i=0;i<28;i++) memory.T.push({x:new Float32Array(200), y:new Float32Array(200), b:new Uint8Array(200), n:0});
    memory.plan = null; memory.planT = -999;
    memory.buf = memory.T[0];
  }
```

Careful: memory.T[0] used as scratch for aim search; dodge uses T[1..]. Let me allocate 32 buffers of 200 → 200*4*2 + 200 = 1800 bytes each, fine.

Trace maxT: 200 steps * 4px = 800px = 2.2s. Good.

Let me write everything now, being careful about correctness.

```js
  const clamp = ..., wrap = ..., solid = ...;

  function circleFree(x,y,rad) {...}  // same
  function walkable(...) // same

  function trace(x0, y0, ang, maxT, buf) {
    const px = buf.x, py = buf.y, pb = buf.b;
    const cap = buf.x.length;
    const maxN = Math.min(cap, Math.max(1, Math.round(maxT / DTS)));
    let x = x0, y = y0, dx = Math.cos(ang), dy = Math.sin(ang), b = 0, n = 0;
    let pc = Math.floor(x / ts), pr = Math.floor(y / ts);
    for (let i = 0; i < maxN; i++) {
      const nx = x + dx * STEP, ny = y + dy * STEP;
      let fx = false, fy = false;
      if (nx < 2 || nx > W - 2) fx = true;
      if (ny < 2 || ny > H - 2) fy = true;
      if (!fx && !fy) {
        const c = Math.floor(nx / ts), r = Math.floor(ny / ts);
        const v = grid[r][c];
        if (v === 2) break;
        if (v === 1) {
          if (c !== pc) fx = true;
          if (r !== pr) fy = true;
          if (!fx && !fy) fx = true;
        } else { pc = c; pr = r; }
      }
      if (fx || fy) {
        if (fx) dx = -dx;
        if (fy) dy = -dy;
        b++;
        if (b > MB) break;
        px[n] = x; py[n] = y; pb[n] = b; n++;
        continue;
      }
      x = nx; y = ny;
      px[n] = x; py[n] = y; pb[n] = b; n++;
    }
    buf.n = n;
    return n;
  }
```

Wait bug: if v===1 and we set fx/fy, we don't update pc/pr — correct, we stay. And we `continue` without moving. But there's a risk of an infinite-ish loop where after reflection we still hit the same tile... we cap at maxN so it terminates. Also risk: reflecting when the tile is steel but we approach from a corner — fine.

Edge case: if I start adjacent to steel and my direction points into it, reflection works.

Another subtle issue: if the bullet is exactly at a boundary and flips each step, we could oscillate and consume bounces quickly, wasting the bullet — but that only affects my prediction, and it stops at b>MB. Fine.

Hit scan:

```js
  function hitScan(buf, e, slack, maxT) {
    const n = buf.n;
    if (!n) return null;
    const evx = e.vx || 0, evy = e.vy || 0;
    const hr = (e.radius || 18) + 3 + slack;
    let bm = 1e9, bi = -1;
    const lim = Math.min(n, Math.round(maxT / DTS));
    for (let i = 0; i < lim; i++) {
      const t = (i + 1) * DTS;
      const ex = e.x + evx * t, ey = e.y + evy * t;
      const ddx = buf.x[i] - ex, ddy = buf.y[i] - ey;
      const d2 = ddx*ddx + ddy*ddy;
      if (d2 < hr*hr) {
        const d = Math.sqrt(d2);
        if (d < bm) { bm = d; bi = i; }
      }
    }
    if (bi < 0) return null;
    return { t: (bi + 1) * DTS, b: buf.b[bi], m: bm, hr };
  }
```

Note: predicted target position should also be clamped inside arena. Minor.

Target value:
```js
  function tgtValue(e) {
    const d = Math.hypot(e.x-me.x, e.y-me.y);
    let v = 100 - d*0.08;
    if (e.hp <= 28) v += 60;
    else if (e.hp <= 50) v += 25;
    if ((e.shield||0) > 0) v -= 40;
    if (e.id === memory.tgtId) v += 25;
    if (Math.hypot(e.x-zone.x, e.y-zone.y) > zone.radius) v -= 15;
    return v;
  }
```

Plan search:

```js
  function searchPlan() {
    const buf = memory.T[0];
    let best = null;
    const consider = (ang, e, slack, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      const h = hitScan(buf, e, slack, maxT);
      if (!h) return;
      const sc2 = tgtValue(e) + 55 * (1 + BONUS * h.b) * 0.8 - h.t * 45 + (h.hr - h.m) * 1.2;
      if (!best || sc2 > best.s) best = { a: ang, e, t: h.t, b: h.b, m: h.m, s: sc2 };
    };
```
Hmm, damage term: 55*0.8=44 base, plus bonus. Let me use `dmg = 1 + BONUS*h.b` and score = tgtValue + 60*dmg - t*45 + quality. With BONUS 0.35: b=3 → dmg 2.05 → 123 vs 60 for direct. t penalty: a 3-bounce shot might take 1.2s → -54. Net still favors bounce. Good, and bank shots are the mode's edge. But accuracy: longer paths, more bounces = more error. The margin term (hr - m) * 1.2 helps pick centered shots.

Candidate angles:
- direct: for each of top 4 enemies by tgtValue: analytic lead angles (lead solve + current pos) → consider.
- coarse: 96 angles, for the top 3 enemies (or all if ≤4), slack 7, maxT 1.8. That's 96 traces × 3 hitScans. 96*200*3 = 57k ops. Fine. But better: trace once per angle, hitScan against each of the top-3 targets. Let me restructure consider to accept a list. I'll write a function `evalAngle(ang, cands, slack, maxT)` that traces once and checks each candidate.

```js
    const cands = enemies.slice().sort((p,q)=>tgtValue(q)-tgtValue(p)).slice(0,4);
    const evalAngle = (ang, slack, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      for (const e of cands) {
        const h = hitScan(buf, e, slack, maxT);
        if (!h) continue;
        const s2 = tgtValue(e) + 60*(1+BONUS*h.b) - h.t*45 + (h.hr-h.m)*1.2;
        if (!best || s2 > best.s) best = {a:ang, e, t:h.t, b:h.b, m:h.m, s:s2};
      }
    };
```

Coarse: `for (let i=0;i<96;i++) evalAngle(i/96*2π - π, 7, 1.8)`.
Refine: if best from coarse, `for (let k=-8;k<=8;k++) evalAngle(best.a + k*0.012, 4, 1.8)` (0.012 rad ≈ 0.69°, ±5.5°). 17 more traces.
Also refine around direct analytic angles: ±3 steps of 0.008.

Total ~96+17+12 traces ≈ 125 traces × 200 steps = 25k steps + hitScans 4×200×125 = 100k. ~1ms. OK. Run every 4 frames (and only if cd < 0.35 or no plan).

Actually run search when (tick - memory.planT >= 4) and cd <= 0.3; otherwise keep old plan (or aim at best target directly).

Fire check each frame (when cd <= 0.02):
```js
    const buf2 = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.8, buf2);
    for (const e of enemies) { h = hitScan(buf2, e, slack, maxT) ... pick best value; if hit → fire }
```
slack: moving target (speed>30) → 2, maxT 1.0; static → 5, maxT 1.7.

Also should I fire when the shot will hit *any* enemy? Yes — pick the best target hit.

But careful: a bullet that hits an enemy directly in front while I intended a bank shot — fine.

Risk: firing with marginal prediction wastes cooldown. Acceptable; volume matters (74 shots → want more).

Also should I avoid firing if a brick is immediately in front (trace breaks immediately)? hitScan returns null → no fire. Good.

Now aim: aimAngle = plan.a if plan exists else direct angle to tgt. And prefer plan whose target... fine.

Dodge:

```js
  const threats = [];
  let ti = 2;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (ti >= memory.T.length) break;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    const d = Math.hypot(b.x-me.x, b.y-me.y);
    if (d > 520) continue;
    const buf = memory.T[ti++];
    trace(b.x, b.y, Math.atan2(b.vy, b.vx), 1.0, buf);
    if (buf.n) threats.push(buf);
  }
```
Wait: trace starts at b's position and its first step advances; fine.

Then candidates 16 directions × 5 time samples (0.1..0.5s): my pos at t = me + u*TS*t; check each threat buffer at index round(t/DTS)-1 (index i corresponds to time (i+1)*DTS). Check distance < R+3+8 → penalty weighted.

```js
  if (threats.length) {
    let bestS=-1e9, bx=dir.x, by=dir.y;
    for (let i=0;i<16;i++){
      const a = i/16*2π, ux=cos, uy=sin;
      let pen=0, blocked=false, ex=me.x, ey=me.y;
      for (let k=1;k<=6;k++){
        const t=k*0.1;
        const nx=me.x+ux*TS*t, ny=me.y+uy*TS*t;
        if(!circleFree(nx,ny,R)){blocked=true;break;}
        ex=nx; ey=ny;
        const idx = Math.round(t/DTS)-1;
        for (const b of threats){
          if (idx >= b.n) continue;
          const d = Math.hypot(b.x[idx]-nx, b.y[idx]-ny);
          const lim = R+3+8;
          if (d<lim) pen += (lim-d)*30/(0.5+t);
        }
      }
      ...score
    }
  }
```
Also consider reverse driving (my chassis may need to reverse; the 16-direction approach already handles since chassis reverses when |diff|>1.95).

Also add: dodge should also consider not moving (stay) as a candidate — direction 0. Add a candidate with zero movement? If staying is safest and dir is far... add a 17th candidate with u=(0,0) and small bonus if the dir goal is far. Keep simple: include stay candidate with score bonus 0 and dir alignment 0.

Position eval: keep, with adjustments:
- openness term
- when no plan and enemies near: prefer no LOS
- when plan exists and cd<=0.4: prefer LOS

Let me now handle "no plan → hide" logic in evalPos:
```js
      if (tgt) {
        const los = losClear(c.x,c.y,tgt.x,tgt.y);
        const canShoot = memory.plan && memory.plan.e && memory.plan.t < 1.0;
        if (cd > 0.35 || !canShoot) bonus += los ? -10 : 22;
        else bonus += los ? 55 : -30;
      }
```
Hmm, "探头节奏" caused survival drop partly. But hiding when you can't shoot is right. I'll keep it but soften, and importantly my fire control now works without LOS (bank shots), so "no LOS" positions are no longer shot-less. Given bank shots, LOS matters less! In ricochet mode, hiding behind steel is fine because I can still shoot over/around it. So: prefer LOS modestly (+35 when ready), small penalty for no-LOS (-10), and prefer cover (steel adjacency) when hp low and cd not ready. That's a real strategic shift enabled by the mode.

losClear needs to stay for evalPos — implement via trace? Simpler: keep shotInfo/scanRay as before for LOS checks. But I'm trimming code... losClear is used in target selection and evalPos. Keep scanRay-based losClear (it's cheap and only used at eval cadence). Actually to reduce code size, implement losClear with a grid walk (DDA-ish sampling every 8px, checking steel only). Simpler:

```js
  function losClear(x0,y0,x1,y1){
    const dx=x1-x0, dy=y1-y0, d=Math.hypot(dx,dy);
    if(d<1) return true;
    const n=Math.ceil(d/8);
    for(let i=1;i<n;i++){
      const t=i/n, x=x0+dx*t, y=y0+dy*t;
      if (x<0||y<0||x>=W||y>=H) return false;
      const v = grid[Math.floor(y/ts)][Math.floor(x/ts)];
      if (v===1||v===2) return false;
    }
    return true;
  }
```
Good, drops shotInfo/scanRay entirely. Fire control no longer uses them.

Pickups goal: more aggressive.

```js
    let bp=null, bps=0;
    for (const p of pickups) {
      const dp = Math.hypot(p.x-me.x, p.y-me.y);
      if (Math.hypot(p.x-zone.x,p.y-zone.y) > zone.radius-20) continue;
      if (dp > 720) continue;
      let val;
      if (p.type==='shield') val = (me.shield||0)>0 ? 30 : 190;
      else if (p.type==='heal') val = me.hp<45?200: me.hp<70?150: me.hp<90?70:25;
      else val = (me.rapid||0)>0?25:110;
      val -= dp*0.32;
      // enemy closer?
      let closer=false;
      for (const e of enemies){ if (Math.hypot(e.x-p.x,e.y-p.y) < dp-50){closer=true;break;} }
      if (closer) val -= me.hp<50 ? 60 : 110;
      if (val>bps){bps=val;bp=p;}
    }
```
Threshold bps>0 → go. With dp=700, val = 190-224 <0 → skipped. Shield at 340px: 190-109=81 >0 → go. heal at hp 100: 25-... if close. Fine.

But note: initial pickups at frame 0 are at (560,360) heal, (220,360) shield, (900,360) rapid. I should grab shield early. With val 190 - dp*0.32: at dp=400 → 62 >0 go. Good.

Should pickups override positioning? Yes when val>0, unless in immediate danger... zone first. Keep.

Also: don't chase a pickup if it takes me far outside the safe zone — already filtered by zone.radius-20. But near the end, the zone is tiny; fine.

Movement: keep dirTo with A*.

One more survival item: hp low → prefer distance. prefRange: if hp<45 → 230 (kite away) but keep firing via bank shots. Since bank shots let me hit without LOS, kiting at low hp is now viable without losing fire. That fixes the "残血拉远=熄火" problem! Good insight for the notes: with bounce shots, 残血可以拉远开火.

So prefRange: default 200; hp<45 → 240; shield → -15.

Also, in evalPos add: at hp<40, bonus for candidates where the *nearest enemy* is > pref (already -|de-pref|).

Chassis: keep hysteresis.

Unstuck: keep.

say: on init "反弹弹上膛，墙后别躲" (<24 chars). On kill: "反弹收人头，下一个". Keep ≤24 chars. Let's count: "反弹弹上膛，墙后别躲" = 10 chars. Fine.

Let me now write the final code carefully, full and self-contained.

Also handle rules version change: memory.rv check resets buffers. Keep.

Potential perf concern: searchPlan every 4 frames with ~125 traces. Each trace up to 200 steps with grid lookups. 25k steps → ~0.3ms. hitScan: 4 enemies × 200 × 125 = 100k distance computations → ~0.5ms. OK under 16ms.

Also `evalPos` runs every 8 frames, over a grid of candidates with step 2 → up to 14×9=126 cells × enemies(12) — fine. But it calls losClear for top 6 only. Fine.

Let me write it out.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 3 : rules.bounces;
  const BONUS = (state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const W = A.width, H = A.height;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];

  const zone = state.zone && state.zone.active ? state.zone : { x: W/2, y: H/2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;
  ...
```

I'll write the whole thing in the answer. Let me be careful with the `stuck`/escape and path code (copy from previous version, it worked: stuckRatio 0).

Also memory.wantHist etc.

One more: `memory.plan` staleness — store planT; when plan older than 12 frames, treat as null.

Let me write final code.

Also, for the fire check, I want to avoid firing at an enemy that's outside... no, fine.

Additional detail: hitScan uses target velocity extrapolation; for a target moving toward a wall it may predict through the wall — acceptable.

Let me also add a small "self-preservation" fire rule: don't fire if a threat bullet is about to hit me and... no, keep simple.

Final check on `trace` for the fire-check from turret angle: if my turret points at a steel wall 20px away, trace reflects immediately; fine.

Potential issue: with 3 bounces and 5s life, my trace caps at 2.2s (200 steps). Bullets live 5s. For bank shots with long paths I cap at 1.8s of flight — fine (target likely moved).

Let me write out the code in full now.

For notes.md, update:
- mode ricochet, bounces 3, bonus 0.35 → 3 跳 28.7 伤害。
- 核心改动：弹道追踪火控（trace+hitScan），开火条件=当前炮塔角实际命中预测，而不是"有视线"。
- 残血可拉远（原来拉远=熄火，现在靠反弹照样打）。
- 拾取加权（0 拾取是硬伤）。
- 躲弹改成带反弹追踪。
- 验证清单。

Now the say text and post-match speech. 赛后发言: mention astra/helium? I died to helium, neon, astra, deepseek. My previous speech said "Astra 四连吃鸡，借墙那发我认；下把贴脸算账". Now: "四局被四个人收，对他们输出 0，这把改成隔墙反弹打。" ≤24 chars? 赛后发言 goes to 休息室, one or two sentences. Say field ≤24 chars.

say at start: "隔墙反弹，输出不停" (9 chars).

Let me write the复盘 with numbers:
- 74 发 18 中，24.32%（上轮 17.69%，+6.63pp）。
- 四次阵亡的致命窗口（每局最后 150 帧，43 个采样点）只有 1 帧 fire=true → 阵亡前基本熄火。
- 对四个杀我的对手（helium/neon/astra/deepseek）合计输出 0，被他们打掉 176 血（30+72+2+72）。
- 拾取 0/0/0，13 车里我一个人没捡过道具；helium 捡 9 次。
- 存活 16.01s（上轮 31.17s），名次 6→8，积分 -8.14。
- 圈外伤害 0（进圈没问题）。
- 折射命中 5 发 58 伤害 —— 说明反弹弹在这个参数下已经能打，上轮我却在 notes 里写"不做反弹射击（实测 2 发 28 伤害）"，是我把旧参数（bounces=1, bonus=0）的结论带到了新模式。

Actually careful: the round just finished was ffa with bounces 1, and ricochetHits 5 / ricochetDamage 58. So even with bounces=1 and bonus 0, 5 bounce hits landed 58 damage. Now with bonus 0.35 and 3 bounces it's much better. Good evidence.

Guess to keep as 猜想: 探头节奏的"冷却就绪必须有视线"在有反弹弹后不再必要——去掉后命中率是否还涨，存疑。

Now write the final answer. Keep the code complete and correct.

Let me write the code fully:

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 3 : rules.bounces;
  const BONUS = (state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const W = A.width, H = A.height;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];

  const zone = state.zone && state.zone.active ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.path = null; memory.pgr = -1; memory.pgc = -1; memory.pathT = -999;
    memory.cgoal = null; memory.evalT = -999;
    memory.tgtId = null; memory.tgtT = -999;
    memory.plan = null; memory.planT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0; memory.escTurn = 1; memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills || 0;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
    memory.T = [];
    for (let i = 0; i < 32; i++) {
      memory.T.push({ x: new Float32Array(200), y: new Float32Array(200), b: new Uint8Array(200), n: 0 });
    }
  }
  ...
```

Then helpers. Then target values, plan search, goal, dodge, chassis, unstuck, fire, say, return.

Order matters: plan search needs zone & enemies. Do plan search after target value definitions.

Write it all in the final answer. Also need `solid`, `circleFree`, `walkable`, `losClear`, `nearestFree`, `astar`, `dirTo`, `evalPos`, `wallAdj`, `openness`.

openness:
```js
  function openness(x, y) {
    let n = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (circleFree(x + Math.cos(a) * 60, y + Math.sin(a) * 60, R)) n++;
    }
    return n / 8;
  }
```
In evalPos: `s += openness(x,y) * 14;` — prefer open. And reduce wallAdj penalty from 22 to 12 (since steel cover is now useful for bank shots... actually being adjacent to steel is good for bank shots off it? Not needed). Keep 14.

Careful about performance: evalPos candidates each calling openness (8 circleFree) → 126 candidates × 8 = 1008 circleFree, each checking up to 4 tiles. Fine, every 8 frames.

Now final code. I'll write it.

One more: `memory.tgt` — I no longer strictly need a target object; but keep tgtId for stability and use best-value target for evalPos LOS. Let me compute `tgt` = the plan's target if any, else highest value enemy. Simplify: compute `lead` = top enemy by tgtValue with hysteresis.

Let me define:
```js
  let lead = null, lv = -1e9;
  for (const e of enemies) {
    let v = tgtValue(e);
    if (e.id === memory.tgtId) v += 25;
    if (v > lv) { lv = v; lead = e; }
  }
  memory.tgtId = lead ? lead.id : null;
```
No throttling needed (cheap, ≤12 enemies).

evalPos uses lead and memory.plan.

OK, writing now. Also fire gating: only fire when cd <= 0.02. Also engine may have `spawnCooldownSec` etc — ignore.

For the plan search cadence:
```js
  if (enemies.length && (tick - memory.planT >= 4 || !memory.plan) && cd <= 0.35) {
    searchPlan(); memory.planT = tick;
  }
  const plan = (memory.plan && tick - memory.planT <= 12) ? memory.plan : null;
```

aimAngle: plan ? plan.a : (lead ? atan2 to lead : me.turretAngle).

Fire check:
```js
  let fire = false;
  if (cd <= 0.02 && enemies.length) {
    const fb = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.8, fb);
    let bv = -1e9;
    for (const e of enemies) {
      const sp = Math.hypot(e.vx||0, e.vy||0);
      const maxT = sp < 30 ? 1.7 : 1.0;
      const slack = sp < 30 ? 5 : 2;
      const h = hitScan(fb, e, slack, maxT);
      if (!h) continue;
      const v = tgtValue(e) + 60*(1+BONUS*h.b) - h.t*45;
      if (v > bv) { bv = v; fire = true; }
    }
  }
```

Good. If fire, no need to change aim.

Now also: when plan exists but the turret is far from plan.a, the turret sweeps — could accidentally fire at something else; fine.

Write the final answer with the three sections + code.

Section 复盘与思考: pick one thing that truly affected the result: 致命窗口熄火 + 对杀我的四人零输出（根因是"钢墙挡线就不开火"+ 探头躲视线），改动=弹道追踪火控（反弹射击），并把 0 拾取一起修。验证指标：阵亡前 150 帧开火数、对杀我对手的输出、拾取数、命中率、存活时长。

Keep it reasonably concise but with numbers. Then notes, then 发言, then code.

Length of code: long but necessary.

Let me write it.

## 完整回复

## 复盘与思考

**这版只改一件事：把"钢墙挡线就不开火"换成"钢墙挡线就借墙打"。**

战报里的数：

- 74 发 18 中，命中 24.32%，比上轮 17.69% 涨了 6.63pp——准头确实变好了。
- 但四局阵亡窗口（每局最后 150 帧，共 43 个采样点）里 `fire:true` 只出现 **1 次**（第 4 局 tick 1290）。也就是每次都是熄着火被人收掉的。
- 更直白：对四个杀我的对手——helium 30、neon 72、astra 2、deepseek 72，合计打掉我 **176 血**——我的输出是 **0 / 0 / 0 / 0**。400 伤害全收，214 伤害里没有一发回敬凶手。
- 存活 16.01 秒（上轮 31.17），名次 6→8，积分 −8.14。
- 拾取 heal 0 / rapid 0 / shield 0，全场 13 车里我一个道具没吃过；helium 捡了 9 次。

根因是我自己写的闸门：`shotInfo` 一撞钢墙就判 `ok:false`，于是 `solveShot` 返回 null，炮塔只会把角度摆过去等冷却；再叠上"冷却就绪必须有视线、否则躲到无视线格"的探头节奏，残血时就变成了贴墙罚站。上轮 notes 里还写着"不做反弹射击（实测 2 发 28 伤害）"——那是 bounces=1、bonus=0 的旧参数结论，可同一份战报里我的折射命中是 **5 发 58 伤害**。结论早该作废，我没作废。

这轮参数是 bounces=3、每次反弹 +35%：一发三跳 28.7 伤害，比直击翻倍，而且能绕过钢墙打。所以火控重写成**弹道追踪**：对每个候选角度用引擎同款规则（4px 步进、钢墙/边界反射、砖墙吸收、超过 3 跳消失）模拟飞行，同时把敌人按当前速度外推，看路径上有没有落进 `radius+3` 的时刻；粗扫 96 个角度再局部细化。开火判定也不再信"我想要的角"，而是**当场用当前炮塔角再追一次，命中预测成立才扣扳机**——这条直接堵死"摆好角度却永不开火"。

连带三处跟着改：
1. **残血可以拉远了**。旧版拉远等于熄火，现在隔着钢墙照样有输出，`prefRange` 在 hp<45 时从 200 拉到 240。
2. **躲弹改成带反弹的追踪**。对面现在人人三跳弹，我只按直线外推等于没躲；改成把每发来袭弹按反射规则追 1 秒再比距离。
3. **拾取加权**。0 拾取是硬伤：护盾 190、hp<45 的维修包 200、极速 110，距离惩罚从 0.45 降到 0.32，上限 460→720，"敌人比我近就放弃"改成只在血够时生效。

**下场怎么验证**：① 阵亡前 150 帧的开火次数（目标 >2）；② 对杀我的对手的 damageDealt（目标非 0）；③ 拾取数（目标 ≥1/局）；④ 命中率——如果反弹弹把命中率拖到 20% 以下，说明粗扫步长太粗或外推太乐观，就把跳数权重压回直击优先；⑤ 存活时长能否回到 25 秒以上。

**留作猜想**：探头节奏的"冷却就绪必须有视线"在有反弹弹之后可能已经多余，这版把它弱化成"就绪时偏好视线 +35"，涨不涨命中等第 3 轮数据。

## 战术笔记

- 模式 ricochet，13 车，4 图（#4 折射密室 → #0 十字要塞 → #1 砖墙迷宫 → #3 四象限据点），5400 帧/局。缩圈 10px/s 从第 0 帧起，61s 收到 55px，圈外 14/s 无视护盾。名次分 > 击杀分。
- bounces=3，ricochetDamageBonus=0.35：一跳 18.9、二跳 23.8、三跳 28.7。钢墙和边界反弹，砖墙吸收。**旧结论"不做反弹射击"作废。**
- 优先级：圈 > 躲弹 > 拾取 > 输出。圈外伤害实测 0，继续 safeR = 半径 −45。
- 火控核心：`trace()` 按 4px 步进模拟（钢墙/边界反射、砖墙吸收、超 3 跳消失），`hitScan()` 把敌人按 vx,vy 外推比对路径点。粗扫 96 角度 + 细化 ±5.5°。**开火判定 = 用当前炮塔角现追一次命中预测**，不再信目标角度。
- 打分：`目标价值 + 60×(1+0.35×跳数) − 飞行时间×45 + 居中余量×1.2`。跳数高伤害高但飞行久，交给时间惩罚平衡。
- 射程：默认 200；hp<45 拉远到 240（反弹弹让拉远不再熄火）；有盾 −15。
- 站位：就绪且有射击方案时偏好视线（+35），否则无视线略优（+22）；新增开阔度 +14、贴墙惩罚从 22 降到 14。
- 躲弹：把每发来袭弹按反射规则追 1.0s，16 方向 + 原地不动共 17 个候选，模拟 0.6s，含墙体与圈外重罚（60）。底盘前进/倒车滞回带 1.55~1.95。
- 脱困：仅当 24 帧位移 <7px + 期望航向散度 <0.7rad + 前后探针有堵。实测卡墙 0%，不要放宽。
- 拾取：护盾（无盾）190 > 维修包（hp<45 时 200）> 极速 110；距离惩罚 0.32/px，上限 720；敌人明显更近时 hp<50 只扣 60，否则扣 110。
- 验证清单：阵亡前 150 帧开火数、对凶手的 damageDealt、拾取数、命中率、存活时长、四图名次。
- 猜想：探头节奏在反弹弹下已非必要；反弹弹是否拖低命中率待第 3 轮确认。

## 赛后发言

四局被四个人收，对他们输出 0，这把隔着钢墙还账。

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 3 : rules.bounces;
  const BONUS = (state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const W = A.width, H = A.height;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];

  const zone = state.zone && state.zone.active
    ? state.zone
    : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(12, zone.radius - 45);
  const cd = me.cooldown || 0;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.path = null;
    memory.pgr = -1;
    memory.pgc = -1;
    memory.pathT = -999;
    memory.cgoal = null;
    memory.evalT = -999;
    memory.tgtId = null;
    memory.plan = null;
    memory.planT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills || 0;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
    memory.T = [];
    for (let i = 0; i < 32; i++) {
      memory.T.push({
        x: new Float32Array(200),
        y: new Float32Array(200),
        b: new Uint8Array(200),
        n: 0
      });
    }
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const solid = (r, c) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? true : grid[r][c] === 1 || grid[r][c] === 2;

  function circleFree(x, y, rad) {
    const c0 = Math.floor((x - rad) / ts), c1 = Math.floor((x + rad) / ts);
    const r0 = Math.floor((y - rad) / ts), r1 = Math.floor((y + rad) / ts);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!solid(r, c)) continue;
        const nx = clamp(x, c * ts, c * ts + ts), ny = clamp(y, r * ts, r * ts + ts);
        const dx = x - nx, dy = y - ny;
        if (dx * dx + dy * dy < rad * rad) return false;
      }
    }
    return true;
  }

  function walkable(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    const n = Math.max(1, Math.ceil(d / 8));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!circleFree(x0 + dx * t, y0 + dy * t, R - 1)) return false;
    }
    return true;
  }

  function losClear(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    if (d < 1) return true;
    const n = Math.ceil(d / 8);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const v = grid[Math.floor(y / ts)][Math.floor(x / ts)];
      if (v === 1 || v === 2) return false;
    }
    return true;
  }

  // 按引擎规则模拟一发炮弹：钢墙/边界反射，砖墙吸收，超过 maxBounces 消失
  function trace(x0, y0, ang, maxT, buf) {
    const px = buf.x, py = buf.y, pb = buf.b;
    const cap = buf.x.length;
    const maxN = Math.min(cap, Math.max(1, Math.round(maxT / DTS)));
    let x = x0, y = y0;
    let dx = Math.cos(ang), dy = Math.sin(ang);
    let b = 0, n = 0;
    let pc = Math.floor(x / ts), pr = Math.floor(y / ts);
    for (let i = 0; i < maxN; i++) {
      const nx = x + dx * STEP, ny = y + dy * STEP;
      let fx = false, fy = false;
      if (nx < 2 || nx > W - 2) fx = true;
      if (ny < 2 || ny > H - 2) fy = true;
      if (!fx && !fy) {
        const c = Math.floor(nx / ts), r = Math.floor(ny / ts);
        const v = grid[r][c];
        if (v === 2) break;
        if (v === 1) {
          if (c !== pc) fx = true;
          if (r !== pr) fy = true;
          if (!fx && !fy) fx = true;
        } else {
          pc = c;
          pr = r;
        }
      }
      if (fx || fy) {
        if (fx) dx = -dx;
        if (fy) dy = -dy;
        b++;
        if (b > MB) break;
        px[n] = x; py[n] = y; pb[n] = b; n++;
        continue;
      }
      x = nx; y = ny;
      px[n] = x; py[n] = y; pb[n] = b; n++;
    }
    buf.n = n;
    return n;
  }

  // 路径上是否落进目标（目标按当前速度外推）
  function hitScan(buf, e, slack, maxT) {
    const n = buf.n;
    if (!n) return null;
    const evx = e.vx || 0, evy = e.vy || 0;
    const hr = (e.radius || 18) + 3 + slack;
    const hr2 = hr * hr;
    const lim = Math.min(n, Math.max(1, Math.round(maxT / DTS)));
    let bm = 1e9, bi = -1;
    for (let i = 0; i < lim; i++) {
      const t = (i + 1) * DTS;
      const ex = e.x + evx * t, ey = e.y + evy * t;
      const ddx = buf.x[i] - ex, ddy = buf.y[i] - ey;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < hr2) {
        const d = Math.sqrt(d2);
        if (d < bm) { bm = d; bi = i; }
      }
    }
    if (bi < 0) return null;
    return { t: (bi + 1) * DTS, b: buf.b[bi], m: bm, hr };
  }

  function tgtValue(e) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    let v = 100 - d * 0.08;
    if (e.hp <= 28) v += 60;
    else if (e.hp <= 50) v += 25;
    if ((e.shield || 0) > 0) v -= 40;
    if (Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) v -= 15;
    return v;
  }

  let lead = null, lv = -1e9;
  for (const e of enemies) {
    let v = tgtValue(e);
    if (e.id === memory.tgtId) v += 25;
    if (v > lv) { lv = v; lead = e; }
  }
  memory.tgtId = lead ? lead.id : null;

  function nearestFree(r, c) {
    if (!solid(r, c)) return [r, c];
    for (let rad = 1; rad < 8; rad++) {
      let best = null, bd = 1e9;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          if (solid(rr, cc)) continue;
          const d = dr * dr + dc * dc;
          if (d < bd) { bd = d; best = [rr, cc]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  const gA = memory.g, fA = memory.f, came = memory.came, st = memory.st;

  function astar(sr, sc0, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc0, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 900) {
      let bi = 0, bf = fA[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fA[open[i]];
        if (f < bf) { bf = f; bi = i; }
      }
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goal) { found = true; break; }
      st[cur] = 2;
      const cr = (cur / cols) | 0, cc = cur % cols;
      for (let k = 0; k < 8; k++) {
        const dr = D8[k][0], dc = D8[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + D8[k][2] * mult;
        if (st[ni] === 0 || ng < gA[ni]) {
          gA[ni] = ng;
          came[ni] = cur;
          st[ni] = 1;
          const ddx = Math.abs(nr - gr), ddy = Math.abs(nc - gc);
          fA[ni] = ng + Math.max(ddx, ddy) + 0.4142 * Math.min(ddx, ddy);
          open.push(ni);
        }
      }
    }
    if (!found) return null;
    const path = [];
    let cur = goal;
    while (cur !== -1 && cur !== start) {
      path.push({ x: (cur % cols) * ts + ts / 2, y: ((cur / cols) | 0) * ts + ts / 2 });
      cur = came[cur];
    }
    path.reverse();
    return path;
  }

  function dirTo(goal) {
    const gr = clamp(Math.floor(goal.y / ts), 0, rows - 1);
    const gc = clamp(Math.floor(goal.x / ts), 0, cols - 1);
    const tg = nearestFree(gr, gc);
    if (!tg) return { x: 0, y: 0, d: 0 };
    if (!memory.path || memory.pgr !== tg[0] || memory.pgc !== tg[1] || tick - memory.pathT > 18) {
      const sr = clamp(Math.floor(me.y / ts), 0, rows - 1);
      const sc0 = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, sc0, tg[0], tg[1]);
      memory.pgr = tg[0];
      memory.pgc = tg[1];
      memory.pathT = tick;
    }
    const p = memory.path;
    let wx = goal.x, wy = goal.y;
    if (p && p.length) {
      let idx = 0;
      const lim = Math.min(p.length - 1, 7);
      for (let i = lim; i >= 1; i--) {
        if (walkable(me.x, me.y, p[i].x, p[i].y)) { idx = i; break; }
      }
      wx = p[idx].x;
      wy = p[idx].y;
      if (idx === p.length - 1 && walkable(me.x, me.y, goal.x, goal.y)) { wx = goal.x; wy = goal.y; }
    }
    const dx = wx - me.x, dy = wy - me.y, d = Math.hypot(dx, dy);
    if (d < 1) return { x: 0, y: 0, d: 0 };
    return { x: dx / d, y: dy / d, d };
  }

  // ---------- 射击方案：直击 + 反弹 ----------
  function searchPlan() {
    const buf = memory.T[0];
    let best = null;
    const cands = enemies.slice().sort((p, q) => tgtValue(q) - tgtValue(p)).slice(0, 4);
    const evalAngle = (ang, slack, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      for (const e of cands) {
        const h = hitScan(buf, e, slack, maxT);
        if (!h) continue;
        const s2 = tgtValue(e) + 60 * (1 + BONUS * h.b) - h.t * 45 + (h.hr - h.m) * 1.2;
        if (!best || s2 > best.s) best = { a: wrap(ang), e, t: h.t, b: h.b, m: h.m, s: s2 };
      }
    };
    for (const e of cands) {
      const tvx = e.vx || 0, tvy = e.vy || 0;
      const d0 = Math.hypot(e.x - me.x, e.y - me.y);
      let tt = d0 / BS, sx = e.x, sy = e.y;
      for (let i = 0; i < 5; i++) {
        sx = e.x + tvx * tt;
        sy = e.y + tvy * tt;
        tt = Math.hypot(sx - me.x, sy - me.y) / BS;
      }
      const base = Math.atan2(sy - me.y, sx - me.x);
      for (let k = -3; k <= 3; k++) evalAngle(base + k * 0.008, 3, 1.2);
    }
    for (let i = 0; i < 96; i++) evalAngle((i / 96) * Math.PI * 2 - Math.PI, 7, 1.8);
    if (best) {
      const c = best.a;
      for (let k = -8; k <= 8; k++) evalAngle(c + k * 0.012, 4, 1.8);
    }
    memory.plan = best;
  }

  if (enemies.length && (tick - memory.planT >= 4 || !memory.plan) && cd <= 0.35) {
    searchPlan();
    memory.planT = tick;
  }
  const plan = memory.plan && tick - memory.planT <= 12 ? memory.plan : null;

  function prefRange() {
    let p = 200;
    if (me.hp < 45) p = 240;
    if ((me.shield || 0) > 0) p -= 15;
    return p;
  }

  function wallAdj(x, y) {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (solid(r + dr, c + dc)) n++;
      }
    }
    return n / 8;
  }

  function openness(x, y) {
    let n = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (circleFree(x + Math.cos(a) * 60, y + Math.sin(a) * 60, R)) n++;
    }
    return n / 8;
  }

  // ---------- 站位评估 ----------
  function evalPos() {
    const pref = prefRange();
    const cands = [];
    const c0 = Math.max(0, Math.floor((zone.x - safeR) / ts));
    const c1 = Math.min(cols - 1, Math.floor((zone.x + safeR) / ts));
    const r0 = Math.max(0, Math.floor((zone.y - safeR) / ts));
    const r1 = Math.min(rows - 1, Math.floor((zone.y + safeR) / ts));
    for (let r = r0; r <= r1; r += 2) {
      for (let c = c0; c <= c1; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (dz > safeR) continue;
        if (!circleFree(x, y, R)) continue;
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 200) crowd += (200 - d) * 0.3;
        }
        let s = -Math.abs(de - pref) * 0.8 - crowd - Math.hypot(x - me.x, y - me.y) * 0.3;
        if (de < 120) s -= (120 - de) * 2.0;
        if (grid[r][c] === 3) s -= 40;
        if (dz < safeR * 0.4) s += 10;
        s -= wallAdj(x, y) * 14;
        s += openness(x, y) * 14;
        if (x < 50 || x > W - 50 || y < 50 || y > H - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 32) s += 30;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    const ready = plan && cd <= 0.4;
    for (let i = 0; i < Math.min(6, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (lead) {
        const los = losClear(c.x, c.y, lead.x, lead.y);
        bonus += ready ? (los ? 35 : -10) : (los ? -8 : 22);
      }
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // ---------- 目标点 ----------
  let goal = null;
  if (dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.6, (safeR * 0.55) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = 0;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 20) continue;
      if (dp > 720) continue;
      let val;
      if (p.type === 'shield') val = (me.shield || 0) > 0 ? 30 : 190;
      else if (p.type === 'heal') val = me.hp < 45 ? 200 : me.hp < 70 ? 150 : me.hp < 90 ? 70 : 25;
      else val = (me.rapid || 0) > 0 ? 25 : 110;
      val -= dp * 0.32;
      let closer = false;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 50) { closer = true; break; }
      }
      if (closer) val -= me.hp < 50 ? 60 : 110;
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 8) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹：来袭弹按反射规则追踪 ----------
  const threats = [];
  let ti = 2;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (ti >= memory.T.length) break;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > 520) continue;
    const buf = memory.T[ti++];
    trace(b.x, b.y, Math.atan2(b.vy, b.vx), 1.0, buf);
    if (buf.n) threats.push(buf);
  }

  let wantX = dir.x, wantY = dir.y;
  if (threats.length) {
    let bestS = -1e9, bx = dir.x, by = dir.y;
    for (let i = 0; i <= 16; i++) {
      const stay = i === 16;
      const a = (i / 16) * Math.PI * 2;
      const ux = stay ? 0 : Math.cos(a), uy = stay ? 0 : Math.sin(a);
      let pen = 0, blocked = false, ex = me.x, ey = me.y;
      for (let k = 1; k <= 6; k++) {
        const t = k * 0.1;
        const nx = me.x + ux * TS * t, ny = me.y + uy * TS * t;
        if (!stay && !circleFree(nx, ny, R)) { blocked = true; break; }
        ex = nx; ey = ny;
        const idx = Math.round(t / DTS) - 1;
        for (const tb of threats) {
          if (idx >= tb.n) continue;
          const d = Math.hypot(tb.x[idx] - nx, tb.y[idx] - ny);
          const lim = R + 3 + 8;
          if (d < lim) pen += ((lim - d) * 30) / (0.5 + t);
        }
      }
      if (blocked) pen += 25;
      if (Math.hypot(ex - zone.x, ey - zone.y) > zone.radius - 15) pen += 60;
      let s = -pen + (ux * dir.x + uy * dir.y) * 22;
      if (!stay && !circleFree(me.x + ux * 60, me.y + uy * 60, R)) s -= 18;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx;
    wantY = by;
  } else if (Math.hypot(wantX, wantY) < 0.1) {
    if (lead) {
      const a = Math.atan2(lead.y - me.y, lead.x - me.x);
      wantX = -Math.sin(a) * memory.strafe;
      wantY = Math.cos(a) * memory.strafe;
    } else {
      wantX = -(me.y - zone.y);
      wantY = me.x - zone.x;
    }
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }

  // ---------- 底盘（前进/倒车滞回） ----------
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.95) rev = true;
  else if (Math.abs(diff) < 1.55) rev = false;
  memory.rev = rev;
  let move, turn;
  if (!rev) {
    move = Math.max(0.4, Math.cos(diff));
    turn = clamp(diff * 3.2, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3.2, -1, 1);
  }

  // ---------- 脱困 ----------
  memory.wantHist.push(want);
  if (memory.wantHist.length > 24) memory.wantHist.shift();
  if (tick - memory.stuckT >= 24) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    let spread = 0;
    for (const w of memory.wantHist) spread = Math.max(spread, Math.abs(wrap(w - want)));
    const blockedF = !circleFree(me.x + Math.cos(me.angle) * 26, me.y + Math.sin(me.angle) * 26, R);
    const blockedB = !circleFree(me.x - Math.cos(me.angle) * 26, me.y - Math.sin(me.angle) * 26, R);
    if (moved < 7 && spread < 0.7 && (blockedF || blockedB)) {
      memory.escUntil = tick + 20;
      memory.escMove = blockedF ? -1 : 1;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist.length = 0;
  }
  if (tick < memory.escUntil) {
    move = memory.escMove * 0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控：用当前炮塔角现追一次，命中预测成立才开火 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (plan) aimAngle = plan.a;
  else if (lead) aimAngle = Math.atan2(lead.y - me.y, lead.x - me.x);
  if (cd <= 0.02 && enemies.length) {
    const fb = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.8, fb);
    let bv = -1e9;
    for (const e of enemies) {
      const sp = Math.hypot(e.vx || 0, e.vy || 0);
      const h = hitScan(fb, e, sp < 30 ? 5 : 2, sp < 30 ? 1.7 : 1.0);
      if (!h) continue;
      const v = tgtValue(e) + 60 * (1 + BONUS * h.b) - h.t * 45;
      if (v > bv) { bv = v; fire = true; }
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = '隔墙反弹，输出不停';
  } else if ((me.kills || 0) > memory.kills) {
    memory.kills = me.kills;
    say = '反弹收人头，下一个';
  }

  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}
```