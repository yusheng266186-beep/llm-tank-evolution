## RAW COT 原始思考链

The user wants me to produce a review and a full controller for round 2. Rules: only reply, no tool calls or file read/write. Let me analyze the diagnostics carefully.

Key facts from round 1:
- Rank 7, 15.42 points, 0 wins, 1 kill, 183 shots, 12 hits, 6.56% hit rate, 142 damage dealt, 480 taken, 4 deaths, avg survival 39.2s.
- Ricochet hits 4, ricochet damage 30, honor "折射狙杀".
- Zone damage 0 — good, circle management fine.
- Stuck 0.54%, mud 4.63%, maxMs 7.01, avgMs 0.72, no timeouts.
- Blocked shot ratio 16.94% (muzzle 120px steel wall blocking).
- Opponents hit rates 22-31%, our 6.56%.
- Fatal moments: all 4 deaths happened in the center of the map around (500-750, 350-420) with multiple concurrent incoming bullets from 3-5 enemies. Look at death snapshots: `fire:false` EVERY SINGLE FRAME in all fatal moments, aimAngle jumping wildly around (e.g. -1.33 → -0.60 → -2.87 → -1.69 → 1.11 ...), and `turretTurn: 0` (we use aimAngle). This suggests the target selector / aim selection is thrashing: aimAngle flips rapidly each frame between different candidate angles and targets, and `best.res.hit` rarely becomes true, so fire is almost never true in these engagements.

Let's dig into why hit rate is 6.56% and fire false so much:
- In `evalAngle`, `t = Math.min(1.8, tr.total / bSpeed)` — uses total path length including bounces, but computes lead point on the direct lead from me to enemy, then compares all segments to that predicted point. For direct shots the lead time is distance/360 which is fine. But the prediction uses `t*0.85` velocity factor (assuming enemies slow down / turn) — that's a big under-lead. Enemies have speed 105 px/s, at 200px distance t≈0.55s, lead ~58px, ×0.85 = 49px → ~10px error plus tank radius 18 tolerance; borderline. At 300px, t=0.83s, lead 87px ×0.85 = 74px → 13px error. Combined with target acceleration/turning, shots miss.
- More importantly, `consider` scoring: `q = base + (res.hit ? 140 : 0) - res.err * 3.5 - res.len * 0.025 - res.tr.bounces * 14`. `base` includes `+ (e.hp <= 14 ? 65 : 0)` and `+ (aimAtMe ? 32 : 0)` and `- (e.shield > 0 ? 48 : 0)` and `130 - d*0.30 + missingHp*0.45`. Buying `res.hit` 140 is big, but the aimAngle in the fatal frames jumps ±3 rad within 15 frames — that means best target/angle changes constantly. Why? Because `res.hit` toggles as enemy moves and `evalAngle` with 0.85 lead factor produces intermittent hits; also there's no hysteresis on target choice. So aim thrashes, and since fire requires `best.res.hit` at that exact frame, it mostly fires at sporadic moments with poor lead.

Actually let's count: 183 shots, 12 hits = 6.56%. Only 4 ricochet hits. Damage dealt 142 = ~10.1 hits × 14 (12 hits × 14 = 168, but 142 = 10.14 × 14; some damage on shield or partial? Actually maybe 142/14 = 10.14; could be overkill damage capped). So ~10 effective hits.

Key issue #1: Aiming/lead model + fire gating. Fix: proper lead solution (iterative time-of-flight to target position accounting for target velocity with full factor, plus lateral strafe prediction), and target hysteresis (stick to a target for N frames / score bonus), angle smoothing toward the chosen solution, and fire only when the predicted intercept error is small AND line-of-sight is clear (avoid blocked shots). Also allow firing on near-certain shots with tolerance for moving targets: since `hit` in evalAngle is deterministic geometric check of the current lead point, we should compute an intercept solution with multiple velocity factors (1.0, 0.85, 0.65) and pick the one with min error; fire if error < tolerance (e.g. 0.65 * (enemy radius + bullet radius)) rather than only exact hit, but that lowers accuracy... Actually with good lead, exact hit better.

Key issue #2: Deaths from multi-directional crossfire in open center. Look at incoming bullets at death: 3-5 simultaneous bullets from 3-5 different bots. Our dodge logic computes `dxD/dyD` weighted by proximity and time, then multiplies by 2.6 and adds to `ux,uy`, but `dodgeUrg > 0.35` scales `ux,uy` by 0.45 first. Then `desiredAngle` gets adjusted by `offs` scoring with `freeDist` — this can steer directly into bullets since it doesn't check bullet danger for candidate angles. Also `move` is ≥0.25 forward mostly; turning rate 3.8 rad/s means ~0.3s to turn 1 rad. With 3-5 incoming from different directions, no single dodge direction works; best is to keep moving perpendicular to the majority and use cover, plus not stand in the center crossfire when HP low.

Actually a big observation: In all 4 deaths HP went 100→0 in the last ~2-3 seconds (e.g. match 3: 58 at 2115 → 0 at 2263 = 2.5s, 4 hits... actually 58→44→30→16→0 ~ 4-5 hits in 2.5s). Multiple bots converge on the center where we are. Why are we always at center? Because `findCover` etc. prefer center? The zone center is (560,360) and our movement has zone attraction even when inside (`else if (dz > safeR - 55)` adds 0.45 toward center), plus pickups at center (560,360) heal. So we hover near (560, 370) — the exact hottest spot in FFA (13 bots, everyone converges on zone center). And opponents fire at ~175-205px average distance with 22-31% accuracy, so standing in the middle of the arena with 3-5 enemies within 150-200px is a death sentence.

Critically, look at the fatal snapshots: `fire:false` in EVERY frame, meaning during death we weren't shooting back at all — we were purely dodging/aim-thrashing. That's the biggest actionable fact: in the last 2.5s of each death, our controller had zero shots fired while taking 4-5 hits. That indicates either `best.res.hit` never true (aim thrash) or `dup`/`ownLive` gating blocking. In the fatal frames we see `aimAngle` swinging wildly, consistent with target/angle thrashing.

Let me verify `dup` logic: `if (Math.abs(wrap(Math.atan2(b.vy, b.vx) - best.angle)) < 0.055 && dist(b.x,b.y,me.x,me.y)<420) dup = true;` — fine. `ownLive < 3` — fine. `cdFrames` ~50 frames. So we should fire ~once per 0.82s whenever `best.res.hit`. 183 shots across 4 matches × ~2350 ticks avg = ~9400 ticks = 156s → 183 shots = 1.17 shots/s ≈ one per cooldown. So we WERE firing steadily overall, just mostly not in the fatal moments (because aim thrash or target selection). Actually over 156s at cd 0.82s, max ~190 shots. So 183 shots ≈ firing nearly continuously at cooldown! So fire gating `best.res.hit` was satisfied almost always overall, but 6.56% hit rate means those shots were aimed poorly. Hmm, that changes the story.

Wait: 183 shots / (39.2s×4 = 156.8s) = 1.17/s, cooldown 0.82s → 1.22/s max. So yes, we fired nearly every cooldown. And in the fatal snapshots (last 2.5s = ~150 frames), 3 cooldown opportunities, all `fire:false`. Perhaps because best.res.hit false during those frames (because with 4-5 enemies around, the target selection changes and evalAngle predicts lead with 0.85, or the target is blocked by brick/steel). Or because of `dup` / `ownLive`.

So the main issue is accuracy: 12 hits / 183 shots = 6.56% while top bots achieve 22-31%. Let's diagnose the aiming math more carefully.

`evalAngle(angle, e)`:
```
const tr = traceShot(me.x, me.y, cos, sin, maxBounces, 1180);
const t = Math.min(1.8, tr.total / bSpeed);
const px = e.x + e.vx * t * 0.85, py = e.y + e.vy * t * 0.85;
let bestD = min over segs of segDist(px, py, s)
```
So it picks an angle whose ray passes near the *predicted* enemy point (with 0.85 velocity factor). Then `consider` runs `r0 = evalAngle(a0, e)` where a0 aims at e's predicted position with t0 = d/360. Then `a1 = atan2(r0.py - me.y, r0.px - me.x)` and considers a1, a1±0.024. Note r0.py is based on t0 using direct distance, while evalAngle(a1) uses tr.total (which for direct shots = distance to first wall, often 1180 if open!). In open map (空旷狙击场), direct distance to wall is huge (up to 1180), so `t = min(1.8, 1180/360) = 1.8`, lead = e.vx * 1.8 * 0.85 = up to 160px lead! Meanwhile the actual time to reach target is d/360 ≈ 0.5s → 52px lead. So in open maps, `evalAngle` predicts the enemy 160px ahead along its velocity, and chooses an angle that passes through that far-ahead point — the bullet reaches the enemy's actual position at t=0.5s at a completely different point! That's a huge systematic over-lead bug!

That explains 6.56% hit rate and why aiming thrashes. `traceShot` returns total path length to walls (or up to 1180), not the distance to the enemy. For the direct aim candidate, time of flight should be distance to enemy / bulletSpeed. For a bounce candidate, time of flight should be path length along the ray up to the point closest to the enemy (or arc length to enemy). Using `tr.total` (full path to wall or 1180) systematically over-leads massively.

