## RAW COT 原始思考链

Let me analyze the data and design an improved controller.

Key facts from round 1:
- 81 shots, 19 hits (23.46%), 254 damage dealt, 400 taken, avg survival 21.13s (out of ~60s matches). Deaths at 927, 1368, 1608, 1169 ticks (15.5s, 22.8s, 26.8s, 19.5s).
- Zone damage only 2 — so zone wasn't the problem. The problem is dying early in fights, taking 400 damage.
- Big issue: I engage at avg 190px distance and take a lot of damage. glm-5-4 dealt 168 to me, gpt-6-2-sol 88. I dealt 0 damage to sol and astra despite them killing me 3 times total.
- Winners: astra avg speed 63.84 (slower than me 91), fires at 185px, hit rate 28.26%. sol hit 31.7%, 9 pickups. helium 86.8 speed.
- Key observation: winners move slower (63-66 px/s) but survive full matches. My avgSpeed 91 means I'm constantly driving into engagements. Being fast and orbiting at 250px standoff puts me in everyone's LOS.
- Fatal moments analysis: In match 1, at tick 780 hp 30, I kept moving forward toward enemies, took hits from multiple directions. At tick 900-927, 4-5 incoming bullets. I was in the middle of a crossfire. My "orbit" logic keeps me at 250px from primary while ignoring other enemies' LOS.
- In match 3, I died to zone at x=156 while zone center 560 — wait, zoneDamageTaken total 2 only. At tick 1605 hp 0.6, so zone barely hurt; actually match 3 death "安全区外持续掉血" — radius at t=26.8s = 665.7-268=397.7; dist from (560,360) to (156,340) = 404 > 397.7, so just outside. But hp went 30→16→2 mostly from bullets. Actually the recorded zone damage 2 total. So my telemetry counted only 2. Hmm, my stats.zone uses C.zoneDamagePerSec which is in modeConfig not constants → undefined → fallback 8. Whatever.

Main fix: survive. Reduce exposure. Key changes:

1. **Threat-aware positioning**: score candidate positions by number of enemies with LOS, weighted by their turret aim at me and their cooldown. Prefer positions with cover from non-target enemies. Currently combatGoal only penalizes LOS to other enemies by 14 max — too weak vs +42 for LOS to primary. Should heavily penalize being in LOS of enemies that are aiming at me / not the primary.

2. **Break LOS when hurt**: when hp < ~45 and no kill opportunity, retreat behind steel/brick relative to nearest threats, head to heal. Currently low hp increases standoff to 340 but still orbits in the open at 340px which is well within everyone's range (bullet life 5s * 360 = 1800px range). Distance doesn't save you; cover does. So low HP → seek cover / break LOS, not distance.

3. **Dodge**: current dodge simulates bullets 52 steps at 1/60 with bounce. threatR = 37. It seems to work somewhat but I took 400 damage. Improve: predict with my actual planned velocity, and use lateral dodge earlier (start when bestT < 0.6). Also add "don't drive into bullet path" — the desired direction blending can cancel dodge. Make dodge dominate: if urgent, override movement direction entirely with perpendicular escape.

4. **Fire discipline / accuracy**: 23% hit rate. Improve lead prediction: use enemy velocity from state (vx,vy given) plus history smoothing; the `err` scale reduces lead for erratic targets which is reasonable. Add: only fire when the predicted intercept path is clear along the whole flight AND target's predicted position uncertainty is low. Also account for turret turn delay properly (already iterative). One bug: `predictPoint` uses delay from turret rotation, but after computing ang we don't re-check; fine.

Actually a significant accuracy issue: allow = atan2(radius*0.8, dd) — at 200px, allow = atan(14.4/200)=0.072 rad. Turret turn rate 6.5 rad/s → per frame 0.108 rad. So we can overshoot the window between frames; we fire when err<allow which is fine. But the actual aimAngle command sets turret target; does the engine snap turret to aimAngle instantly or rotate at turretTurnRate? Likely rotates at limited rate. So firing when err<allow means the turret hasn't actually reached the angle yet! That's a big accuracy bug: we compute err between desired ang and current turretAngle, and fire if err < allow. If turret moves at 6.5 rad/s, in one frame it moves 0.108 rad, so err<0.072 means it will reach within a frame — probably ok. But the bullet spawns at current turretAngle, not the commanded one. If err is 0.07 at 200px, lateral offset = 14px, target radius 18 + bullet 3 = 21 → still hits marginally. Fine.

Better: require err < allow*0.6 and also predict where the turret will be next frame. Let's compute effective angle = turretAngle + clamp(norm(ang-turretAngle), ±turretTurnRate*dt) and require the residual after this frame's rotation to be small. That improves hit rate.

5. **Target selection**: prefer targets I can actually kill and that aren't aiming at me. Prior data: I dealt 0 damage to sol/astra (the top 2) — they're evasive. Prefer weaker/less evasive targets: doubao (65% hit rate but low), hy-4-flash (6.56% hit), kimi (0 kills). Actually better metric: prefer low-hp targets and targets whose err is low. Also prefer targets already engaged with someone else (their turret pointing away from me).

6. **Pickups**: I got heal 0, rapid 1, shield 1 across 4 matches. sol got 9. Heal is huge: 40 hp. Prioritize heal more aggressively when hp<70, and shield always (blocks a full 14 hit). Center heal at (560,360) is contested at spawn — but respawns every 7s. Lower the contested filter so I actually go for heals. Also value shield higher (30 → 45) since it's a free hit.

7. **Late game**: zone min radius 55 at 61s; matches ended ~60s. Winners survived to end. My goal should be: survive to top-4, then fight. Points: rank 1 = 12, rank 2 = 8... surviving longer is worth more than a kill (+3). So play conservatively early, let others fight, clean up.

Strategy: "third-party" — stay near cover at mid-range, only engage when target is distracted or low, avoid being the closest target of multiple enemies.

Let me now write the new controller carefully, keeping the good infrastructure (dijkstra field, rayClear, bounce aim) but changing decision logic.

Design:

- Compute threat map per enemy: `losToMe`, `aimAtMe` (turret angle vs bearing), `cooldown`, distance. Threat score = los ? (aimed ? 1.0 : 0.55) * rangeFactor : 0.
- `exposure(x,y)` = sum over enemies of LOS-weighted threat, plus incoming bullet proximity.
- Goal selection modes:
  - `zone`: if outside/near edge → move in (highest priority).
  - `heal`: if hp < 65 and heal reachable & not suicide.
  - `shield/rapid`: opportunistic if path safe and close.
  - `hunt`: if primary is killable (hp <= 28) and I have LOS and exposure acceptable → close in and finish.
  - `skirmish`: normal — pick a position with LOS to primary but minimal exposure to others, at 200-280px.
  - `hide`: if hp < 40 or exposure high and no good target → position with zero LOS to the most dangerous enemies, near zone center-ish, prefer behind steel.

Let me implement candidate generation more broadly: sample ring positions around me (radius 60,120,180) plus around primary, plus zone-center-ward points, plus points adjacent to walls. Score them.

Simplify: generate candidates from a coarse grid of open tiles within radius ~260 of me plus tiles near primary, evaluate ~40 candidates with a scoring function. Cost: rayClear per candidate per enemy is expensive. 40 candidates × 12 enemies × rayClear(~30 steps) = 14400 solidXY calls — that's fine within 16ms? Each solidXY is a few ops. ~15k ops fine. But we also do dijkstra occasionally. Previous maxMs 7.13. Let's budget: recompute goal every 10 ticks, and use deadline checks.

Let me limit: candidates ~28, enemies sorted by threat, only check LOS for the top 6 nearest enemies. rayClear step 12px instead of 9 for scoring (use a cheap version). That's 28×6×~20 steps×3 samples = 10k solidXY. OK.

Let me write cleaner code.

Key scoring for candidate c:
```
score = 0
- distance from me * 0.06 (prefer nearby, less travel exposure)
- mud penalty, boost bonus
- zone: if outside safeR → heavy penalty; bonus for being deeper inside when radius small
+ if LOS to primary and dist in [140, 330]: +50 (ability to shoot)
- exposure to others: for each other enemy e with LOS: -(weight) where weight = 30 * (aimed?1.5:1) * clamp(1 - d/500)
- if hp low: multiply exposure penalty ×2
+ cover adjacency small bonus
- bullet danger at c: for each incoming bullet, if predicted path passes within 30 of c → -40
- enemy proximity < 90 → -50
```
And when hp < 40 and no heal available, prefer zero-LOS positions (hide) — the exposure penalty naturally drives that since LOS-to-primary bonus is only +50 while 3 enemies exposure = -90.

