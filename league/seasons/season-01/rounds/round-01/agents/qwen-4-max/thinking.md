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