Let's confirm: `segDist` computes closest distance from predicted point to any segment; the reported `err` is small if the ray passes near the over-led point. So the chosen angle passes near where the enemy *will be* at 1.8s, not at impact time. In open maps, bullets miss by ~100px. In brick maze, walls closer → t smaller → slightly better but still wrong. That's the root cause of 6.56% accuracy vs 22-31% for opponents.

Fix: Compute time-of-flight properly with iterative intercept:
For each candidate angle, compute the ray path segments; find the point on the path at arc length `s = bSpeed * t` where `t` solves `|P(s) - (E + vE * t)| ≈ 0` (iterate 2-3 times: start t = distance to enemy / bSpeed, find closest point on trajectory to predicted enemy position at time t, get arc length s to that point, update t = s / bSpeed, repeat). Score by the distance between the trajectory point at time t and the enemy position at time t (predicted with lead factor ~1.0, maybe account for recoil/turn). Add a small wall-block check: if a brick/steel segment before the intercept blocks the shot, reject (that's the 16.94% blockedShotRatio / "空射风险").

Also direct line-of-sight check: if a brick wall is between us and the target, the shot is absorbed (brick reduces durability) — count as wasted shot. Our `traceShot` stops at brick, so `err` against predicted enemy point behind brick would be large, thus not `hit`... but still `consider` may pick best available with error and fire (since fire only requires res.hit, which requires err<=tol; if brick absorbs, segs end at brick, so bestD = distance from predicted point to brick endpoint, large → not hit). So blocked shots probably come from firing at moving targets where brick appears after, or from bounce shots whose path hits brick. Actually blockedShotRatio 16.94% is "炮口前 120px 钢墙阻挡" — steel walls blocking near muzzle. That means we fire toward a wall 120px ahead that bounces; fine if intentional ricochet, but if the intended target is behind steel with a bounce path that doesn't reach, it's a waste. With proper trajectory-time intercept this gets fixed too.

Second big thing: survival / positioning. We died 4 times, average survival 39.2s out of ~57-60s matches, always in the center crossfire with 3-5 incoming bullets. Top bots survived full matches with 41-100 HP. Their avg speed 63-88 px/s vs ours 83.89; they fire at 175-205px average distance. Their hit rate 22-31% suggests they use proper lead and stay at ~180-200px range, avoiding the center crowd. Our movement `radial = clamp((d-215)/140, -1, 1)` tries to keep 215px from target, which is reasonable, but zone attraction toward center (`0.45` constant when dz > safeR-55) plus picking up the center heal pulls us into the middle. Also separation only 62px.

Strategy for round 2:
1. Fix the time-of-flight/intercept math (biggest win: accuracy 6.56% → aim for 20%+).
2. Target hysteresis & fire discipline: lock target for ~25-40 frames unless a much better opportunity; fire only when intercept error small and no friendly/enemy body blocking; avoid firing into brick walls; reduce wasted shots (~183 shots for 12 hits is ammo/time waste — cooldown doesn't cost resources but firing reveals position and doesn't hurt; still, better to fire only good shots).
3. Dodge improvement: evaluate candidate movement directions against incoming bullets (including post-bounce segments) over a 0.6s horizon, penalize directions that intersect bullet paths; combine with cover and zone; prioritize avoiding getting caught in center crossfire (when ≥3 enemies within 230px and HP<60, retreat to cover/zone edge rather than duel). Also currently `dodge` uses `traceShot` from bullet position with remaining bounces — decent, but the final `offs` angle selection ignores bullet danger entirely, so we may steer into a bullet. Fix by scoring each candidate angle with bullet danger penalty.
4. Zone: zone damage 0 already — keep that intact. Don't break zone priority. Keep `urgent` logic.

Let me also check the "aimAngle jumping wildly" observation: with proper intercept + target hysteresis, aimAngle will be stable.

Also note `steelMirrors` generated mirror candidates and 4 ricochet hits / 30 damage with honor 折射狙杀 — keep ricochet capability, but fix its time-of-flight (bounce path arc length to enemy, not full path length). Iterative intercept works for bounce paths too: given the trajectory segments from `traceShot`, compute point at arc length s and tangent there; solve `s = bSpeed * t` such that trajectory point at s equals enemy position at t. Use bisection/fixed-point iteration: start t = path-to-enemy-ish / bSpeed, compute predicted enemy pos, find closest point on trajectory (arc length s_closest), set t = s_closest / bSpeed, repeat 3 times; then error = distance between trajectory point at s (= bSpeed*t) and enemy predicted position at t. That's clean and handles both direct and bounce.

Let's design the new evalAngle carefully:

```
function trajPoint(tr, s) {
  let acc = 0;
  for (const seg of tr.segs) {
    if (acc + seg.len >= s) {
      const u = clamp((s - acc) / Math.max(1e-6, seg.len), 0, 1);
      return { x: seg.x0 + (seg.x1-seg.x0)*u, y: seg.y0 + (seg.y1-seg.y0)*u, seg };
    }
    acc += seg.len;
  }
  const last = tr.segs[tr.segs.length-1];
  return { x: last.x1, y: last.y1, seg: last };
}
function closestOnTraj(tr, px, py) {
  let bestD = Infinity, bestS = 0, bestSeg = null;
  let acc = 0;
  for (const seg of tr.segs) {
    const vx = seg.x1-seg.x0, vy = seg.y1-seg.y0, l2 = vx*vx+vy*vy;
    let u = l2 > 0 ? ((px-seg.x0)*vx + (py-seg.y0)*vy)/l2 : 0;
    u = clamp(u, 0, 1);
    const cx = seg.x0+vx*u, cy = seg.y0+vy*u;
    const d = dist(px,py,cx,cy);
    if (d < bestD) { bestD = d; bestS = acc + u*seg.len; bestSeg = seg; }
    acc += seg.len;
  }
  return { d: bestD, s: bestS, seg: bestSeg };
}
```

Then `evalAngle(angle, e)`:
```
const tr = traceShot(muzzleX, muzzleY, cos, sin, maxBounces, 1180);
let t = dist(me.x, me.y, e.x, e.y) / bSpeed;  // initial estimate
for (let k = 0; k < 3; k++) {
  const px = e.x + (e.vx||0) * t, py = e.y + (e.vy||0) * t;
  const c = closestOnTraj(tr, px, py);
  t = clamp(c.s / bSpeed, 0.02, 1.8);
}
const px = e.x + (e.vx||0)*t, py = e.y + (e.vy||0)*t;
const pt = trajPoint(tr, bSpeed * t);
const err = dist(pt.x, pt.y, px, py) - tol;
```
Wait: careful — closestOnTraj's `s` is measured from `traceShot` origin. Should origin be `me.x, me.y` or muzzle? Existing code uses me.x, me.y; keep consistent (difference < 18px, small). Actually bullets spawn at muzzle inset 1 → ~tankR+1 from center. Using me.x,me.y is fine for aiming (within ~5% at 200px).

Also check leading factor: use full 1.0 for enemy velocity, but enemy bots turn/strafe; a factor ~0.9 might be empirically better. Since we can't test, use 1.0 with a small "predicted acceleration" damping? Simpler: 1.0 velocity lead with iterative time-of-flight; that's the physically correct constant-velocity intercept.

Also need to handle enemy shield: bullet blocked by shield (1 hit). Existing score penalizes shield -48, fine.

Target selection hysteresis:
```
if (M.lockId && S.tick - M.lockTick < 30) {
  const le = enemies.find(e=>e.id===M.lockId);
  if (le) lockBonus = 45;
}
```
Better: keep a persistent target score with EMA or just bonus 55 for current lock, and only switch if new q > best.q + 55. Also angle smoothing: after choosing best angle, aimAngle = wrap(me.turretAngle + clamp(wrap(bestAngle - me.turretAngle), -0.35, 0.35))? But turretTurnRate 6.5 rad/s × 0.0167 = 0.108 rad/frame, so if aimAngle jumps more than 0.108 rad/frame, turret can't keep up — meaning the shot actually fires at a different angle than desired! That's ANOTHER huge bug: `aimAngle` is set to the ideal angle, but the engine clamps turret rotation to `turretTurnRate * dt ≈ 0.108 rad/frame`. If aimAngle jumps 1-3 rad per frame (as seen in fatal snapshots), the actual turret points somewhere else entirely when `fire=true`! So even if the math were right, the turret lags massively.

Let's verify the engine: "aimAngle 是炮塔世界角，也可省略它改用 turretTurn ∈ [-1,1]". Typically engine clamps turret angle change by `turretTurnRate*dt` = 0.108 rad/frame. So a rapidly changing target aimAngle means the turret is chasing and never settled. Fix: maintain `M.aim` (actual desired turret angle), slew-rate-limit it to `turretTurnRate * dt * 0.95` per frame toward the computed ideal angle, and only fire when `|wrap(idealAngle - M.aim)| < 0.03` (turret settled) — or better, compute the intercept score for the *current* turret angle and fire when that angle is a hit. Simplest robust approach: slew-limit aimAngle and require aim error < 0.035 rad before firing. Combined with target hysteresis this will drastically improve accuracy.

Let me double check observed fatal frames: aimAngle jumps from -1.338 to -0.604 (+0.73), then -2.873 (-2.27), then -1.695 (+1.18), then +1.111 (+2.8), etc. Huge jumps → turret physically can't follow → fire at wrong angle whenever it does fire. Great, this is a concrete, evidence-backed diagnosis.

So the core fix package:
1. Correct time-of-flight intercept (iterative arc-length to target) replacing `tr.total / bSpeed` over-lead.
2. Turret slew-rate limiting + fire only when turret settled on solution (avoid firing while turret is spinning).
3. Target lock hysteresis to stop target thrashing.
4. Dodge direction scoring integrated into movement angle selection (so we don't steer into bullets) + retreat when outnumbered in center.

Let me also consider: does the engine clamp aimAngle, or set it directly? If it clamps, our slew-limited aimAngle will be smooth and accurate. If it sets directly, slew-limiting still gives stable aim and better accuracy. Either way safe.

Now let's write the full controller. I'll base it on the existing bot.js and modify the aiming/targeting/dodge/movement sections. Keep it under 16ms per frame — note `findPath` Dijkstra on 28×18=504 cells every 12 frames, plus `steelMirrors` scanning 504 cells per target per frame (13 enemies × 504 = 6552 cellVal calls — fine). `evalAngle` called ~16 times per enemy × 13 = 208 calls × traceShot (80 DDA steps) ≈ 16k steps per frame — that's maybe 2-4ms; measured avgMs 0.72 maxMs 7.01, so fine. Adding 3 iterations of closestOnTraj (a few segments each) adds little. But to be safe, reduce candidate angles slightly with hysteresis (once locked, only evaluate that target deeply, and skip full candidate sweep for non-locked targets). That would cut CPU and stabilize aim.

Let me structure the target selection:

```
// compute target scores with cheap direct distance first, pick top 3 candidates
const cands = enemies.map(e => ({e, d, ...})).sort by base desc;
const evalSet = new Set([M.lockId, top3 ids]);
```
Actually simpler: keep existing loop but only do full angle candidate sweep for locked/targets with base within 60 of top base. Or keep full loop but with iterative intercept — CPU likely still < 16ms (max was 7ms). Keep it simple; add target lock bonus and only full-sweep top 4 enemies.

Let me now write the code carefully.

Key details to preserve:
- `cellVal`, `tileAt`, `solidPt`, `freeCell`, `tankFree`, `freeDist`, `lineTankFree`, `castRay`, `traceShot`, `findPath`, `findCover` — keep mostly as is (they work: zone damage 0, stuck 0.54%, pickups 6).
- `M.init` reset on rulesVersion change.
- `say` on tick 30 — update to a round-2 line ≤24 chars, e.g. '二轮校准提前量，专打收圈的人' (13 chars). Actually post-match speech separate; in-game say can be short.

New aiming functions:

```
function trajPoint(tr, s) {
  let acc = 0;
  for (let i = 0; i < tr.segs.length; i++) {
    const g = tr.segs[i];
    if (acc + g.len >= s) {
      const u = clamp((s - acc) / Math.max(1e-6, g.len), 0, 1);
      return { x: g.x0 + (g.x1 - g.x0) * u, y: g.y0 + (g.y1 - g.y0) * u };
    }
    acc += g.len;
  }
  const last = tr.segs[tr.segs.length - 1];
  return { x: last.x1, y: last.y1 };
}

function closestOnTraj(tr, px, py) {
  let bestD = Infinity, bestS = 0;
  let acc = 0;
  for (const g of tr.segs) {
    const vx = g.x1 - g.x0, vy = g.y1 - g.y0, l2 = vx * vx + vy * vy;
    let u = l2 > 0 ? ((px - g.x0) * vx + (py - g.y0) * vy) / l2 : 0;
    u = clamp(u, 0, 1);
    const d = dist(px, py, g.x0 + vx * u, g.y0 + vy * u);
    if (d < bestD) { bestD = d; bestS = acc + u * g.len; }
    acc += g.len;
  }
  return { d: bestD, s: bestS };
}

function evalAngle(angle, e) {
  const tr = traceShot(me.x, me.y, Math.cos(angle), Math.sin(angle), maxBounces, 1180);
  const tol = (e.radius || tankR) + bulletR - 1;
  let t = clamp(dist(me.x, me.y, e.x, e.y) / bSpeed, 0.02, 1.8);
  let px = e.x, py = e.y;
  for (let k = 0; k < 3; k++) {
    px = e.x + (e.vx || 0) * t;
    py = e.y + (e.vy || 0) * t;
    const c = closestOnTraj(tr, px, py);
    t = clamp(c.s / bSpeed, 0.02, 1.8);
  }
  px = e.x + (e.vx || 0) * t;
  py = e.y + (e.vy || 0) * t;
  const pt = trajPoint(tr, bSpeed * t);
  const err = dist(pt.x, pt.y, px, py) - tol;
  return { angle, err, hit: err <= 0, len: tr.total, tr, px, py, t };
}
```

Wait, there's a subtlety for bounce shots: `closestOnTraj` might find a point on the *first* segment near the enemy's predicted position when actually the intended hit is after the bounce. That's fine — we want the trajectory to pass near the enemy at the time the bullet is there. The iteration converges to the correct intercept on whichever segment matches the timing. Good.

One more: bullet lifetime 5s, maxLen 1180 at 360px/s = 3.3s, fine.

Candidate angles:
- Direct: `a0 = atan2(e.y + e.vy*t0 - me.y, e.x + e.vx*t0 - me.x)` where `t0 = d/bSpeed`. Then refine: `r0 = evalAngle(a0, e)`, `a1 = atan2(r0.py - me.y, r0.px - me.x)`, consider a0, a1, a1±0.018.
- Bounce mirrors: `mirrorAngle` already uses lead factor 0.85 with t=min(1.6,len/bSpeed); change to 1.0. Then evalAngle refines.
- steelMirrors: same.

Target lock:
```
const lockBonus = (M.lockId && S.tick - M.lockTick < 45) ? 55 : 0;
```
In `consider`, add `+(e.id === M.lockId ? lockBonus : 0)`.
After loop: if best, set `M.lockId = best.e.id; M.lockTick = S.tick;` (only if changed). Actually setting lockTick every frame makes lock permanent; instead only update lockTick when lock id changes:
```
if (best && best.e.id !== M.lockId) { M.lockId = best.e.id; M.lockTick = S.tick; }
```
So lockBonus decays after 45 frames if we keep re-selecting same target? No — since lockId stays same, lockBonus stays 55 forever until we switch. That's fine (sticky lock) but might keep a bad target. Use dwell cap: bonus = 55 while `S.tick - M.lockTick < 45`, else 25, so switching is possible if much better. But if we don't update lockTick, after 45 frames bonus drops to 25 and stays; a distant juicy target could steal. Better: decay bonus smoothly `50 * (1 - age/60)` floored at 15, and when switching set lockTick = S.tick. Let's do:
```
const lockAge = S.tick - M.lockTick;
const lockBonus = M.lockId ? Math.max(12, 60 - lockAge * 0.8) : 0;
```
And update when `best.e.id !== M.lockId`: `M.lockId = best.e.id; M.lockTick = S.tick;`. Good.

Turret slew:
```
const slew = (C.turretTurnRate || 6.5) * dt * 0.94;
let aimAngle;
if (M.aim == null) M.aim = me.turretAngle || 0;
const ideal = best ? best.angle : (enemies.length ? ... : me.turretAngle);
const da = wrap(ideal - M.aim);
M.aim = wrap(M.aim + clamp(da, -slew, slew));
aimAngle = M.aim;
```
Then fire condition:
```
const settled = Math.abs(wrap(ideal - M.aim)) < 0.032;
if (best && best.res.hit && settled && S.tick - M.lastFireTick >= cdFrames) { ... }
```
Also `dup` check should compare against `M.aim` (actual aim) rather than best.angle. Use `M.aim`.

Also: if `best.res.hit` is false but the *current* turret angle is a hit (rare), we could fire anyway; not necessary.

Movement dodge integration: currently `desiredAngle` chosen via `offs` scoring of `freeDist` only. Add a bullet-danger penalty for candidate direction:
```
function dirDanger(a) {
  let danger = 0;
  const vx = Math.cos(a) * 105, vy = Math.sin(a) * 105;
  for (const b of S.bullets || []) {
    if (b.owner === me.id) continue;
    // relative closing: predict position over 0.45s
    const d0 = dist(me.x, me.y, b.x, b.y);
    if (d0 > 260) continue;
    // closest approach of my future straight line and bullet line
    ...
  }
}
```
Simpler: for each candidate angle, sample points at 0.15s, 0.3s, 0.45s along our movement (105 px/s) and check distance to *predicted bullet paths* (including bounces) at those times. We already have bullet traces; we can precompute for each enemy bullet a list of sample points at times 0.1..0.6s along its trajectory (using `traceShot` with remaining bounces). Then `dirDanger(a)` = sum over samples of penalty if our future position within 26px of bullet sample at same time. Let's implement compactly:

```
const bulletSamples = [];
for (const b of S.bullets || []) {
  if (b.owner === me.id) continue;
  const spd = Math.hypot(b.vx, b.vy);
  if (spd < 1) continue;
  const rem = clamp((b.maxBounces != null ? b.maxBounces : maxBounces) - (b.bounces || 0), 0, 2);
  const tr = traceShot(b.x, b.y, b.vx / spd, b.vy / spd, rem, 430);
  let acc = 0;
  for (const g of tr.segs) {
    const steps = Math.max(1, Math.ceil(g.len / 18));
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const t = (acc + u * g.len) / spd;
      if (t > 0.65) break;
      bulletSamples.push({ x: g.x0 + (g.x1 - g.x0) * u, y: g.y0 + (g.y1 - g.y0) * u, t });
    }
    acc += g.len;
  }
}
```
That's ~24 samples per bullet × maybe 10 bullets = 240 samples; evaluating 12 candidate angles × 3 time steps × 240 = 8640 distance checks — fine (<1ms).

Then in `offs` scoring:
```
const sc = Math.cos(off) * 1.8 + fd / 78 * 1.4 - (fd < 25 ? 2 : 0) - dirDanger(a) * 2.4;
```
where `dirDanger(a)`:
```
function dirDanger(a) {
  let s = 0;
  const vx = Math.cos(a) * 105, vy = Math.sin(a) * 105;
  for (let k = 1; k <= 3; k++) {
    const t = k * 0.15;
    const x = me.x + vx * t, y = me.y + vy * t;
    for (let i = 0; i < bulletSamples.length; i++) {
      const q = bulletSamples[i];
      if (Math.abs(q.t - t) > 0.08) continue;
      const d = dist(x, y, q.x, q.y);
      if (d < 27) s += (27 - d) / 27 * (1.2 / k);
    }
  }
  return s;
}
```
Also incorporate dodge vector `dxD,dyD` — keep existing but make final angle selection respect both.

Also: avoid standing in the center crossfire. Add a "crowd pressure" term: count enemies within 240px; if ≥3 and hp < 60, bias movement away from the enemy centroid (toward cover/zone edge) rather than strafing around target. Actually the existing `findCover` when reloading & hp<75 already helps. Let's strengthen: if `enemyClose >= 3 && me.hp <= 56`, force `goal = findCover(tgt)` (or best cover from nearest threat) with weight 2.4 unless zone urgent. Also zone edge: since zone shrink brings everyone to center eventually, we can't just flee to edge forever; but during mid-game (zone radius > 200), staying ~180-220px from center and behind cover is much better than sitting at (560,360).

Modify zone attraction inside safe zone: remove the mild `0.45` pull toward center when `dz > safeR - 55`, or reduce to 0.2 and only when `dz > safeR - 25`. Actually keeping a small pull prevents drifting outside; but the pull of 0.45 vs strafe 1.15 is not huge. The bigger center pull is pickups at (560,360) heal (value up to 2.6) and `findCover` zone constraint. Let's keep zone safety but reduce inner pull to 0.18 when dz > safeR-35, so we stay off-center.

Let me also check `findCover` constraints: `if (dist(px,py,Z.x,Z.y) > Math.max(30, Z.radius - 28)) continue;` — fine.

Also `pickups` weighting: heal value 2.6 when hp low; that's appropriate; but reduce to 1.8 and only chase if dp < 320 (not 480) to avoid crossing the whole map into crossfire.

Let me now assemble final code with all changes, keeping the rest intact. I must ensure no syntax errors.

Let me draft the full controller:

```javascript
function think(state, memory) {
  const S = state, M = memory;
  const A = S.arena, me = S.self;
  const C = S.constants || {}, R = S.rules || {};
  const dt = S.dt || C.dt || 1 / 60;
  const dur = A.durability || null;
  const TS = A.tileSize, W = A.width, H = A.height;
  const tankR = me.radius || C.tankRadius || 18;
  const bulletR = C.bulletRadius || 3;
  const bSpeed = R.bulletSpeed || 360;
  const maxBounces = R.bounces != null ? R.bounces : 1;
  const cdSec = (R.cooldown || 0.82) * (me.rapid ? (C.rapidCooldownScale || 0.5) : 1);
  const cdFrames = Math.max(6, Math.ceil(cdSec / dt));
  const Z = S.zone || { x: W / 2, y: H / 2, radius: 700, active: false };

  const clamp = ..., wrap = ..., dist = ...;

  if (!M.init || M.version !== S.rulesVersion) {
    ... M.aim = null; M.lockId = null; M.lockTick = -1e9; ...
  }
  ...
```

I'll write out all helper functions as before, with modifications. Let me be careful with `mirrorAngle` lead factor 1.0 and `steelMirrors`.

For `steelMirrors`, `faces.sort` then use faces[0] (closest face) and faces[2] (third) — as before.

Target selection loop:
```
  const enemies = (S.enemies || []).filter(e => e && e.hp > 0);
  const lockAge = S.tick - M.lockTick;
  const lockBonus = M.lockId ? Math.max(12, 65 - lockAge * 0.85) : 0;
  let best = null;
  // rank by cheap base score, deep-evaluate top 5 + locked
  const ranked = enemies.map(e => {
    const d = dist(me.x, me.y, e.x, e.y);
    const aimAtMe = Math.abs(wrap((e.turretAngle || 0) - Math.atan2(me.y - e.y, me.x - e.x))) < 0.26;
    const base = 130 - d * 0.30 + ((e.maxHp || 100) - e.hp) * 0.45
      - (e.shield > 0 ? 48 : 0) + (aimAtMe ? 32 : 0)
      + (e.hp <= 14 ? 65 : 0) + (e.role === 'boss' ? 20 : 0);
    return { e, d, base, aimAtMe };
  }).sort((a, b) => b.base - a.base);
  const deep = ranked.slice(0, 5);
  if (M.lockId && !deep.some(r => r.e.id === M.lockId)) {
    const lr = ranked.find(r => r.e.id === M.lockId);
    if (lr) deep.push(lr);
  }
  for (const r of deep) {
    const e = r.e, d = r.d, base = r.base;
    const seen = new Set();
    const consider = res => { ... + (e.id === M.lockId ? lockBonus : 0) ... };
    ... candidates ...
  }
```
Note `consider` closure inside loop creates a function per enemy (6 per frame) — negligible.

Candidate angles: 
```
const t0 = clamp(d / bSpeed, 0.02, 1.8);
const a0 = Math.atan2(e.y + (e.vy||0)*t0 - me.y, e.x + (e.vx||0)*t0 - me.x);
const r0 = evalAngle(a0, e);
const a1 = Math.atan2(r0.py - me.y, r0.px - me.x);
consider(r0);
consider(evalAngle(a1, e));
consider(evalAngle(a1 + 0.018, e));
consider(evalAngle(a1 - 0.018, e));
```
Plus mirror candidates for border (4) and steel mirrors (up to 8) — keep.

Set lock:
```
if (best) {
  if (best.e.id !== M.lockId) { M.lockId = best.e.id; M.lockTick = S.tick; }
}
```
But careful: if no enemies, keep lockId (or clear). Set `M.lockId = null` when no enemies.

Aim + fire:
```
const ideal = best ? best.angle : (enemies.length ? Math.atan2(enemies[0].y - me.y, enemies[0].x - me.x) : (me.turretAngle || 0));
if (M.aim == null) M.aim = me.turretAngle || 0;
const slew = (C.turretTurnRate || 6.5) * dt * 0.92;
M.aim = wrap(M.aim + clamp(wrap(ideal - M.aim), -slew, slew));
const aimAngle = M.aim;
const settled = Math.abs(wrap(ideal - M.aim)) < 0.035;
let fire = false;
if (best && best.res.hit && settled && S.tick - M.lastFireTick >= cdFrames) {
  let dup = false, ownLive = 0;
  for (const b of S.bullets || []) {
    if (b.owner !== me.id) continue;
    if (b.life > 0.1) ownLive++;
    if (Math.abs(wrap(Math.atan2(b.vy, b.vx) - aimAngle)) < 0.055 && dist(b.x,b.y,me.x,me.y) < 420) dup = true;
  }
  if (!dup && ownLive < 3) { fire = true; M.lastFireTick = S.tick; }
}
```

One concern: if `best.res.hit` is true only for the ideal angle but our slew-limited `M.aim` is slightly off, `settled` requires <0.035 rad. At 200px, 0.035 rad ≈ 7px lateral — within tolerance ~20px. Good.

Now movement: keep zone, pickups, cover, strafe, but add crowd pressure.

Let me write the whole thing now in the final answer. Also need sections:

## 复盘与思考
Pick one decisive thing: 命中率 6.56% vs 对手 22-31%, 183 发仅 12 中; 致死帧 aimAngle 每 15 帧跳 1–3 弧度且 fire 全 false，炮塔转速 6.5 rad/s 根本跟不上，加上 evalAngle 用整条射线长度（空旷图常 1180px → t=1.8s）算提前量，把目标提前 100+px。四局全在中心 (500–750, 350–420) 被 3–5 路交叉火力打掉 480 血，圈伤 0，说明不是圈的问题而是站位+火控。

Changes:
1. 真正的时间飞行解算（沿弹道弧长迭代求交），替换 `tr.total/bSpeed` 的错提前量；含反弹段同样适用。
2. 炮塔角速度限幅 + 炮塔稳定才开火；目标锁定滞后，消除 aimAngle 抖动。
3. 移动方向候选加入来弹危险评分（含反弹剩余段），残血且近敌≥3 时优先找掩体、弱化中心吸力。

Verification: 下轮看命中率能否从 6.56% 升到 18% 以上、每局开火数/空射比（blockedShotRatio 16.94%）下降、平均存活从 39.2s 提升；若命中率上去了但仍在中心被集火，再调站位。

## 战术笔记
Full notes.md content (private). Should be practical short notes.

## 赛后发言
One or two lines ≤24 chars: e.g. 「提前量算错了，下轮把炮塔稳住再开火；gemini-helium 两杀我，记着」— but say is limited to 24 chars per say call; post-match speech is text in rest room, presumably can be a sentence or two. Keep concise: 「四局都在中心被交叉火力收掉，是我提前量算错。下轮找 gemini-helium 算账。」

Then the full javascript code block.

Let me double-check the `say` in-game string ≤24 chars: '二轮校准提前量，不白给一发' (13 chars). Fine.

Now write the complete code carefully, verifying syntax mentally.

I'll keep `findCover` and `findPath` unchanged from original (they worked). Let's assemble.

One thing: `bulletSamples` built each frame from `S.bullets`; we also already loop over bullets for `dxD/dyD`. Combine into one loop to be efficient.

Write final code:

```
  // 躲避来弹（含其剩余反弹）
  let dxD = 0, dyD = 0, dodgeUrg = 0;
  const bulletSamples = [];
  for (const b of S.bullets || []) {
    if (b.owner === me.id) continue;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 1) continue;
    const rem = clamp((b.maxBounces != null ? b.maxBounces : maxBounces) - (b.bounces || 0), 0, 2);
    const tr = traceShot(b.x, b.y, b.vx / spd, b.vy / spd, rem, 430);
    let acc = 0, bestD = Infinity, bs = null, btt = 0, bcx = 0, bcy = 0;
    for (const s of tr.segs) {
      const l2 = s.len * s.len;
      let u = l2 > 0 ? ((me.x - s.x0)*(s.x1-s.x0) + (me.y - s.y0)*(s.y1-s.y0)) / l2 : 0;
      u = clamp(u, 0, 1);
      const cx = s.x0 + u*(s.x1-s.x0), cy = s.y0 + u*(s.y1-s.y0);
      const d = dist(me.x, me.y, cx, cy);
      const tt = (acc + u*s.len)/spd;
      if (d < bestD && tt < 0.85) { bestD = d; bs = s; btt = tt; bcx = cx; bcy = cy; }
      const steps = Math.max(1, Math.ceil(s.len / 24));
      for (let i = 1; i <= steps; i++) {
        const uu = i / steps;
        const t = (acc + uu * s.len) / spd;
        if (t > 0.6) break;
        bulletSamples.push({ x: s.x0 + (s.x1-s.x0)*uu, y: s.y0 + (s.y1-s.y0)*uu, t });
      }
      acc += s.len;
    }
    const danger = tankR + bulletR + 15;
    if (bs && bestD < danger) { ... same ... }
  }
```
Careful: `break` inside inner loop breaks only the `i` loop; fine.

`dirDanger`:
```
  function dirDanger(a) {
    let s = 0;
    const vx = Math.cos(a) * 105, vy = Math.sin(a) * 105;
    for (let k = 1; k <= 3; k++) {
      const t = k * 0.15;
      const fx = me.x + vx * t, fy = me.y + vy * t;
      for (let i = 0; i < bulletSamples.length; i++) {
        const q = bulletSamples[i];
        if (Math.abs(q.t - t) > 0.085) continue;
        const d = dist(fx, fy, q.x, q.y);
        if (d < 28) s += (28 - d) / 28 * (1.1 / k);
      }
    }
    return s;
  }
```

Crowd pressure & cover:
```
  const nearEnemies = enemies.filter(e => dist(me.x, me.y, e.x, e.y) < 250).length;
  ...
  if (tgt && urgent < 1.4) {
    ...
    if (reloading && d < 300 && me.hp < 75 && !goal) { cov... }
    if (nearEnemies >= 3 && me.hp <= 56 && !goal) {
      const cov = findCover(tgt);
      if (cov) { goal = cov; goalW = 2.3; }
    }
    ...
  }
```
Need `goal` picking happens before this; fine.

Zone inner pull reduce:
```
  } else if (dz > safeR - 35) {
    const w = 0.18;
    ...
  }
```
Keep `safeR = Math.max(24, Z.radius - (tankR + 14))`.

Pickup dp limit 320 and heal value 1.9:
```
if (dp > 320) continue;
if (p.type === 'heal') v = Math.max(0, (100 - me.hp) / 100) * 1.9;
```

`offs` scoring with dirDanger:
```
      const sc = Math.cos(off) * 1.8 + fd / 78 * 1.4 - (fd < 25 ? 2 : 0) - dirDanger(a) * 2.2;
```

Everything else unchanged. Let me produce the final response now. Ensure no tool calls. Keep prose concise but complete.

Character count of say: '二轮校准提前量，不白给一发' — fine.

Let me write final answer.

## 完整回复

## 复盘与思考

**真正影响输赢的一件事：火控算错了提前量，且炮塔根本没跟上手。**

183 发只中 12 发（6.56%），而前四名稳定在 22%–31%。四局致死快照里 `fire` 全是 `false`，`aimAngle` 却每 15 帧跳动 1–3 弧度（如第 1 局 3045→3060 帧从 1.11 跳到 -0.67，第 3 局 2235→2250 从 2.45 跳到 -2.28）。炮塔转速上限 6.5 rad/s ≈ 0.108 rad/帧，这种抖动意味着炮塔永远在追一个不存在的角度。

根因在 `evalAngle`：`t = tr.total / bSpeed` 用的是**整条射线到墙的长度**，不是到目标的飞行时间。「空旷狙击场」里射线常打满 1180px，t 被截到 1.8s，于是按敌人 105 px/s 的速度提前了约 160px，而实际弹丸 0.5s 就到目标位置，系统性过瞄 100px 以上。同时目标选择没有滞后，多个敌人间每帧来回切换，进一步放大抖动。

四局全在 (500–750, 350–420) 被 3–5 路交叉火力打掉 480 血，圈伤 0——进圈没问题，问题是蹲在全场最热的中路，且残血时没有退到掩体后，进攻端又打不中，只能被动挨打。

**这版改三处：**
1. 用弹道弧长迭代求交解算飞行时间（含反弹段），替换 `tr.total / bSpeed`；目标锁定加滞后评分，停止每帧换目标。
2. 炮塔角按 `turretTurnRate` 限幅，仅在炮塔稳定到解算角 ±0.035 rad 内才开火，消除「边转边打」。
3. 移动方向候选加入来弹危险评分（含剩余反弹），残血且 250px 内 ≥3 敌时优先找掩体，弱化安全区内向中心的无谓吸附，道具追击半径缩到 320px。

**下场验证：** 命中率能否从 6.56% 提到 18% 以上、炮口 120px 钢墙阻挡比（16.94%）下降、平均存活从 39.2s 提升；若命中率上来了但仍死在中心交叉火力，再单独调站位与掩体权重。

## 战术笔记

- 第一版最大坑：`evalAngle` 的 `t` 必须用「弹丸沿弹道到达目标的时间」，绝不能用整条射线长度，否则开阔图必然大幅过瞄。
- 炮塔是限速的（6.5 rad/s）：给出的 `aimAngle` 必须自己做速率限幅，且炮塔没稳定时不要 `fire`。
- 目标选择要带 lock 滞后，否则多敌场景下 aimAngle 每帧乱跳，弹道永远在追。
- 圈伤 0 说明进圈逻辑可用，别动；但安全区中心是 13 车混战最密处，非缩圈末段不要主动贴中心。
- 被 3 路以上同时打时，优先横移出弹道扇面 + 找钢墙/砖墙掩体，别原地换血。
- 复盘要点：命中率和致死帧的 `aimAngle`/`fire` 序列比「感觉打不中」可靠得多。

## 赛后发言

四局都在中心被交叉火力收掉，是我提前量算错。下轮找 gemini-helium 算账。

```javascript
function think(state, memory) {
  const S = state, M = memory;
  const A = S.arena, me = S.self;
  const C = S.constants || {}, R = S.rules || {};
  const dt = S.dt || C.dt || 1 / 60;
  const dur = A.durability || null;
  const TS = A.tileSize, W = A.width, H = A.height;
  const tankR = me.radius || C.tankRadius || 18;
  const bulletR = C.bulletRadius || 3;
  const bSpeed = R.bulletSpeed || 360;
  const maxBounces = R.bounces != null ? R.bounces : 1;
  const cdSec = (R.cooldown || 0.82) * (me.rapid ? (C.rapidCooldownScale || 0.5) : 1);
  const cdFrames = Math.max(6, Math.ceil(cdSec / dt));
  const Z = S.zone || { x: W / 2, y: H / 2, radius: 700, active: false };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  if (!M.init || M.version !== S.rulesVersion) {
    M.init = true;
    M.version = S.rulesVersion;
    M.path = null; M.pathGoal = null; M.pathTick = -1e9;
    M.cover = null; M.coverTick = -1e9;
    M.lastFireTick = -1e9;
    M.aim = null; M.lockId = null; M.lockTick = -1e9;
    M.hist = []; M.stuck = 0; M.escape = 0; M.escapeDir = 0;
    M.strafeSign = 1; M.strafeTick = -1e9;
    M.said = false;
  }

  function cellVal(c, r) {
    if (c < 0 || r < 0 || c >= A.cols || r >= A.rows) return 1;
    const v = A.grid[r][c];
    if (v === 2 && dur && dur[r] && dur[r][c] <= 0) return 0;
    return v;
  }
  function tileAt(x, y) { return cellVal(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidPt(x, y) { const t = tileAt(x, y); return t === 1 || t === 2; }
  function freeCell(c, r) { const t = cellVal(c, r); return t !== 1 && t !== 2; }

  function tankFree(x, y, rad) {
    if (x < rad || y < rad || x > W - rad || y > H - rad) return false;
    if (solidPt(x, y)) return false;
    const rr = rad + 1.5;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (solidPt(x + Math.cos(a) * rr, y + Math.sin(a) * rr)) return false;
    }
    return true;
  }

  function freeDist(angle, maxD) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let d = 10; d <= maxD; d += 10) {
      if (!tankFree(me.x + dx * d, me.y + dy * d, tankR)) return d - 10;
    }
    return maxD;
  }

  function lineTankFree(x0, y0, x1, y1) {
    const d = dist(x0, y0, x1, y1);
    const n = Math.max(1, Math.ceil(d / 11));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      if (!tankFree(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, tankR)) return false;
    }
    return true;
  }

  // DDA 射线：钢墙/边界反弹，砖墙吸收
  function castRay(ox, oy, dx, dy, maxDist) {
    let tb = Infinity, bnx = 0, bny = 0;
    if (dx > 1e-9) { tb = (W - ox) / dx; bnx = -1; }
    else if (dx < -1e-9) { tb = -ox / dx; bnx = 1; }
    let ty = Infinity, tnx = 0, tny = 0;
    if (dy > 1e-9) { ty = (H - oy) / dy; tny = -1; }
    else if (dy < -1e-9) { ty = -oy / dy; tny = 1; }
    if (ty < tb) { tb = ty; bnx = tnx; bny = tny; }
    const boundHit = tb < maxDist;
    if (boundHit) maxDist = tb;

    let c = Math.floor(ox / TS), r = Math.floor(oy / TS);
    const sx = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
    const sy = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
    let tmx = sx > 0 ? ((c + 1) * TS - ox) / dx : (sx < 0 ? (c * TS - ox) / dx : Infinity);
    let tmy = sy > 0 ? ((r + 1) * TS - oy) / dy : (sy < 0 ? (r * TS - oy) / dy : Infinity);
    const tdx = sx !== 0 ? Math.abs(TS / dx) : Infinity;
    const tdy = sy !== 0 ? Math.abs(TS / dy) : Infinity;
    for (let i = 0; i < 80; i++) {
      let t, nx, ny;
      if (tmx < tmy) { t = tmx; tmx += tdx; c += sx; nx = -sx; ny = 0; }
      else { t = tmy; tmy += tdy; r += sy; nx = 0; ny = -sy; }
      if (t > maxDist) break;
      const v = cellVal(c, r);
      if (v === 1) return { t, type: 'steel', nx, ny };
      if (v === 2) return { t, type: 'brick', nx, ny };
    }
    return boundHit
      ? { t: maxDist, type: 'bound', nx: bnx, ny: bny }
      : { t: maxDist, type: 'none', nx: 0, ny: 0 };
  }

  function traceShot(ox, oy, dx, dy, mb, maxLen) {
    const segs = [];
    let x = ox, y = oy, left = maxLen, total = 0;
    for (let b = 0; b <= mb; b++) {
      const hit = castRay(x, y, dx, dy, left);
      const ex = x + dx * hit.t, ey = y + dy * hit.t;
      segs.push({ x0: x, y0: y, x1: ex, y1: ey, dirX: dx, dirY: dy, len: hit.t });
      total += hit.t; left -= hit.t;
      if ((hit.type === 'steel' || hit.type === 'bound') && b < mb) {
        const dot = dx * hit.nx + dy * hit.ny;
        dx -= 2 * dot * hit.nx; dy -= 2 * dot * hit.ny;
        x = ex + dx * 0.6; y = ey + dy * 0.6;
        left -= 0.6;
      } else break;
    }
    return { segs, total, bounces: segs.length - 1 };
  }

  function trajPoint(tr, s) {
    let acc = 0;
    for (let i = 0; i < tr.segs.length; i++) {
      const g = tr.segs[i];
      if (acc + g.len >= s) {
        const u = clamp((s - acc) / Math.max(1e-6, g.len), 0, 1);
        return { x: g.x0 + (g.x1 - g.x0) * u, y: g.y0 + (g.y1 - g.y0) * u };
      }
      acc += g.len;
    }
    const last = tr.segs[tr.segs.length - 1];
    return { x: last.x1, y: last.y1 };
  }

  function closestOnTraj(tr, px, py) {
    let bestD = Infinity, bestS = 0;
    let acc = 0;
    for (const g of tr.segs) {
      const vx = g.x1 - g.x0, vy = g.y1 - g.y0, l2 = vx * vx + vy * vy;
      let u = l2 > 0 ? ((px - g.x0) * vx + (py - g.y0) * vy) / l2 : 0;
      u = clamp(u, 0, 1);
      const d = dist(px, py, g.x0 + vx * u, g.y0 + vy * u);
      if (d < bestD) { bestD = d; bestS = acc + u * g.len; }
      acc += g.len;
    }
    return { d: bestD, s: bestS };
  }

  // 沿弹道弧长迭代求解真实飞行时间，再比较「届时弹丸位置」与「届时敌人位置」
  function evalAngle(angle, e) {
    const tr = traceShot(me.x, me.y, Math.cos(angle), Math.sin(angle), maxBounces, 1180);
    const tol = (e.radius || tankR) + bulletR - 1;
    let t = clamp(dist(me.x, me.y, e.x, e.y) / bSpeed, 0.02, 1.8);
    for (let k = 0; k < 3; k++) {
      const px = e.x + (e.vx || 0) * t, py = e.y + (e.vy || 0) * t;
      const c = closestOnTraj(tr, px, py);
      t = clamp(c.s / bSpeed, 0.02, 1.8);
    }
    const px = e.x + (e.vx || 0) * t, py = e.y + (e.vy || 0) * t;
    const pt = trajPoint(tr, bSpeed * t);
    const err = dist(pt.x, pt.y, px, py) - tol;
    return { angle, err, hit: err <= 0, len: tr.total, tr, px, py, t };
  }

  function mirrorAngle(fn, e) {
    const m0 = fn(e.x, e.y);
    const len = dist(me.x, me.y, m0.x, m0.y);
    const t = Math.min(1.6, len / bSpeed);
    const m = fn(e.x + (e.vx || 0) * t, e.y + (e.vy || 0) * t);
    return Math.atan2(m.y - me.y, m.x - me.x);
  }

  function steelMirrors(e) {
    const out = [];
    const cands = [];
    const mx = (me.x + e.x) * 0.5, my = (me.y + e.y) * 0.5;
    const ex = e.x - me.x, ey = e.y - me.y, el = Math.max(1, Math.hypot(ex, ey));
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < A.cols; c++) {
        if (cellVal(c, r) !== 1) continue;
        const cx = (c + 0.5) * TS, cy = (r + 0.5) * TS;
        if (dist(me.x, me.y, cx, cy) > 330 || dist(e.x, e.y, cx, cy) > 430) continue;
        const perp = Math.abs((cx - mx) * (-ey / el) + (cy - my) * (ex / el));
        if (perp > 175) continue;
        cands.push({ c, r, perp });
      }
    }
    cands.sort((a, b) => a.perp - b.perp);
    for (let k = 0; k < Math.min(8, cands.length); k++) {
      const { c, r } = cands[k];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
      const faces = [
        { d: Math.abs(x0 - me.x), fn: (x, y) => ({ x: 2 * x0 - x, y }) },
        { d: Math.abs(x1 - me.x), fn: (x, y) => ({ x: 2 * x1 - x, y }) },
        { d: Math.abs(y0 - me.y), fn: (x, y) => ({ x, y: 2 * y0 - y }) },
        { d: Math.abs(y1 - me.y), fn: (x, y) => ({ x, y: 2 * y1 - y }) }
      ];
      faces.sort((a, b) => a.d - b.d);
      out.push(mirrorAngle(faces[0].fn, e));
      out.push(mirrorAngle(faces[2].fn, e));
    }
    return out;
  }

  const enemies = (S.enemies || []).filter(e => e && e.hp > 0);
  const lockAge = S.tick - M.lockTick;
  const lockBonus = M.lockId ? Math.max(12, 65 - lockAge * 0.85) : 0;
  let best = null;
  const ranked = enemies.map(e => {
    const d = dist(me.x, me.y, e.x, e.y);
    const aimAtMe = Math.abs(wrap((e.turretAngle || 0) -
      Math.atan2(me.y - e.y, me.x - e.x))) < 0.26;
    const base = 130 - d * 0.30 + ((e.maxHp || 100) - e.hp) * 0.45
      - (e.shield > 0 ? 48 : 0) + (aimAtMe ? 32 : 0)
      + (e.hp <= 14 ? 65 : 0) + (e.role === 'boss' ? 20 : 0);
    return { e, d, base };
  }).sort((a, b) => b.base - a.base);
  const deep = ranked.slice(0, 5);
  if (M.lockId && !deep.some(r => r.e.id === M.lockId)) {
    const lr = ranked.find(r => r.e.id === M.lockId);
    if (lr) deep.push(lr);
  }
  for (const r of deep) {
    const e = r.e, d = r.d, base = r.base;
    const seen = new Set();
    const consider = res => {
      if (!res) return;
      const key = Math.round(wrap(res.angle) * 55);
      if (seen.has(key)) return;
      seen.add(key);
      const q = base + (e.id === M.lockId ? lockBonus : 0)
        + (res.hit ? 140 : 0) - res.err * 3.5
        - res.len * 0.025 - res.tr.bounces * 14;
      if (!best || q > best.q) best = { q, e, d, angle: res.angle, res };
    };
    const t0 = clamp(d / bSpeed, 0.02, 1.8);
    const a0 = Math.atan2(e.y + (e.vy || 0) * t0 - me.y,
                          e.x + (e.vx || 0) * t0 - me.x);
    const r0 = evalAngle(a0, e);
    const a1 = Math.atan2(r0.py - me.y, r0.px - me.x);
    consider(r0);
    consider(evalAngle(a1, e));
    consider(evalAngle(a1 + 0.018, e));
    consider(evalAngle(a1 - 0.018, e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x: -x, y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x: 2 * W - x, y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x, y: -y }), e), e));
    consider(evalAngle(mirrorAngle((x, y) => ({ x, y: 2 * H - y }), e), e));
    const sm = steelMirrors(e);
    for (const a of sm) consider(evalAngle(a, e));
  }

  if (best) {
    if (best.e.id !== M.lockId) { M.lockId = best.e.id; M.lockTick = S.tick; }
  } else M.lockId = null;

  // 炮塔按角速度限幅，稳定后再开火
  const ideal = best ? best.angle : (enemies.length
    ? Math.atan2(enemies[0].y - me.y, enemies[0].x - me.x)
    : (me.turretAngle || 0));
  if (M.aim == null) M.aim = me.turretAngle || 0;
  const slew = (C.turretTurnRate || 6.5) * dt * 0.92;
  M.aim = wrap(M.aim + clamp(wrap(ideal - M.aim), -slew, slew));
  const aimAngle = M.aim;
  const settled = Math.abs(wrap(ideal - M.aim)) < 0.035;

  let fire = false;
  if (best && best.res.hit && settled && S.tick - M.lastFireTick >= cdFrames) {
    let dup = false, ownLive = 0;
    for (const b of S.bullets || []) {
      if (b.owner !== me.id) continue;
      if (b.life > 0.1) ownLive++;
      if (Math.abs(wrap(Math.atan2(b.vy, b.vx) - aimAngle)) < 0.055 &&
          dist(b.x, b.y, me.x, me.y) < 420) dup = true;
    }
    if (!dup && ownLive < 3) {
      fire = true;
      M.lastFireTick = S.tick;
    }
  }

  // 躲避来弹（含其剩余反弹），并采样短时弹道供走位评分
  let dxD = 0, dyD = 0, dodgeUrg = 0;
  const bulletSamples = [];
  for (const b of S.bullets || []) {
    if (b.owner === me.id) continue;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 1) continue;
    const rem = clamp((b.maxBounces != null ? b.maxBounces : maxBounces) - (b.bounces || 0), 0, 2);
    const tr = traceShot(b.x, b.y, b.vx / spd, b.vy / spd, rem, 430);
    let acc = 0, bestD = Infinity, bs = null, btt = 0, bcx = 0, bcy = 0;
    for (const s of tr.segs) {
      const l2 = s.len * s.len;
      let u = l2 > 0 ? ((me.x - s.x0) * (s.x1 - s.x0) + (me.y - s.y0) * (s.y1 - s.y0)) / l2 : 0;
      u = clamp(u, 0, 1);
      const cx = s.x0 + u * (s.x1 - s.x0), cy = s.y0 + u * (s.y1 - s.y0);
      const d = dist(me.x, me.y, cx, cy);
      const tt = (acc + u * s.len) / spd;
      if (d < bestD && tt < 0.85) { bestD = d; bs = s; btt = tt; bcx = cx; bcy = cy; }
      const steps = Math.max(1, Math.ceil(s.len / 24));
      for (let i = 1; i <= steps; i++) {
        const uu = i / steps;
        const t = (acc + uu * s.len) / spd;
        if (t > 0.6) break;
        bulletSamples.push({ x: s.x0 + (s.x1 - s.x0) * uu, y: s.y0 + (s.y1 - s.y0) * uu, t });
      }
      acc += s.len;
    }
    const danger = tankR + bulletR + 15;
    if (bs && bestD < danger) {
      const w = (1 - bestD / danger) * (1 - btt / 0.85);
      let px = -bs.dirY, py = bs.dirX;
      if (px * (me.x - bcx) + py * (me.y - bcy) < 0) { px = -px; py = -py; }
      dxD += px * w * 3.2; dyD += py * w * 3.2;
      dodgeUrg = Math.max(dodgeUrg, w);
    }
  }

  function dirDanger(a) {
    let s = 0;
    const vx = Math.cos(a) * 105, vy = Math.sin(a) * 105;
    for (let k = 1; k <= 3; k++) {
      const t = k * 0.15;
      const fx = me.x + vx * t, fy = me.y + vy * t;
      for (let i = 0; i < bulletSamples.length; i++) {
        const q = bulletSamples[i];
        if (Math.abs(q.t - t) > 0.085) continue;
        const d = dist(fx, fy, q.x, q.y);
        if (d < 28) s += (28 - d) / 28 * (1.1 / k);
      }
    }
    return s;
  }

  // 安全区
  const safeR = Math.max(24, Z.radius - (tankR + 14));
  const dz = dist(me.x, me.y, Z.x, Z.y);
  let ux = 0, uy = 0, urgent = 0;
  if (Z.active !== false && dz > safeR) {
    const w = 2.2 + Math.min(3.5, (dz - safeR) / 28);
    ux += (Z.x - me.x) / Math.max(1, dz) * w;
    uy += (Z.y - me.y) / Math.max(1, dz) * w;
    urgent = Math.max(urgent, 1.5);
  } else if (dz > safeR - 35) {
    const w = 0.18;
    ux += (Z.x - me.x) / Math.max(1, dz) * w;
    uy += (Z.y - me.y) / Math.max(1, dz) * w;
  }

  // Dijkstra 寻路
  function cellScale(c, r) {
    const v = cellVal(c, r);
    return v === 3 ? 0.55 : (v === 4 ? 1.45 : 1);
  }
  function wallPen(c, r) {
    let n = 0;
    if (!freeCell(c + 1, r)) n++;
    if (!freeCell(c - 1, r)) n++;
    if (!freeCell(c, r + 1)) n++;
    if (!freeCell(c, r - 1)) n++;
    return n * 0.09;
  }
  function findPath(sx, sy, gx, gy) {
    const cols = A.cols, rows = A.rows, N = cols * rows;
    const sc = clamp(Math.floor(sx / TS), 0, cols - 1), sr = clamp(Math.floor(sy / TS), 0, rows - 1);
    let gc = clamp(Math.floor(gx / TS), 0, cols - 1), gr = clamp(Math.floor(gy / TS), 0, rows - 1);
    if (!freeCell(gc, gr)) {
      let ok = false;
      for (let rad = 1; rad <= 4 && !ok; rad++) {
        for (let dr = -rad; dr <= rad && !ok; dr++) {
          for (let dc = -rad; dc <= rad && !ok; dc++) {
            if (freeCell(gc + dc, gr + dr)) { gc += dc; gr += dr; ok = true; }
          }
        }
      }
      if (!ok) return null;
    }
    const gIdx = gr * cols + gc, sIdx = sr * cols + sc;
    const cost = new Float32Array(N); cost.fill(1e9);
    const prev = new Int32Array(N); prev.fill(-1);
    const heap = [];
    const push = (i, f) => {
      heap.push({ i, f }); let k = heap.length - 1;
      while (k > 0) { const p = (k - 1) >> 1; if (heap[p].f <= heap[k].f) break;
        const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let k = 0;
        for (;;) {
          const l = k * 2 + 1, r = l + 1; let m = k;
          if (l < heap.length && heap[l].f < heap[m].f) m = l;
          if (r < heap.length && heap[r].f < heap[m].f) m = r;
          if (m === k) break;
          const t = heap[k]; heap[k] = heap[m]; heap[m] = t; k = m;
        }
      }
      return top;
    };
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    cost[sIdx] = 0; push(sIdx, 0);
    while (heap.length) {
      const cur = pop();
      if (cur.f > cost[cur.i] + 1e-5) continue;
      if (cur.i === gIdx) break;
      const cc = cur.i % cols, cr = (cur.i - cc) / cols;
      for (const [dc, dr] of dirs) {
        const nc = cc + dc, nr = cr + dr;
        if (!freeCell(nc, nr)) continue;
        if (dc && dr && (!freeCell(cc + dc, cr) || !freeCell(cc, cr + dr))) continue;
        const step = (dc && dr ? 1.4142 : 1) / cellScale(nc, nr) + wallPen(nc, nr);
        const ni = nr * cols + nc, nf = cur.f + step;
        if (nf < cost[ni]) { cost[ni] = nf; prev[ni] = cur.i; push(ni, nf); }
      }
    }
    if (prev[gIdx] < 0 && gIdx !== sIdx) return null;
    const path = [];
    let i = gIdx, guard = 0;
    while (i !== sIdx && i >= 0 && guard++ < N) {
      const c = i % cols, r = (i - c) / cols;
      path.push({ x: (c + 0.5) * TS, y: (r + 0.5) * TS });
      i = prev[i];
    }
    path.reverse();
    return path;
  }

  function findCover(en) {
    if (M.cover && S.tick - M.coverTick < 18 && tankFree(M.cover.x, M.cover.y, tankR)) return M.cover;
    M.coverTick = S.tick;
    let bestC = null, bestS = -Infinity;
    for (let r = 0; r < A.rows; r++) {
      for (let c = 0; c < A.cols; c++) {
        const v = cellVal(c, r);
        if (v !== 1 && v !== 2) continue;
        const cx = (c + 0.5) * TS, cy = (r + 0.5) * TS;
        const dme = dist(me.x, me.y, cx, cy);
        if (dme > 230 || dme < 42) continue;
        const den = dist(en.x, en.y, cx, cy);
        if (den < 70) continue;
        const nx = (cx - en.x) / den, ny = (cy - en.y) / den;
        const px = cx + nx * (TS * 0.72 + tankR), py = cy + ny * (TS * 0.72 + tankR);
        if (!tankFree(px, py, tankR)) continue;
        if (dist(px, py, Z.x, Z.y) > Math.max(30, Z.radius - 28)) continue;
        const sc = -dme * 0.8 + (v === 1 ? 40 : 0) + (den < 180 ? 25 : 0);
        if (sc > bestS) { bestS = sc; bestC = { x: px, y: py }; }
      }
    }
    M.cover = bestC;
    return bestC;
  }

  // 目标点：道具或掩体
  let goal = null, goalW = 0;
  if (urgent < 1.4 && S.pickups && S.pickups.length) {
    let pv = 0;
    for (const p of S.pickups) {
      const dp = dist(me.x, me.y, p.x, p.y);
      if (dp > 320) continue;
      if (dist(p.x, p.y, Z.x, Z.y) > Math.max(40, Z.radius - 25)) continue;
      let v = 0;
      if (p.type === 'heal') v = Math.max(0, (100 - me.hp) / 100) * 1.9;
      else if (p.type === 'shield') v = me.shield > 0 ? 0 : 1.5;
      else if (p.type === 'rapid') v = me.rapid ? 0 : 1.1;
      v /= (1 + dp / 160);
      if (v > pv) { pv = v; goal = { x: p.x, y: p.y }; }
    }
    if (pv < 0.35) goal = null;
    else goalW = Math.min(2.0, pv * 1.4);
  }

  const tgt = best ? best.e : (enemies.length ? enemies.reduce((a, b) =>
    dist(me.x, me.y, a.x, a.y) < dist(me.x, me.y, b.x, b.y) ? a : b) : null);
  const reloading = S.tick - M.lastFireTick < cdFrames * 0.75;
  const nearEnemies = enemies.reduce((n, e) => n + (dist(me.x, me.y, e.x, e.y) < 250 ? 1 : 0), 0);

  if (tgt && urgent < 1.4) {
    const d = dist(me.x, me.y, tgt.x, tgt.y);
    if (reloading && d < 300 && me.hp < 75 && !goal) {
      const cov = findCover(tgt);
      if (cov) { goal = cov; goalW = 2.0; }
    }
    if (nearEnemies >= 3 && me.hp <= 56 && !goal) {
      const cov = findCover(tgt);
      if (cov) { goal = cov; goalW = 2.3; }
    }
    if (S.tick - M.strafeTick > 24) {
      M.strafeTick = S.tick;
      const ax = (tgt.x - me.x) / Math.max(1, d), ay = (tgt.y - me.y) / Math.max(1, d);
      const a1 = Math.atan2(ax, -ay), a2 = Math.atan2(-ax, ay);
      const s1 = freeDist(a1, 105) + 35 * ((Z.x - me.x) / Math.max(1, dz) * (-ay) + (Z.y - me.y) / Math.max(1, dz) * ax);
      const s2 = freeDist(a2, 105) + 35 * ((Z.x - me.x) / Math.max(1, dz) * ay + (Z.y - me.y) / Math.max(1, dz) * (-ax));
      if (s1 > s2 + 15) M.strafeSign = 1;
      else if (s2 > s1 + 15) M.strafeSign = -1;
    }
    if (!goal) {
      const ax = (tgt.x - me.x) / Math.max(1, d), ay = (tgt.y - me.y) / Math.max(1, d);
      const radial = clamp((d - 215) / 140, -1, 1);
      const w = reloading && d < 330 ? 1.55 : 1.15;
      ux += (ax * radial * 0.7 - ay * M.strafeSign * 0.85) * w;
      uy += (ay * radial * 0.7 + ax * M.strafeSign * 0.85) * w;
    }
  }

  if (goal && urgent < 1.4) {
    if (!M.path || S.tick - M.pathTick > 12 || !M.pathGoal || dist(goal, M.pathGoal) > 55) {
      M.path = findPath(me.x, me.y, goal.x, goal.y);
      M.pathGoal = { x: goal.x, y: goal.y };
      M.pathTick = S.tick;
    }
    let tx = goal.x, ty = goal.y;
    if (M.path && M.path.length) {
      while (M.path.length > 1 && dist(me.x, me.y, M.path[0].x, M.path[0].y) < TS * 0.72) M.path.shift();
      let wp = M.path[0];
      for (let k = Math.min(3, M.path.length - 1); k >= 1; k--) {
        if (lineTankFree(me.x, me.y, M.path[k].x, M.path[k].y)) { wp = M.path[k]; break; }
      }
      tx = wp.x; ty = wp.y;
    }
    const dg = dist(me.x, me.y, tx, ty);
    ux += (tx - me.x) / Math.max(1, dg) * goalW;
    uy += (ty - me.y) / Math.max(1, dg) * goalW;
  }

  const units = enemies.concat(S.allies || []);
  for (const o of units) {
    const d = dist(me.x, me.y, o.x, o.y);
    if (d < 62 && d > 0.1) {
      const w = (62 - d) / 62 * 1.6;
      ux += (me.x - o.x) / d * w;
      uy += (me.y - o.y) / d * w;
    }
  }

  if (dodgeUrg > 0.35) { ux *= 0.45; uy *= 0.45; }
  ux += dxD * 2.6; uy += dyD * 2.6;

  let desiredAngle = Math.hypot(ux, uy) > 0.08 ? Math.atan2(uy, ux) : me.angle;
  if (M.escape > 0) {
    desiredAngle = M.escapeDir;
    M.escape--;
  } else {
    let bestS = -Infinity;
    const offs = [0, 0.3, -0.3, 0.65, -0.65, 1.05, -1.05, 1.5, -1.5, 2.2, -2.2, Math.PI];
    for (const off of offs) {
      const a = desiredAngle + off;
      const fd = freeDist(a, 78);
      const sc = Math.cos(off) * 1.8 + fd / 78 * 1.4
        - (fd < 25 ? 2 : 0) - dirDanger(a) * 2.2;
      if (sc > bestS) { bestS = sc; desiredAngle = a; }
    }
  }

  const diff = wrap(desiredAngle - me.angle);
  let move, turn;
  if (Math.abs(diff) <= 2.05) {
    turn = clamp(diff / 0.30, -1, 1);
    move = Math.max(0.25, Math.cos(diff));
  } else {
    const bd = wrap(desiredAngle + Math.PI - me.angle);
    turn = clamp(bd / 0.30, -1, 1);
    move = -Math.max(0.35, Math.cos(bd));
  }

  M.hist.push({ x: me.x, y: me.y });
  if (M.hist.length > 18) M.hist.shift();
  if (M.hist.length >= 18 && M.escape <= 0) {
    const first = M.hist[0];
    if (dist(me.x, me.y, first.x, first.y) < 7 && Math.abs(move) > 0.3) {
      M.stuck++;
      if (M.stuck >= 10) {
        let ba = me.angle, bf = -1;
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8, f = freeDist(a, 140);
          if (f > bf) { bf = f; ba = a; }
        }
        M.escapeDir = bf < 15 ? wrap(me.angle + Math.PI * 0.7) : ba;
        M.escape = 22; M.stuck = 0; M.hist.length = 0;
      }
    } else M.stuck = 0;
  }

  let say;
  if (!M.said && S.tick >= 30) { M.said = true; say = '二轮校准提前量，不白给一发'; }

  return { move, turn, aimAngle, fire, say };
}
```