Also important: **stop orbiting in the open**. The old code had an orbit branch that bypassed the goal field entirely and kept circling at standoff. That's what killed me — continuous motion in the open at 190px avg engagement. New: remove free-orbit; always drive to the scored goal, but add a small lateral jitter for evasion when a bullet is incoming. Actually strafing is valuable for dodging. Keep a light strafe only when currently in a good position (goal reached) and no urgent threat.

Hmm, but standing still makes you easy to lead. Winners avg speed 63-66 px/s — they move but less. Let's target ~60-75 avg speed: move at partial throttle when at goal, and reposition every ~20 ticks. Actually constant repositioning at 105px/s is what gave 91. Let's use throttle scaling: when close to goal (<40px), move = 0.35 and strafe slowly. That reduces avg speed and keeps me near cover.

Dodging: when a bullet will pass within ~26px within 0.5s, apply perpendicular impulse. Better approach: compute the escape vector perpendicular to bullet velocity, choose the side that's open and away from other bullets, and set move direction to that with full throttle, overriding goal. Also can use "speed change" dodge: if bullet leads my current velocity, stopping/reversing breaks the lead. Since enemies lead using my vx,vy, an abrupt perpendicular change is best.

Let me implement dodge as: find most urgent threat (min time with bestD < 30). Compute perpendicular unit to bullet velocity at closest approach; pick sign that (a) is not solid at 45px, (b) increases distance from bullet line. Set desired dir = perp * 1.0 + goalDir * 0.25. Full throttle. Also add hysteresis: keep dodge direction for ~10 ticks to avoid flip-flopping (memory.dodgeDir with expiry).

That's important — flip-flopping dodge = staying in the path. Old code recomputed each frame with normalized sum which could cancel. Add commitment.

Fire control improvements:
- Compute lead with velocity blend, iterate to converge on flight time including turret delay.
- Verify rayClear from muzzle to predicted point with margin 2 (bullet radius 3).
- Check that no other enemy is closer along the ray (avoid wasting? actually hitting anyone is fine, damage counts). Don't bother.
- Require turret alignment: predicted residual after this frame's rotation < allow.
- Don't fire if the shot would be blocked by brick unless breaking through is useful (durability 1 → shot breaks it, no damage; that's a wasted shot but opens path). Keep brick logic but only when durability<=1 and no better target.
- Bounce shots: only when target has no direct LOS and the bounce geometry is verified with margin. Ricochet gave 8 hits/112 damage — that's actually 44% of my damage! Wait, ricochetHits 8, ricochetDamage 112 out of 254 total. That's good. Keep bounce aiming, maybe expand: also consider steel wall mirrors, not just arena borders. The old bounceAim only mirrors arena borders. Adding steel tile faces would give more options. Let me add steel-tile reflection: for each steel tile near the line... that's expensive. Simpler: mirror across the 4 arena borders (already) plus mirror across nearby steel tile edges. I can collect steel tiles within 300px of me, and for each of its 4 faces, mirror the target point and check the reflection point lies on that face segment and both legs clear. Limit to ~12 nearest steel tiles, 4 faces = 48 checks × 2 rayClear. Only do this when no direct shot and cooldown ready. Budget ok if limited.

Actually, ricochet hits were 8 of 19 hits — strong. Let's invest there but keep it cheap: only compute when direct is blocked and cooldown <= 0.15.

Hmm wait — is that right? ricochetHits 8 with ricochetDamage 112 = 8×14. And total hits 19, damage 254 (254/14 = 18.1). So yes, 8 of ~18 hits were bounces. Interesting — my bounce aim works well. Keep and extend.

But careful: bounce shots at long range have more error. It worked, keep.

Target selection revision:
```
score = base
 + (100 - hp) * 0.5
 + (hp <= 14 ? 90 : hp <= 28 ? 35 : 0)
 + los ? 45 : (bounceAvailable ? 10 : -30)
 - shield ? 35
 - err * 25   (erratic movers harder)
 + turret pointing away from me ? 18 : -10   (free shot vs duel)
 - distance * 0.06
 + outside zone ? 12
```
Also add a "focus" bonus to keep the same target for ~40 ticks to avoid turret thrash (memory.focusId). Turret switching costs alignment time → wasted shots. Add +25 for current focus if still valid.

Also avoid targeting the top dogs when I'm low: not needed explicitly; err term handles it.

Radio: keep short telemetry, and a taunt. Say limit 24 chars.

Now let me also handle: `memory.stats.pick` was referenced but not initialized (undefined++ → NaN). Minor; fix by initializing.

Zone handling: zoneDamageTaken only 2, so it was fine. But match 3 I died at edge. Keep strong zone priority: if zd > radius - 60, head inward. Also as radius shrinks below ~150, positioning must be near center; cover becomes scarce; then it's a brawl — prioritize heal/shield and shoot the lowest hp.

Let me write the final code.

Structure:

```js
function think(state, memory) {
  const me = state.self; if (!me) return {move:0,turn:0,fire:false};
  ... helpers ...
  // per-frame: update histories, threats
  // decide mode & goal every 8 ticks or when invalid
  // path follow
  // dodge override
  // drive
  // aim & fire
  // say
}
```

Let me be careful about the deadline (16ms). Use performance.now budget 11ms, and skip expensive parts when exceeded.

Detailed code:

```js
const nowMs = ...;
const t0 = nowMs(); const deadline = t0 + 11;
```

Grid helpers same as before.

`losXY(x0,y0,x1,y1,margin,step)` — parameterized step for cheap scoring.

Threat list build each frame:
```js
const foes = enemies.map(e => {
  const d = hyp(...);
  const bearing = atan2(me.y-e.y, me.x-e.x);
  const aimed = Math.abs(norm((e.turretAngle||0) - bearing));
  const los = d < 620 ? losXY(e.x,e.y,me.x,me.y,2,12) : false;
  const threat = los ? (d<420?1:0.5) * (aimed<0.35?1.6:aimed<0.8?1.0:0.6) * (1 - d/700) : 0;
  return {e, d, los, aimed, threat, bearing};
});
```
That's 12 rayClear per frame at step 12 → ~12 × 30 × 3 = 1080 solidXY. Fine.

Exposure at candidate: reuse a function that computes LOS from candidate to each of top-N foes.

Let me cap foes considered for candidate scoring to 6 highest threat (plus primary).

Candidate generation:
```js
function candidates() {
  const list = [];
  // rings around me
  for (const R of [70, 140, 210]) for (let k=0;k<8;k++) { ang = k/8*TAU + phase; push(me.x+cos*R, me.y+sin*R); }
  // around primary at engagement range
  if (primary) for (let k=0;k<8;k++){ ang=...; push(primary.x+cos*220, primary.y+sin*220); }
  // toward zone center
  push(me.x + (zone.x-me.x)*0.35, ...)
  // current goal
  ...
}
```
That's 24+8+2 = 34. Each scored with up to 6 LOS checks → 204 rayClear at step 14 → 204×20×3 ≈ 12k solidXY every 8 ticks. Acceptable.

Actually to be safe, use step 16 for candidate LOS with margin 0 (center line only) — cheaper and adequate for exposure estimation. 204 × 15 = 3k calls. Good.

Scoring:
```js
function scorePos(x,y) {
  const i = idxOf(x,y); if (i<0||!openIdx(i)) return -1e9;
  // require some clearance: check 4 offsets at 16px
  if (solidXY(x+16,y)&&solidXY(x-16,y)) return -1e9; ... (avoid tight pockets)
  let s = 0;
  const v = valIdx(i);
  if (v===3) s -= 30; if (v===4) s += 10;
  const zd = hyp(x-zone.x, y-zone.y);
  if (zOn) { if (zd > zone.radius - 30) return -1e9; s += clamp((safeR - zd)*0.03, -20, 8); }
  const dm = hyp(x-me.x,y-me.y);
  s -= dm * 0.07;
  // path cost: if not directly reachable, penalize
  if (!losXY(me.x,me.y,x,y,14,14)) s -= 18;
  let exp = 0, canShoot = false;
  for (const f of topFoes) {
    const d = hyp(x-f.e.x, y-f.e.y);
    if (d < 80) s -= 60;
    if (d > 560) continue;
    const l = losXY(x,y,f.e.x,f.e.y,0,16);
    if (!l) continue;
    if (f.e === primary && d>120 && d<380) canShoot = true;
    else exp += (f.aimed<0.5?1.5:1) * clamp(1 - d/560, 0.1, 1) * 34;
  }
  if (canShoot) s += 46;
  s -= exp * (me.hp < 45 ? 2.0 : 1.0);
  ...
}
```
Wait: `f.aimed` is aim at *me*, not at candidate. Approximation fine; recompute bearing to candidate cheaply: `aimedC = |norm(f.e.turretAngle - atan2(y-f.e.y, x-f.e.x))|`. Cheap, do it.

Also cover bonus: count solid neighbors (adjacency) — being next to a wall means you can duck behind. +5 each up to 2.

Bullet danger at candidate: for the top 3 urgent bullets, check distance from candidate to bullet's straight-line path over next 0.6s; if < 28 → -45. Cheap approximation ignoring bounces.

Mode logic:
```js
const hurt = me.hp < 45;
const healTarget = pick heal if hp<=70 and reachable within reasonable time and not heavily contested
```
Let me make pickups more attractive: shield value 40 (blocks 14 dmg + lets me trade), heal value = missing hp capped 40, scaled ×1.6 when hp<50. rapid 24 only if hp>50.

Contested check: enemy much closer (ed < d - 60) and ed < 160 → skip unless hp<30 and heal.

Distance limit 500, and require pickup inside zone.radius-30.

Choose pickup if `val/(1+cost/260)` beats a threshold, or if hp<50 and heal exists → strong priority.

Simplify: compute best pickup score; compute best combat position score; if pickup exists and (hp<55 or type shield or score high) → go pickup. I'll just do: if heal and hp<=70 → go (unless path exposure insane). If shield and no shield and dist<380 → go. If rapid and hp>60 and dist<300 → go. Otherwise combat/hide.

That's deterministic and simple. But going for heal across the map at hp 65 could be bad. Add: only if travel time < ~3.5s (dist < 350) or hp < 35 (any distance within zone).

Hide mode: when hurt and no heal and exposure high → the position scoring with exp×2 already picks cover. Good, no separate mode needed. But also: when hurt, don't shoot? No — shooting is fine, it's free damage; keep firing whenever aligned.

Engagement range: I'll allow 130–360. Closer = higher hit rate but more exposure. Given bullet speed 360 and enemy speed 105, at 200px flight 0.55s, lead error large. At 140px flight 0.39s. Hit rate improves close. Winners fire at ~185. Keep preferred 200.

Now drive: 
```js
const want = atan2(dy,dx); diff = norm(want - me.angle);
if (|diff| > 2.0) { move=-1; turn=clamp(norm(diff+PI)*2.4,...) } else { move = ..., turn = clamp(diff*2.6) }
```
Throttle: `const distToGoal = hyp(goal - me)`. If distToGoal < 45 and !urgent → move = clamp(move,0,0.4) plus strafe. Actually if we're at the goal and it's a good spot, we want small oscillation to avoid being led. Let's add: when at goal and no urgent threat, desired dir = perpendicular to primary bearing (strafe) at throttle 0.45, flipping every ~45 ticks, but only if the strafe direction stays open and doesn't increase exposure much (check solid at 40px and 70px). This gives avg speed ~50-70. 

But careful: strafing at the goal could drift into the open. Since goal rescoring every 8 ticks re-evaluates exposure, drift gets corrected. OK.

Stuck detection: keep, but improve — if blocked, try reverse with turn toward open side. Keep simple version.

Also add wall avoidance in drive: if solid ahead at 30px in current heading and move>0, reduce move and increase turn. The path field handles most.

Aim/fire:

```js
function intercept(t, extraDelay) {
  const v = velOf(t);
  let T = hyp(t.x-me.x,t.y-me.y)/bs + extraDelay;
  let px=t.x, py=t.y;
  for (let k=0;k<5;k++){
    px = t.x + v.x*T*lead; py = t.y + v.y*T*lead;
    // clamp to arena & don't predict into walls
    if (solidXY(px,py)) { // shorten
       ... binary reduce T until open, max 3 tries
    }
    const nt = hyp(px-me.x,py-me.y)/bs + extraDelay;
    if (Math.abs(nt-T)<0.01){T=nt;break;} T=nt;
  }
  return {x:px,y:py,T};
}
```
lead scale from err: clamp(1 - err*1.2, 0.4, 1).

Then turret delay iteration: need = |norm(ang - turretAngle)| / turretRate; feed as extraDelay; 3 iterations.

Fire condition:
```js
const residual = Math.abs(norm(ang - turretAfterFrame));
allow = atan2((target.radius+2)*0.85, dist)  // ~ atan(17/d)
fire if cooldown<=0.02 && residual < allow && pathClear
```
where turretAfterFrame = turretAngle + clamp(norm(ang-turretAngle), -rate*dt, rate*dt).

Hmm, but does the engine apply aimAngle instantly? Unknown. Using turretAfterFrame is safer under rate-limited assumption; if instant, residual is even smaller. Either way requiring residual small is conservative and correct. But if the engine is instant and rate-limit assumption makes us wait extra frames, we lose fire opportunities slightly. With rate 6.5 rad/s and dt 1/60, one frame covers 0.108 rad; typical residual after alignment is small anyway. Fine.

Also add: don't fire at a target that will be blocked mid-flight by a moving enemy? Ignore.

Add friendly-fire check: ffa, all enemies. Fine.

Bounce aim extension with steel tiles:
```js
function bounceAim(px,py) {
  // arena borders (mirror at 3 and W-3 etc.)
  // steel faces: gather steel tiles within 340 of me (cache per 20 ticks)
}
```
Cache steel face list in memory, rebuilt when field rebuilt or every 30 ticks. Each face: {axis:'x'|'y', v: coordinate, lo, hi} where the face is exposed (adjacent tile open). Mirror target across face line, compute intersection param t along me→mirrored, check 0.05<t<0.95, intersection within [lo,hi] and within arena, both legs clear (rayClear with margin 3), total path < 760. Choose shortest.

Number of steel tiles on maps could be ~40; faces ~60. Within 340px maybe 20 tiles → 40 faces. Each needs 2 rayClear (~25 steps each) → 2000 solidXY. Only when direct blocked & cooldown ready (every ~50 ticks). Fine.

Important: bullets bounce off steel and arena borders. Brick absorbs (no bounce). So only steel faces. Also need the reflection to be physically valid: the incoming leg must approach the face from the open side. Check that the tile adjacent on the open side is where we are: i.e., for face at x=v with open side sign s, require me.x on side s and target on side s. Mirroring handles that automatically if both are on the same side; verify `sign(me.x - v) === sign(px - v)` for x-axis faces. Yes—if target is on the other side of the wall, the mirror trick gives a bogus path. Add that check. Same for arena borders (both inside, fine).

Also the bounce point must be exactly on the steel surface; bullet radius 3 means it reflects slightly before. Use offset of 3px toward the open side when checking clearance. Minor.

Let me now write it all out. I'll aim for correctness and reasonable length.

One more: `memory.pending` hit attribution — keep for telemetry.

Also handle rulesVersion change → reset caches (key includes rulesVersion). Good.

Let me write the code.

Also the review section: pick one thing that really mattered. Numbers: 81 shots 19 hits (23.46%), 400 damage taken vs 254 dealt, avg survival 21.13s out of ~60s, zone damage only 2. So the loss wasn't the zone — it was standing in open crossfire. Evidence: match1 tick900 snapshot had 4 incoming bullets from 4 different bots while my command was move:1 (full ahead) toward them; match4 tick1065-1080 had 4 incoming and I was at 105 speed then stuck at wall (speed 1.61, nearWall true) and lost 28hp in 15 ticks. avgEngagementDistance 190.83 with avgSpeed 91 — I was the fastest-moving target in the lobby (winners 63-66).

Concrete admission: my "orbit at standoff" logic ignored non-primary enemies' LOS (penalty only 14 vs +42 for primary LOS), so I picked spots visible to 3-4 bots. And low HP increased distance (340px) instead of seeking cover — distance doesn't help when bullet range is 1800px.

Also: 0 damage dealt to sol and astra while they killed me 3 times — I was shooting at evasive top targets. New target scoring penalizes erratic movers and prefers turret-away targets.

Verification next round: avgSurvival > 35s, damageTaken < 250, hitRate > 30%, avgSpeed 65-80, and check exposure via "how many enemies had LOS at death" from fatal snapshots (want ≤2).

Notes file: write full notes.md content with these principles.

Say: ≤24 chars, e.g. "上把站太亮，这把躲墙后" (11 chars). And a callout to sol: "sol，反弹账该结了" .

Let me write final code carefully now.

Also the review section: pick one thing that really mattered.

I need to double check `losXY` margin sampling and `solidXY` for out-of-bounds returns true — for exposure checks from candidate to enemy that's fine.

Edge: enemies list may be empty → primary null → goal = zone center-ish, aim at zone center. Fine.

Let me write.

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };
  const arena = state.arena, rules = state.rules, C = state.constants || {}, sc = state.scenario || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const tick = state.tick, dt = state.dt || C.dt || 1/60;
  const TAU = Math.PI*2;
  const nowMs = ...;
  const deadline = nowMs() + 11;
  ...
}
```

Careful with C.mudSpeedScale — it's in modeConfig; use arena.tiles.mudSpeedScale.

Write buildBase same as before but with zone penalty updated.

I'll keep dijkstra as is (it worked, stuckRatio 1.3%).

pathWaypoint same.

Now let me produce the final answer with sections. Keep the prose tight but substantive.

For the fire decision I also want to avoid firing when a brick blocks (blockedShotRatio 1.23% — low, fine).

Let me finalize candidate scoring constants and write everything.

One concern: `scorePos` rejects candidates outside `zone.radius - 30`. Early on radius 665 so most of the arena is fine. Late radius 55 → safeR = max(28, 55-55)=28, and candidates must be within radius-30 = 25 of center. Very tight — few open tiles. If no candidate passes, fallback to zone center direction. Need fallback: if best score is -1e9, use goal = point toward zone center at 0.5*radius. Handle.

Also `safeR = Math.max(28, zone.radius - 55)` — with radius 55, safeR=28. The bonus term clamp((safeR-zd)*0.03,-20,8) fine.

Let me make the zone constraint `zd > zone.radius - 26` reject, and when radius < 90 use `zone.radius - 12`.

Write it.

For strafe-at-goal: implement inside drive section:
```js
const dGoal = hyp(goal.x-me.x, goal.y-me.y);
if (!urgent && dGoal < 48 && kind !== 'zone' && kind !== 'pickup') {
  // small strafe
  if (tick - memory.strafeTick > 42) { memory.strafe = -memory.strafe; memory.strafeTick = tick; }
  let sx, sy;
  if (primary) { const rx=(me.x-primary.x)/max(1,pDist), ry=...; sx=-ry*memory.strafe; sy=rx*memory.strafe; }
  else { sx=Math.cos(memory.phase+tick*0.01); sy=Math.sin(...); }
  if (!solidXY(me.x+sx*40, me.y+sy*40) && !solidXY(me.x+sx*70,me.y+sy*70) && (!zOn || hyp(me.x+sx*60-zone.x, me.y+sy*60-zone.y) < zone.radius-24)) {
    dx = sx*0.9 + dx*0.25; dy = sy*0.9 + dy*0.25; throttleCap = 0.5;
  } else { throttleCap = 0.25; }
}
```
Hmm dx,dy at goal is near-zero anyway. Set dx=sx, dy=sy and cap move 0.5.

Then normalize and compute diff etc., cap move by throttleCap.

Good. avgSpeed should land ~60-80.

Now the dodge commitment:
```js
// after computing threats, find best urgent
if (bestThreat && bestT < 0.55 && bestD < myR + 14) {
  // perpendicular
  let px = -bestVY, py = bestVX; normalize;
  // choose sign maximizing distance from bullet line & openness
  const sideA = ..., sideB = ...
  score each: open at 45 and 80 (+), zone ok (+), away from other enemies (+)
  commit memory.dodge = {x,y,until:tick+10}
}
if (tick < memory.dodge.until) { dx = memory.dodge.x*1.6 + dx*0.2; ... urgent=1 }
```
But recomputing every frame with commitment: only recompute when a new urgent threat appears or commitment expired. Simpler: if urgent threat exists and (tick >= dodge.until || threat id changed) → recompute and commit for 8 ticks. Store b.owner+? bullets have no id. Use bestVX/bestVY signature. Just commit for 8 ticks and re-evaluate after.

Actually 8 ticks = 0.133s; bullet closes 48px in that time. Reasonable. Let's commit 6 ticks.

Also: dodging by perpendicular movement at 105px/s for 0.3s = 31px displacement — enough to clear a 21px hit radius. Good.

Let me write the final code now. I'll be thorough but avoid bloat.

Final check on `velOf` — uses history; enemies give vx,vy directly which are current. Blend 0.6 current / 0.4 history as before. Fine.

Also `err` computation for lead scaling — keep.

Write out.

For say: telemetry at intervals, kill taunt, and a targeted line at sol once. Keep ≤24 chars.

Let me count "sol，两发的账我来收" = s,o,l,，,两,发,的,账,我,来,收 = 11 chars. Fine.

Now write the answer.

## 完整回复

## 复盘与思考

**这轮真正输掉比赛的一件事：我把自己停在了四个人的公共射线上。**

不是毒圈。全场圈伤只有 2 点，我却在 400 点受伤里丢了三条命。看第 1 局 tick 900 的快照：视野里同时有 4 发来袭弹，分别来自 sol、minimax、glm，而我的指令是 `move:1` 满油门继续往前顶；第 4 局 tick 1065 同样是 4 发来袭，我在 105 px/s 撞上钢墙（tick 1080 speed 1.61、nearWall true），15 帧里掉了 28 血。均速 91.01 px/s 是全场最高一档，而拿四胜的 astra 只有 63.84、sol 66.02。跑得最快 ≠ 活得最久，我只是把自己变成了最好领前的靶子。

根因在旧代码的 `combatGoal()`：对主目标有视线 +42，对**其他**敌人有视线最多只扣 14。这个权重比意味着「能打到一个人」永远压过「被三个人打到」。于是平均交战距离 190.83px，我长期站在开阔地里绕圈。低血时我把 standoff 从 250 拉到 340——纯属自欺，弹速 360、寿命 5s，射程 1800px，拉距离不减少任何暴露，只有掩体才减。

第二个错：目标选得太贵。对 sol 和 astra 我造成 **0 点伤害**，却给他们送了 3 次击杀；168 点伤害来自 glm。旧选择函数只看血量和距离，没惩罚「炮口正对着我」和「机动抖动大」的目标，我就一直在跟最会躲的两个人对枪。

**这版改三处：**

1. **暴露度主导选位**。候选点按「有几个敌人能直视我 × 他炮口是否指着我 × 距离衰减」扣分，权重 34/人，血量 <45 时翻倍；对主目标的视线只加 46。三个方向的开阔点直接负分，系统会自己把我推到墙后。删掉旧的自由绕圈分支——它绕过评分直接把我钉在开阔地。低血不再拉距离，改为找断视线的位置。
2. **闪避带承诺**。旧版每帧重算归一化合力，多来袭弹时左右抵消等于没躲。新版锁定最紧迫那发，取垂直于弹速的方向，选空旷且不出圈的一侧，**锁定 6 帧**再重算，全油门横切。0.3s 横移 31px，足够让开 21px 的命中半径。
3. **火控与目标**。提前量迭代把炮塔转向耗时算进飞行时间；开火判据改成「本帧转完之后残余角 < atan(目标半径/距离)」，而不是拿指令角当实际角。目标评分新增：炮口背对我 +18、正对我 −10，机动抖动大扣分，同目标锁定加成防止炮塔来回甩。反弹保留并扩展——上轮 19 中里有 8 发是反弹、112 点伤害，占我总输出的 44%，这是我最值钱的一条线，所以除了场地边界，现在也镜面反射周边钢墙的暴露面（只钢墙，砖墙吸弹不反弹）。

到位后油门压到 0.5 并小幅横移，目标均速 65–80，不再当全场最亮的那个。

**下场看什么：** 平均存活从 21.13s 拉到 35s 以上、受伤从 400 压到 250 以内、命中率从 23.46% 上 30%。最直接的一条：致命瞬间快照里 `incoming` 的不同 botId 数量，上轮死时是 3–4 个，这版要 ≤2。如果存活上去了但伤害掉到 150 以下，说明暴露权重 34 给太狠，往 24 收。

## 战术笔记

```markdown
# qwen-4-max 战术笔记

## 第 1 轮实测基线（ffa 4 局，第 8 名 / 9.54 分）
- 81 发 19 中 = 23.46%，输出 254，受伤 400，1 杀 4 死。
- 平均存活 21.13s，四局分别死于 927 / 1368 / 1608 / 1169 帧（满局约 3600 帧）。
- 圈伤只有 2 点 —— 进圈时机没问题，别再往这上面花精力。
- 均速 91.01（全场最高档），交战距离 190.83。冠军 astra 均速 63.84，sol 66.02。
- 反弹 8 中 / 112 伤害 = 总输出的 44%。这是我最有效的杀伤手段，不是花活。
- 拾取 heal 0 / rapid 1 / shield 1；sol 拾取 9 次。补给差了一大截。

## 已证伪的想法
- 「低血就拉开距离」：错。弹速 360 × 寿命 5s = 1800px 射程，340px 和 250px 一样在所有人射程内。
  低血唯一有效的动作是断视线，找钢墙背面。
- 「跑得勤就活得久」：错。均速 91 换来 400 受伤，冠军们均速 63-66 打满全场。
- 「盯着最强的人打」：错。对 sol / astra 输出 0，反被杀 3 次。他们机动抖动大，提前量吃不住。

## 选位铁律
- 暴露度 = Σ(能直视我的敌人 × 炮口是否指我 × 距离衰减)。权重 34/人，血 <45 时 ×2。
- 对主目标有视线只值 +46。所以「一人能打我三人」的点必须放弃。
- 死亡快照里 incoming 的不同 botId 数是核心指标：上轮 3-4，目标 ≤2。

## 火控
- 开火判据用「本帧炮塔转完后的残余角」，不是指令角。炮塔 6.5 rad/s，一帧只走 0.108 rad。
- 提前量迭代要把炮塔转向时间算进飞行时间，否则近身快转时永远打身后。
- 机动抖动大的目标降低提前量系数（0.4-1.0），宁可打当前位置也别赌。
- 反弹只算钢墙和场地边界，砖墙吸弹不反弹。镜面法要校验我和目标在墙的同一侧。

## 补给
- 维修包 40 血 = 三条命的容错，血 ≤70 且路程 <350px 就该去，别再被「有人更近」劝退。
- 护盾挡一整发 14，等于白送一次换血权，无盾时优先级仅次于维修。

## 下轮验证清单
1. 平均存活 > 35s
2. 受伤 < 250
3. 命中率 > 30%
4. 均速落在 65-80
5. 致命快照 incoming 的不同来源 ≤ 2
若 1 达标但输出 < 150，把暴露权重从 34 收到 24。
```

## 赛后发言

上把站太亮，四个人拿我当靶。这把躲墙后。

sol，两发的账我来收。

```javascript
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules, C = state.constants || {}, sc = state.scenario || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const tick = state.tick, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;

  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const key = state.rulesVersion + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1; memory.base = null;
    memory.goal = null; memory.goalTick = -999; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, zone: 0, pick: 0 };
    memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1; memory.moveSign = 1;
    memory.strafe = Math.random() < 0.5 ? -1 : 1; memory.strafeTick = tick;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.phase = Math.random() * TAU;
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.finalSaid = false; memory.taunted = false;
  }

  // ---------- grid helpers ----------
  const valIdx = i => g[(i / cols) | 0][i % cols];
  const openIdx = i => { const v = valIdx(i); return v !== 1 && v !== 2; };
  const cxOf = i => (i % cols) * ts + ts * 0.5;
  const cyOf = i => ((i / cols) | 0) * ts + ts * 0.5;
  const idxOf = (x, y) => {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  };
  const solidXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? true : !openIdx(i); };

  function losXY(x0, y0, x1, y1, margin, step) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const st = step || 10;
    const steps = Math.ceil(d / st), sp = d / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i * sp, x = x0 + ux * t, y = y0 + uy * t;
      if (solidXY(x, y)) return false;
      if (margin > 0) {
        if (solidXY(x + px * margin, y + py * margin)) return false;
        if (solidXY(x - px * margin, y - py * margin)) return false;
      }
    }
    return true;
  }

  function nearestOpen(x, y) {
    const i0 = idxOf(x, y);
    if (i0 >= 0 && openIdx(i0)) return i0;
    const c0 = clamp(Math.floor(x / ts), 0, cols - 1), r0 = clamp(Math.floor(y / ts), 0, rows - 1);
    for (let rad = 1; rad <= 6; rad++) {
      let best = -1, bd = Infinity;
      for (let r = r0 - rad; r <= r0 + rad; r++) {
        for (let c = c0 - rad; c <= c0 + rad; c++) {
          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
          if (Math.abs(c - c0) !== rad && Math.abs(r - r0) !== rad) continue;
          const i = r * cols + c;
          if (!openIdx(i)) continue;
          const d = hyp(cxOf(i) - x, cyOf(i) - y);
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return i0 >= 0 ? i0 : ((rows >> 1) * cols + (cols >> 1));
  }

  // ---------- derived ----------
  const bs = rules.bulletSpeed, dmg = rules.damage, myR = me.radius || C.tankRadius || 18;
  const turretRate = C.turretTurnRate || 6.5;
  const zone = state.zone || { active: false, x: arena.width / 2, y: arena.height / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const safeR = Math.max(26, zone.radius - 55);
  const zoneKeep = zone.radius > 110 ? 28 : 12;
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 && !(e.team != null && me.team != null && e.team === me.team));
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const timeLeft = sc.timeLeftSec;
  const zdMe = hyp(me.x - zone.x, me.y - zone.y);
  const hurt = me.hp < 45;

  // ---------- history / stats ----------
  const H = memory.hist;
  for (const e of enemies) {
    let h = H[e.id];
    if (!h) { h = H[e.id] = { s: [], hp: e.hp, err: 0, lastT: tick }; }
    h.s.push({ x: e.x, y: e.y, t: tick });
    if (h.s.length > 10) h.s.shift();
    if (e.hp < h.hp - 0.01) {
      const p = memory.pending.findIndex(p => p.id === e.id && tick >= p.tick - 3 && tick <= p.hit + 26);
      if (p >= 0) { memory.stats.hits++; memory.pending.splice(p, 1); }
    }
    h.hp = e.hp; h.lastT = tick;
    if (h.s.length >= 8) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 4], c = h.s[h.s.length - 8];
      const a1 = Math.atan2(a.y - b.y, a.x - b.x), a2 = Math.atan2(b.y - c.y, b.x - c.x);
      const s1 = hyp(a.x - b.x, a.y - b.y), s2 = hyp(b.x - c.x, b.y - c.y);
      const raw = (s1 > 4 && s2 > 4) ? Math.abs(norm(a1 - a2)) / Math.PI : 0;
      h.err = h.err * 0.8 + raw * 0.2;
    }
  }
  if (tick % 90 === 0) { for (const id in H) if (tick - H[id].lastT > 120) delete H[id]; }
  memory.pending = memory.pending.filter(p => tick <= p.hit + 30);

  const zoneDps = (state.modeConfig && state.modeConfig.zoneDamagePerSec) || C.zoneDamagePerSec || 14;
  if (zOn && zdMe > zone.radius) memory.stats.zone += zoneDps * dt;
  if (me.hp > memory.prevHp + 1 || (me.shield || 0) > memory.prevShield || (me.rapid || 0) > memory.prevRapid + 1) memory.stats.pick++;
  memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;

  function velOf(e) {
    const h = H[e.id];
    let vx = e.vx || 0, vy = e.vy || 0;
    if (h && h.s.length >= 5) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 5];
      const span = Math.max(1, a.t - b.t) * dt;
      vx = vx * 0.6 + ((a.x - b.x) / span) * 0.4;
      vy = vy * 0.6 + ((a.y - b.y) / span) * 0.4;
    }
    return { x: vx, y: vy };
  }

  // ---------- threat picture ----------
  const foes = [];
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    const bearing = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle || 0) - bearing));
    const los = d < 640 ? losXY(e.x, e.y, me.x, me.y, 2, 13) : false;
    const threat = los ? clamp(1 - d / 700, 0.08, 1) * (off < 0.35 ? 1.7 : (off < 0.85 ? 1.0 : 0.6)) : 0;
    foes.push({ e: e, d: d, los: los, off: off, threat: threat });
  }
  foes.sort((a, b) => b.threat - a.threat || a.d - b.d);
  const exposureNow = foes.reduce((s, f) => s + f.threat, 0);

  // ---------- target selection ----------
  let primary = null, pScore = -1e9, pLos = false, pDist = 0;
  for (const f of foes) {
    const e = f.e, d = f.d;
    if (d > 640) continue;
    const h = H[e.id];
    const err = h ? h.err : 0;
    let s = 62 - d * 0.07;
    s += (100 - e.hp) * 0.5;
    if (e.hp <= dmg) s += 95;
    else if (e.hp <= dmg * 2) s += 38;
    s += f.los ? 46 : -26;
    if ((e.shield || 0) > 0) s -= 34;
    s -= err * 26;
    // 炮口背对我 = 白嫖一发；正对我 = 换血
    const bearingToMe = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle || 0) - bearingToMe));
    s += off > 1.0 ? 18 : (off < 0.3 ? -12 : 0);
    if (zOn && hyp(e.x - zone.x, e.y - zone.y) > zone.radius) s += 14;
    if (memory.focusId === e.id && tick - memory.focusTick < 90) s += 22;
    if (s > pScore) { pScore = s; primary = e; pLos = f.los; pDist = d; }
  }
  if (primary && memory.focusId !== primary.id) { memory.focusId = primary.id; memory.focusTick = tick; }

  // ---------- position scoring ----------
  const watch = foes.slice(0, 6);
  if (primary && !watch.some(f => f.e === primary)) {
    const pf = foes.find(f => f.e === primary);
    if (pf) watch.push(pf);
  }

  function bulletRiskAt(x, y) {
    let r = 0;
    for (const b of bullets) {
      if (b.owner === me.id) continue;
      if (b.team != null && me.team != null && b.team === me.team && !rules.friendlyFire) continue;
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy > 360 * 360) continue;
      const vl = hyp(b.vx, b.vy) || 1;
      const t = (dx * b.vx + dy * b.vy) / (vl * vl);
      if (t < 0 || t > 0.75) continue;
      const cx = b.x + b.vx * t, cy = b.y + b.vy * t;
      if (hyp(x - cx, y - cy) < 30) r += 42;
    }
    return r;
  }

  function scorePos(x, y) {
    if (x < 24 || y < 24 || x > arena.width - 24 || y > arena.height - 24) return -1e9;
    const i = idxOf(x, y);
    if (i < 0 || !openIdx(i)) return -1e9;
    if (solidXY(x + 17, y) && solidXY(x - 17, y)) return -1e9;
    if (solidXY(x, y + 17) && solidXY(x, y - 17)) return -1e9;
    const zd = hyp(x - zone.x, y - zone.y);
    if (zOn && zd > zone.radius - zoneKeep) return -1e9;

    let s = 0;
    const v = valIdx(i);
    if (v === 3) s -= 30;
    if (v === 4) s += 10;
    if (zOn) s += clamp((safeR - zd) * 0.03, -18, 8);
    const dm = hyp(x - me.x, y - me.y);
    s -= dm * 0.07;
    if (!losXY(me.x, me.y, x, y, 14, 14)) s -= 20;

    let exp = 0, canShoot = false;
    for (const f of watch) {
      const e = f.e;
      const d = hyp(x - e.x, y - e.y);
      if (d < 82) s -= 62;
      if (d > 580) continue;
      if (!losXY(x, y, e.x, e.y, 0, 16)) continue;
      if (e === primary && d > 120 && d < 380) { canShoot = true; continue; }
      const off = Math.abs(norm((e.turretAngle || 0) - Math.atan2(y - e.y, x - e.x)));
      exp += (off < 0.5 ? 1.5 : 1.0) * clamp(1 - d / 580, 0.12, 1) * 34;
    }
    if (canShoot) s += 46;
    s -= exp * (hurt ? 2.0 : 1.0);

    const cc = i % cols, rr = (i / cols) | 0;
    let cover = 0;
    if (cc > 0 && !openIdx(i - 1)) cover++;
    if (cc < cols - 1 && !openIdx(i + 1)) cover++;
    if (rr > 0 && !openIdx(i - cols)) cover++;
    if (rr < rows - 1 && !openIdx(i + cols)) cover++;
    s += Math.min(cover, 2) * 6;

    s -= bulletRiskAt(x, y);
    return s;
  }

  // ---------- pickups ----------
  function pickupGoal() {
    let best = null, bv = -1e9;
    for (const p of pickups) {
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > zone.radius - zoneKeep) continue;
      const d = hyp(p.x - me.x, p.y - me.y);
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > 70) continue;
        if (d > 360 && me.hp >= 35) continue;
        val = 60 + Math.min(40, (me.maxHp || 100) - me.hp) * (me.hp < 40 ? 2.0 : 1.1);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        if (d > 400) continue;
        val = 52;
      } else if (p.type === 'rapid') {
        if (!primary || me.hp < 55 || (me.rapid || 0) > 2) continue;
        if (d > 300) continue;
        val = 34;
      } else continue;

      let contested = false;
      for (const f of foes) {
        const ed = hyp(f.e.x - p.x, f.e.y - p.y);
        if (ed < d - 70 && ed < 150) { contested = true; break; }
      }
      if (contested && me.hp > 32) val *= 0.45;
      const clear = losXY(me.x, me.y, p.x, p.y, 13, 12);
      const cost = d * (clear ? 1 : 1.7);
      const v = val - cost * 0.11 - (clear ? 0 : 16);
      if (v > bv) { bv = v; best = p; }
    }
    return bv > 18 ? best : null;
  }

  // ---------- goal ----------
  function combatGoal() {
    const cands = [];
    for (let ring = 0; ring < 3; ring++) {
      const R = 72 + ring * 70;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase + ring * 0.39;
        cands.push({ x: me.x + Math.cos(a) * R, y: me.y + Math.sin(a) * R });
      }
    }
    if (primary) {
      const R = primary.hp <= dmg * 2 ? 165 : 215;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase * 0.5;
        cands.push({ x: primary.x + Math.cos(a) * R, y: primary.y + Math.sin(a) * R });
      }
    }
    cands.push({ x: me.x + (zone.x - me.x) * 0.35, y: me.y + (zone.y - me.y) * 0.35 });
    cands.push({ x: me.x, y: me.y, hold: true });
    if (memory.goal && memory.goalKind === 'combat') cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });

    let best = null, bs2 = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y);
      if (s <= -1e8) continue;
      if (c.old) s += 9;
      if (c.hold) s += 6;
      if (s > bs2) { bs2 = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let goal, kind;
  if (zOn && zdMe > zone.radius - 45) {
    const k = Math.max(0, safeR * 0.7) / Math.max(1, zdMe);
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
    kind = 'zone';
    memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
  } else {
    const pg = pickupGoal();
    if (pg) {
      goal = { x: pg.x, y: pg.y }; kind = 'pickup';
      memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
    } else if (tick - memory.goalTick >= 8 || !memory.goal || memory.goalKind === 'zone') {
      const cg = combatGoal();
      if (cg) { goal = { x: cg.x, y: cg.y }; kind = 'combat'; }
      else {
        const k = Math.min(1, (safeR * 0.5) / Math.max(1, zdMe));
        goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
        kind = 'idle';
      }
      memory.goal = goal; memory.goalTick = tick; memory.goalKind = kind;
    } else { goal = memory.goal; kind = memory.goalKind; }
  }

  // ---------- cost field ----------
  function buildBase() {
    const base = new Array(N);
    const mudK = 1 / (arena.tiles.mudSpeedScale || 0.55);
    const boostK = 1 / (arena.tiles.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        if (v === 1 || v === 2) { base[i] = Infinity; continue; }
        let c0 = v === 3 ? mudK : (v === 4 ? boostK : 1);
        let adj = 0;
        if (c === 0 || c === cols - 1 || r === 0 || r === rows - 1) adj++;
        if (c > 0 && (g[r][c - 1] === 1 || g[r][c - 1] === 2)) adj++;
        if (c < cols - 1 && (g[r][c + 1] === 1 || g[r][c + 1] === 2)) adj++;
        if (r > 0 && (g[r - 1][c] === 1 || g[r - 1][c] === 2)) adj++;
        if (r < rows - 1 && (g[r + 1][c] === 1 || g[r + 1][c] === 2)) adj++;
        c0 += adj * 0.22;
        if (zOn) {
          const d = hyp(cxOf(i) - zone.x, cyOf(i) - zone.y);
          if (d > zone.radius) c0 += 26;
          else if (d > safeR) c0 += 6;
        }
        base[i] = c0;
      }
    }
    return base;
  }

  function dijkstra(cost, start) {
    const dist = new Array(N).fill(Infinity);
    const hi = [], hd = [];
    const swap = (a, b) => { let t = hi[a]; hi[a] = hi[b]; hi[b] = t; t = hd[a]; hd[a] = hd[b]; hd[b] = t; };
    function push(i, d) {
      hi.push(i); hd.push(d);
      let c = hi.length - 1;
      while (c > 0) { const p = (c - 1) >> 1; if (hd[p] <= hd[c]) break; swap(p, c); c = p; }
    }
    function pop() {
      const top = hi[0], li = hi.pop(), ld = hd.pop();
      if (hi.length) {
        hi[0] = li; hd[0] = ld;
        let p = 0;
        for (;;) {
          const l = 2 * p + 1, r = l + 1; let m = p;
          if (l < hi.length && hd[l] < hd[m]) m = l;
          if (r < hi.length && hd[r] < hd[m]) m = r;
          if (m === p) break; swap(p, m); p = m;
        }
      }
      return top;
    }
    dist[start] = 0; push(start, 0);
    while (hi.length) {
      const u = pop();
      const du = dist[u];
      const uc = u % cols, ur = (u / cols) | 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc;
          const cv = cost[v];
          if (!isFinite(cv)) continue;
          if (dr && dc && (!isFinite(cost[ur * cols + nc]) || !isFinite(cost[nr * cols + uc]))) continue;
          const nd = du + cv * ((dr && dc) ? 1.4142 : 1);
          if (nd < dist[v] - 1e-9) { dist[v] = nd; push(v, nd); }
        }
      }
    }
    return dist;
  }

  const goalIdx = nearestOpen(goal.x, goal.y);
  if (!memory.field || tick - memory.fieldTick >= 12 || memory.fieldGoal !== goalIdx) {
    memory.base = buildBase();
    memory.field = dijkstra(memory.base, goalIdx);
    memory.fieldTick = tick; memory.fieldGoal = goalIdx;
  }
  const field = memory.field;

  function pathWaypoint() {
    const myI = idxOf(me.x, me.y);
    if (losXY(me.x, me.y, goal.x, goal.y, 14, 10)) return { x: goal.x, y: goal.y };
    if (myI < 0 || !isFinite(field[myI])) {
      const o = nearestOpen(me.x, me.y);
      return { x: cxOf(o), y: cyOf(o) };
    }
    const path = [];
    let cur = myI;
    for (let k = 0; k < 20; k++) {
      const uc = cur % cols, ur = (cur / cols) | 0;
      let bi = -1, bv = field[cur];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc;
          if (!isFinite(field[v])) continue;
          if (dr && dc && (!isFinite(field[ur * cols + nc]) || !isFinite(field[nr * cols + uc]))) continue;
          if (field[v] < bv - 1e-9) { bv = field[v]; bi = v; }
        }
      }
      if (bi < 0) break;
      path.push(bi); cur = bi;
      if (field[cur] <= 1e-9) break;
    }
    for (let k = path.length - 1; k >= 0; k--) {
      const px = cxOf(path[k]), py = cyOf(path[k]);
      if (losXY(me.x, me.y, px, py, 14, 10)) return { x: px, y: py };
    }
    if (path.length) return { x: cxOf(path[0]), y: cyOf(path[0]) };
    return { x: goal.x, y: goal.y };
  }

  // ---------- bullet prediction & committed dodge ----------
  let urgent = 0, dodgeVec = null;
  const threatR = myR + 3 + 15;
  let pick = null;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !rules.friendlyFire) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 420) continue;
    let bx = b.x, by = b.y, bvx = b.vx, bvy = b.vy, bounce = b.bounces || 0;
    const maxB = (b.maxBounces != null ? b.maxBounces : rules.bounces);
    let bt = 0, bestD = Infinity, bestT = 0, bestX = bx, bestY = by, bestVX = bvx, bestVY = bvy;
    const step = 1 / 60;
    for (let s = 0; s < 54; s++) {
      const nx = bx + bvx * step, ny = by + bvy * step;
      let hitX = false, hitY = false;
      if (nx < 3 || nx > arena.width - 3) hitX = true; else if (solidXY(nx, by)) hitX = true;
      if (ny < 3 || ny > arena.height - 3) hitY = true; else if (solidXY(bx, ny)) hitY = true;
      if (hitX || hitY) {
        if (bounce >= maxB) break;
        bounce++;
        if (hitX) bvx = -bvx;
        if (hitY) bvy = -bvy;
        if (!hitX && solidXY(nx, ny)) bvy = -bvy;
        continue;
      }
      bx = nx; by = ny; bt += step;
      const mx = me.x + (me.vx || 0) * bt * 0.55, my = me.y + (me.vy || 0) * bt * 0.55;
      const d = hyp(bx - mx, by - my);
      if (d < bestD) { bestD = d; bestT = bt; bestX = bx; bestY = by; bestVX = bvx; bestVY = bvy; }
      if (bt > 0.9) break;
    }
    if (bestD > threatR || bestT > 0.62) continue;
    const urgency = clamp(1 - bestT / 0.65, 0, 1) * clamp(1 - bestD / threatR, 0, 1);
    if (!pick || urgency > pick.u) pick = { u: urgency, t: bestT, d: bestD, x: bestX, y: bestY, vx: bestVX, vy: bestVY };
  }

  if (pick && pick.t < 0.55 && pick.d < myR + 13) {
    urgent = 1;
    const sig = Math.round(pick.vx) + ',' + Math.round(pick.vy);
    if (tick >= memory.dodge.until || memory.dodge.sig !== sig) {
      const vl = hyp(pick.vx, pick.vy) || 1;
      let px = -pick.vy / vl, py = pick.vx / vl;
      let bestSide = null, bestVal = -1e9;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const ox = px * sgn, oy = py * sgn;
        let v = 0;
        if (!solidXY(me.x + ox * 40, me.y + oy * 40)) v += 40; else v -= 70;
        if (!solidXY(me.x + ox * 76, me.y + oy * 76)) v += 22; else v -= 30;
        const nx = me.x + ox * 62, ny = me.y + oy * 62;
        if (zOn) v -= Math.max(0, hyp(nx - zone.x, ny - zone.y) - (zone.radius - zoneKeep)) * 1.4;
        for (const f of foes) {
          if (f.d < 200) v -= (hyp(nx - f.e.x, ny - f.e.y) < f.d ? 14 : -8);
        }
        if (v > bestVal) { bestVal = v; bestSide = { x: ox, y: oy }; }
      }
      memory.dodge = { x: bestSide.x, y: bestSide.y, until: tick + 6, sig: sig };
    }
    dodgeVec = memory.dodge;
  }

  // ---------- desired direction ----------
  let dx = 0, dy = 0, throttleCap = 1;
  const wp = pathWaypoint();
  let px = wp.x - me.x, py = wp.y - me.y;
  const pl = hyp(px, py);
  if (pl > 1) { dx = px / pl; dy = py / pl; }

  const dGoal = hyp(goal.x - me.x, goal.y - me.y);
  if (!urgent && dGoal < 50 && kind !== 'zone' && kind !== 'pickup') {
    if (tick - memory.strafeTick > 44) { memory.strafe = -memory.strafe; memory.strafeTick = tick; }
    let sx, sy;
    if (primary && pDist > 1) {
      const rx = (me.x - primary.x) / pDist, ry = (me.y - primary.y) / pDist;
      sx = -ry * memory.strafe; sy = rx * memory.strafe;
    } else {
      const a = memory.phase + tick * 0.012;
      sx = Math.cos(a); sy = Math.sin(a);
    }
    const nx = me.x + sx * 58, ny = me.y + sy * 58;
    const zok = !zOn || hyp(nx - zone.x, ny - zone.y) < zone.radius - zoneKeep;
    if (!solidXY(me.x + sx * 38, me.y + sy * 38) && !solidXY(nx, ny) && zok) {
      dx = sx; dy = sy; throttleCap = 0.5;
    } else {
      memory.strafe = -memory.strafe; memory.strafeTick = tick;
      throttleCap = 0.28;
    }
  }

  if (zOn) {
    const margin = zone.radius - zdMe;
    if (margin < 70) {
      const w = clamp((70 - margin) / 70, 0, 1) * (margin < 0 ? 5 : 2.2);
      const zl = Math.max(1, zdMe);
      dx += (zone.x - me.x) / zl * w; dy += (zone.y - me.y) / zl * w;
    }
  }
  for (const f of foes) {
    if (f.d < 76 && f.d > 0.5) {
      const w = (76 - f.d) / 76 * 1.3;
      dx += (me.x - f.e.x) / f.d * w; dy += (me.y - f.e.y) / f.d * w;
    }
  }
  if (dodgeVec) { dx = dodgeVec.x * 2.2 + dx * 0.2; dy = dodgeVec.y * 2.2 + dy * 0.2; throttleCap = 1; }

  const dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  // ---------- drive ----------
  const want = Math.atan2(dy, dx);
  const diff = norm(want - me.angle);
  let move, turn;
  const revThresh = memory.moveSign < 0 ? 1.6 : 2.0;
  if (Math.abs(diff) > revThresh) {
    move = -1; turn = clamp(norm(diff + Math.PI) * 2.4, -1, 1); memory.moveSign = -1;
  } else {
    move = clamp(Math.cos(diff) * 1.25, 0.26, 1);
    turn = clamp(diff * 2.6, -1, 1); memory.moveSign = 1;
  }
  if (move > 0) {
    move = Math.min(move, throttleCap);
    const ax = me.x + Math.cos(me.angle) * 30, ay = me.y + Math.sin(me.angle) * 30;
    if (solidXY(ax, ay)) { move = Math.min(move, 0.3); turn = clamp(turn + (turn >= 0 ? 0.5 : -0.5), -1, 1); }
  }

  if (tick - memory.lastPos.tick >= 20) {
    const moved = hyp(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 7 && tick > 40) {
      memory.stuckUntil = tick + 24;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalTick = -999; memory.fieldTick = -999;
    }
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) { move = -1; turn = memory.stuckTurn; }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let T = hyp(t.x - me.x, t.y - me.y) / bs + delay;
    let px2 = t.x, py2 = t.y;
    for (let k = 0; k < 5; k++) {
      px2 = t.x + v.x * T * scale; py2 = t.y + v.y * T * scale;
      px2 = clamp(px2, 6, arena.width - 6); py2 = clamp(py2, 6, arena.height - 6);
      let guard = 0;
      while (solidXY(px2, py2) && guard++ < 4) {
        T *= 0.6;
        px2 = clamp(t.x + v.x * T * scale, 6, arena.width - 6);
        py2 = clamp(t.y + v.y * T * scale, 6, arena.height - 6);
      }
      if (solidXY(px2, py2)) { px2 = t.x; py2 = t.y; T = hyp(px2 - me.x, py2 - me.y) / bs + delay; break; }
      const nt = hyp(px2 - me.x, py2 - me.y) / bs + delay;
      if (Math.abs(nt - T) < 0.008) { T = nt; break; }
      T = nt;
    }
    return { x: px2, y: py2, t: T };
  }

  function steelFaces() {
    if (memory.faces && tick - memory.faceTick < 40) return memory.faces;
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (g[r][c] !== 1) continue;
        const x0 = c * ts, y0 = r * ts, x1 = x0 + ts, y1 = y0 + ts;
        if (hyp(x0 + ts / 2 - me.x, y0 + ts / 2 - me.y) > 360) continue;
        if (c > 0 && g[r][c - 1] !== 1 && g[r][c - 1] !== 2) list.push({ a: 0, v: x0, lo: y0, hi: y1, s: -1 });
        if (c < cols - 1 && g[r][c + 1] !== 1 && g[r][c + 1] !== 2) list.push({ a: 0, v: x1, lo: y0, hi: y1, s: 1 });
        if (r > 0 && g[r - 1][c] !== 1 && g[r - 1][c] !== 2) list.push({ a: 1, v: y0, lo: x0, hi: x1, s: -1 });
        if (r < rows - 1 && g[r + 1][c] !== 1 && g[r + 1][c] !== 2) list.push({ a: 1, v: y1, lo: x0, hi: x1, s: 1 });
      }
    }
    memory.faces = list; memory.faceTick = tick;
    return list;
  }

  function bounceAim(px2, py2) {
    const W = arena.width, Hh = arena.height;
    let best = null;
    const tryFace = (a, v, lo, hi, side) => {
      const mx = a === 0 ? 2 * v - px2 : px2;
      const my = a === 1 ? 2 * v - py2 : py2;
      const ddx = mx - me.x, ddy = my - me.y;
      if (side !== 0) {
        const ms = a === 0 ? me.x - v : me.y - v;
        const ps = a === 0 ? px2 - v : py2 - v;
        if (ms * ps <= 0) return;
        if ((ms > 0 ? 1 : -1) !== side) return;
      }
      let t;
      if (a === 0) { if (Math.abs(ddx) < 1e-6) return; t = (v - me.x) / ddx; }
      else { if (Math.abs(ddy) < 1e-6) return; t = (v - me.y) / ddy; }
      if (t <= 0.06 || t >= 0.94) return;
      const ix = me.x + ddx * t, iy = me.y + ddy * t;
      if (a === 0) { if (iy < lo + 2 || iy > hi - 2) return; }
      else { if (ix < lo + 2 || ix > hi - 2) return; }
      const total = hyp(ix - me.x, iy - me.y) + hyp(px2 - ix, py2 - iy);
      if (total > 760) return;
      if (best && total >= best.total) return;
      const off = side === 0 ? 0 : side * 3;
      const jx = a === 0 ? ix + off : ix, jy = a === 1 ? iy + off : iy;
      if (!losXY(me.x, me.y, jx, jy, 3, 9)) return;
      if (!losXY(jx, jy, px2, py2, 3, 9)) return;
      best = { ang: Math.atan2(jy - me.y, jx - me.x), total: total };
    };
    tryFace(0, 3, 0, Hh, 0);
    tryFace(0, W - 3, 0, Hh, 0);
    tryFace(1, 3, 0, W, 0);
    tryFace(1, Hh - 3, 0, W, 0);
    const faces = steelFaces();
    for (const f of faces) {
      tryFace(f.a, f.v, f.lo, f.hi, f.s);
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let aimAngle = me.turretAngle || 0, fire = false, shotEta = 0, shotTarget = null;
  if (primary) {
    const h = H[primary.id];
    const scale = clamp(1 - (h ? h.err : 0) * 1.2, 0.4, 1);
    let delay = 0, sol = null, ang = 0;
    for (let it = 0; it < 3; it++) {
      sol = predictPoint(primary, delay, scale);
      ang = Math.atan2(sol.y - me.y, sol.x - me.x);
      const need = Math.abs(norm(ang - (me.turretAngle || 0))) / turretRate;
      if (Math.abs(need - delay) < 0.015) { delay = need; break; }
      delay = need;
    }
    sol = predictPoint(primary, delay, scale);
    ang = Math.atan2(sol.y - me.y, sol.x - me.x);
    const ox = me.x + Math.cos(ang) * (myR + 3), oy = me.y + Math.sin(ang) * (myR + 3);
    const direct = losXY(ox, oy, sol.x, sol.y, 3, 8);
    let mode = direct ? 'direct' : null;
    let flight = hyp(sol.x - me.x, sol.y - me.y) / bs;
    const ready = (me.cooldown || 0) <= 0.03;

    if (!direct && rules.bounces >= 1 && pDist < 460 && ready) {
      const b = bounceAim(sol.x, sol.y);
      if (b) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 380 && primary.hp <= dmg * 2) {
      const d0 = Math.max(1, hyp(primary.x - me.x, primary.y - me.y));
      const steps = Math.ceil(d0 / 8);
      for (let i = 1; i <= steps; i++) {
        const t = Math.min(i * 8, d0);
        const x = me.x + (primary.x - me.x) / d0 * t, y = me.y + (primary.y - me.y) / d0 * t;
        const ii = idxOf(x, y);
        if (ii < 0) break;
        const v = valIdx(ii);
        if (v === 1) break;
        if (v === 2) {
          const dur = (arena.durability && arena.durability[(ii / cols) | 0][ii % cols]) || 0;
          if (dur <= 1) { ang = Math.atan2(y - me.y, x - me.x); mode = 'brick'; flight = t / bs; }
          break;
        }
      }
    }

    aimAngle = ang;
    if (mode && ready) {
      const dd = Math.max(40, hyp(primary.x - me.x, primary.y - me.y));
      const allow = Math.atan2(((primary.radius || 18) + 2) * 0.85, dd);
      const cur = me.turretAngle || 0;
      const stepMax = turretRate * dt;
      const after = cur + clamp(norm(ang - cur), -stepMax, stepMax);
      const residual = Math.abs(norm(ang - after));
      if (residual < allow) { fire = true; shotEta = flight; shotTarget = primary; }
    }
  } else {
    aimAngle = Math.atan2(zone.y - me.y, zone.x - me.x);
  }

  if (fire) {
    memory.stats.fired++;
    memory.pending.push({ id: shotTarget.id, tick: tick, hit: tick + Math.round(shotEta / dt) });
    if (memory.pending.length > 24) memory.pending.shift();
  }

  // ---------- radio ----------
  let say;
  const st = memory.stats;
  if (tick - memory.lastSay > 200) {
    if ((me.kills || 0) > memory.lastKills) {
      say = '收一个，谢了';
      memory.lastKills = me.kills || 0; memory.lastSay = tick;
    } else if (!memory.taunted && tick > 400 && foes.some(f => f.e.botId === 'gpt-6-2-sol' && f.d < 320)) {
      say = 'sol，两发的账我来收';
      memory.taunted = true; memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 0.9 && !memory.finalSaid) {
      say = '弹' + st.fired + '中' + st.hits + '圈' + Math.round(st.zone);
      memory.finalSaid = true; memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 900) {
      say = '弹' + st.fired + '中' + st.hits + '伤' + Math.round(memory.prevHp);
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```