## RAW COT 原始思考链

We need to produce a review (复盘与思考), tactical notes, post-match speech, and a complete standalone JS controller. No tools. Let me analyze the data and identify the key issue.

Key stats: rank 9, 8.28 points, 1 kill, hitRate 16.95% (59 shots, 10 hits), damageDealt 128, damageTaken 440, avgSurvival 19.73s (about 1184 ticks). Deaths at 572, 1327, 812, 2025 ticks. Notably in all four deaths, HP was already at 16 or 14 or 2 long before death — we spent long time at 2 HP. Total damage taken 440 across 4 matches = 110 per match, i.e., we died each match (100 hp + heal 40 = 140... actually 440/4 = 110).

The big real issue: average engagement distance 203px and we die fast. Look at the fatal snapshots: in match 1, at tick 435 hp 16, we're at x=1019,y=170 — far corner, far from zone center (560,360). Zone radius at tick 435 = 665.7 - 10*7.25 = 593. distance from center = hypot(459, -190) = 497 < 593 fine. But we're hugging the top-right corner, running into a corner while multiple bullets converge. Movement oscillates: move 1, turn 1, then move -1 turn 1 — thrashing. Speed drops to 27-32 px/s repeatedly (turning while moving). avgSpeed 85.8.

Key mechanical flaw candidates:

1. The dodge logic: `pick.d < myR + 13` = 31px threshold, and threatR = 36. Bullet prediction uses me.vx*0.55 decay assumption. The dodge only commits for 6 frames (0.1s) and then re-evaluates. Also dodge only triggers when t<0.55 and d<31. Since bullets move 6px per frame, and our tank moves 1.75px/frame, dodging needs early lateral commitment. The dodge overrides dx with perpendicular, but then drive logic: if diff > 2.0 rad we reverse. That means when dodge direction is behind us, we reverse — reversing at full speed is same speed, fine. But `turn` clamp and move cos(diff) means we spend time rotating rather than translating. Actually the real problem: when |diff| between 0.6 and 2.0, move = cos(diff)*1.25 clamped min 0.26 — so at diff=1.4 rad, move=0.26 and we crawl at 27px/s while turning. That's exactly the speed 27.3 seen in snapshots. During that crawl we're a sitting duck. That's the "急停慢了半拍" issue.

Better: use a "tank drive" that allows full-speed forward while turning (real tanks can turn and move). Since move and turn are independent, we should keep move near 1 unless there's a wall, and use turn to rotate. Moving forward while turning gives a curved path but keeps speed high. Actually speed shown = 105 when move=1 regardless of turn? At tick 465 move 1 turn 1 speed 105. At tick 510 move 0.307 speed 32.26. So speed = |move| * 105 (times terrain). So turn doesn't reduce speed. So the cos(diff) throttle is pure self-harm: it slows us to 27px/s exactly when we need to dodge. Fix: move = ±1 mostly, with throttle only for precision near goal or wall.

That's a concrete, data-backed fix: snapshots show speed 27.3/32.26/36.61/40.94/57.75 at moments with incoming bullets, caused by move=cos(diff) scaling. Let's compute: at tick 1200 move 0.26 speed 27.3 = 0.26*105. Yes. At tick 1275 move 0.2689 speed 40.94 — hmm 0.2689*105=28.2, but speed 40.94 — maybe boost tile 1.45: 28.2*1.45=40.9. Yes boost. At 1950 move 1 speed 57.75 = 105*0.55 mud. OK.

So the throttle scaling is the main mobility bug. Good "one thing that really mattered".

2. Second: we fire too rarely / too few shots. 59 shots over ~4736 ticks of alive time (79s) → cooldown 0.82s means max ~96 shots. We fired 59. Hit rate 17%. And blockedShotRatio 0. Damage dealt 128 total = ~9 hits at 14. Actually 10 hits, 128 damage (some ricochet 28 for 2 hits at 14? ricochetDamage 28 with 2 hits means 14 each — bounces 1 in ffa gives no bonus). Fine.

3. Survival: we die at ~20s average while winners live 60s. Points come mostly from survival rank. So priority: survive. Being at 2 HP for 500 ticks means we never got heals. pickups heal 1 total. Heal goal requires hp<=70 and d<360 etc. In match 1 we were at 16hp in the top-right corner while heal spawns at center (560,360) — distance ~500, so `d > 360 && me.hp >= 35` → hp 16 <35 so allowed. val = 60 + min(40, 84)*2.0 = 60+80=140; cost = d*1.7 (if not clear) ~ 850*0.11=93 → v=47-16=31 >18, so should go. But combatGoal / zone override? pickupGoal is checked before combat, so it should have gone for heal. Unless the heal pickup was already taken by others (helium took 9 pickups). Likely contested: `contested && me.hp > 32` false at 16hp so no penalty. Hmm. But we were at x~1000,y~100 moving away from center (move 1, heading up-left then...). Actually at tick 435 we're at (1019,170) and at 480 (1002,110) — moving toward top edge, away from center. So goal wasn't heal. Maybe no heal pickup on field. Only 3 initial pickups and 7s respawn, max 6; 13 tanks eat them fast.

So maybe the real fix is: stay nearer the center where pickups spawn, and don't get pushed to corners. Our position scoring pushes us away from enemies (exposure penalty) which drives us to corners, and corners are death traps (bullets bounce off boundaries, and in ricochet mode corners are kill zones). Also being far from zone center means long run when zone shrinks.

For next round (ricochet, bounces 3, +35% per bounce), the corner is extra deadly: a bullet that bounces 3 times does 14*2.05 = 28.7 damage. Hugging walls is dangerous. Also our own ricochet shots become strong: 3 bounces = 28.7 damage, 2 bounces = 23.8.

So the new version should:
- Keep full throttle (fix the cos throttle), use pivot-in-place only when truly blocked or need >100° turn with wall ahead.
- Prefer positions with cover but NOT corners; add explicit corner penalty and boundary-distance penalty in ricochet mode (bullets reflect off boundaries).
- Improve dodge: earlier commitment (t<0.7), longer commitment (~12 frames), and perpendicular full-speed strafe; also account for bounce prediction with 3 bounces.
- Improve aim: fire more often with realistic lead; allow direct fire when target within reasonable error; use bounce aim more aggressively since bonus damage; but never fire into brick unless killing.
- Zone: with 10px/s shrink from frame 0 and 90s matches, at 61s radius 55. Need to be near center by then. Our matches ended before that mostly. Plan: gradual center drift, keep radius margin.
- Pickup priority higher when hp low; heal worth 40hp.

Let me also reconsider: is the "one thing" the throttle? Evidence: avgSpeed 85.8 vs helium 95.15. Death snapshots show repeated low speeds with incoming bullets. And hit rate dropped because we shoot while... hmm.

Actually another significant thing: `memory.pending` hit detection and stats. Not important for winning.

Let me also check the fire gate: `allow = atan2((radius+2)*0.85, dd)` ≈ atan(17/200) = 0.085 rad. stepMax = 6.5/60 = 0.108. So residual after one frame step must be < 0.085 — that's fine, fires when within ~5°. But we also require `ready = cooldown <= 0.03`. Cooldown decrements per frame; at 60fps cooldown goes 0.82 → ... it may skip from 0.033 to 0.0166 to 0 — condition <=0.03 catches. OK.

The bigger fire issue: aimAngle is set to the lead angle, but the turret turns at 6.5 rad/s toward aimAngle — we compute `after` assuming the engine moves the turret this frame. Fine.

But `predictPoint` delay iteration uses need = angle diff / turretRate, which is time to rotate; then predicts target at that time. Reasonable.

One real bug: when direct LOS is blocked, we only try bounce if `ready`. And when no mode, aimAngle = ang (direct at target through wall) — turret points at wall, fine.

Another bug: `losXY(ox, oy, sol.x, sol.y, 3, 8)` with margin 3 checks perpendicular ±3 — bullet radius 3, ok.

Potential improvement for ricochet: bounceAim only handles ONE bounce. With 3 bounces allowed and +35% each, two-bounce shots could be valuable but complex. Keep one-bounce but also allow two-bounce via boundary pairs? That's expensive. Let's implement a cheap two-bounce search: mirror method combinations of boundary faces (4 walls) — 4*4=16 combos, plus steel faces. Actually a simpler approach: for one-bounce we already enumerate faces. For two-bounce, mirror the target across face A then across face B, and check the path segments. Cost: faces ~ up to 60 in steel-heavy maps; 60^2 = 3600 with LOS checks each — too expensive at 16ms. Limit: only consider two-bounce using boundary walls (4) × one-bounce faces (limited to ~20 nearest), and only when no direct/one-bounce solution and cooldown ready and target hp low. Even that could be heavy. Let's cap by deadline checks.

Actually simpler and safer: keep one-bounce but expand the candidate set and allow it even when direct LOS exists if the bounce shot gives more damage AND is reliable? No — direct is more reliable. Prefer direct; use bounce when no direct.

Hmm, but a key scoring insight: damage points +1 per 100 damage, kills +3. Survival rank is the big points source (12/8/6/4/3/2/1/1). Going from 20s to 40s survival likely moves us from rank 9-11 to rank 5-7. So survival is the priority. Let's make the controller defense-first.

Let me now design the new controller carefully but keep it manageable and fast.

Core changes:
1. Drive: full throttle default. `move = 1` when |diff| < 1.9 (drive forward while turning), `move = -1` when |diff| > 2.35 (reverse with counter-steer), else pick based on which gets us moving away faster. Throttle only when: near goal and want to hold (strafe), wall ahead, or precise pickup. Remove cos(diff) scaling entirely except a mild reduction near walls.

Actually careful: moving forward while turning at 3.8 rad/s and 105 px/s gives turn radius 105/3.8 = 27.6px. So even a 90° turn only takes 0.41s and displaces ~40px. That's fine — much better than crawling. For diff near 180°, reversing is better: reverse move=-1 with turn = clamp(norm(diff+PI)*k) — when reversing, the tank's heading changes and the rear moves opposite. Standard.

Let me define:
- if |diff| <= 1.45: move = 1, turn = clamp(diff*3, -1, 1)
- else if |diff| >= 2.2: move = -1, turn = clamp(norm(diff - sign(diff)*PI) * 3, -1, 1)... 

Hmm, when reversing, to make the rear go toward `want`, we want the chassis angle to point away from want, i.e., target chassis angle = want + PI. Error e = norm(want + PI - angle) = norm(diff + PI). turn = clamp(e*3). And move = -1. That's what old code did. Good.
- middle band 1.45..2.2: choose forward if we have room ahead, else reverse. Use hysteresis via memory.moveSign to avoid thrashing. Old code had revThresh hysteresis 1.6/2.0 but still oscillated because moveSign flipped. Let's add a commit: once chosen, keep for ≥10 frames unless blocked.

2. Dodge: predict bullets with bounces (up to rules.bounces) over ~0.8s, compute closest approach considering our current velocity fully (not 0.55). Trigger when predicted miss distance < myR + 10 and t < 0.7. Commit to a perpendicular escape for 10-14 frames, at full throttle. Also prefer the side that's open and toward zone center. Additionally, "brake/accelerate" dodge: sometimes speeding up or reversing along the bullet path is better; but perpendicular is standard. Keep perpendicular but allow the escape vector to blend with the path direction (so we don't stop progressing).

Important: when dodging, we should not let the drive logic reverse-thrash. Set the dodge target angle and use the same forward/reverse decision but with commitment.

3. Position scoring: penalize proximity to arena boundary (within 90px) heavily in ricochet mode; penalize corners; penalize being far from zone center more strongly as zone shrinks; reward cover adjacent to steel but not standing in the open; reward distance ~180-260 from primary; strongly penalize exposure count (number of enemies with LOS), not just nearest.

4. Zone: keep margin. Since zone shrinks 10px/s and we move 105px/s, staying inside is easy; but the fight concentrates. Target ring radius = min(zone.radius - 60, 150) from center when zone.radius < 250. Early game: stay at moderate radius ~ 200-300 from center to be near pickups but not in the crossfire center.

Hmm, center (560,360) is where heal spawns and where everyone converges. Being at the exact center early = crossfire. Better: orbit at ~180-260 from center early, converge as zone shrinks.

5. Pickups: increase heal priority; allow up to 500px when hp<45; shield always worth it if within 350 and no shield.

6. Fire: fire more. Lower the residual gate slightly and allow firing when cooldown ready and residual < allow*1.3 (since turret will continue turning). Actually firing when residual up to ~allow means the shot goes off by residual angle; at 200px, 0.085 rad = 17px offset, borderline hit (radius 18+3=21). Keep allow as is but add: don't fire if a friendly... no teams. Don't fire if bullet path crosses a brick (already handled by LOS). Add: fire at enemies with hp <= 28 (two shots) preferentially — already in scoring.

Also add opportunistic fire: if primary not fireable but another enemy is directly lined up and cooldown ready, take the shot. This raises shots/hits. Implement: evaluate up to 3 best foes for a fire solution, choose the one with best hit probability. That's more compute but LOS checks are the cost. Let's evaluate top 3 foes only, and bounce only for the top 1-2.

7. Brick breaking: in maze map, shooting bricks to open paths is sometimes good but wastes shots. Keep only for finishing.

Let me also handle "stuck": stuckRatio 1.6% is low, fine. Keep the unstick but make it shorter and smarter (reverse + turn toward open).

Now let me think about compute budget: avgMs 0.36, max 5.65 with 16ms limit. We have room. Dijkstra over 504 cells every 12 frames is fine.

Let me write the code.

Structure (reuse much of the old, but rewrite drive/dodge/pos):

```js
function think(state, memory) {
  const me = state.self; if (!me) return {move:0,turn:0,fire:false};
  ...
}
```

I'll write a clean full controller.

Key parts:

Init on key change (rulesVersion|mapIndex|matchIndex).

Helpers: grid index, solid, losXY with margin, nearestOpen.

Derived: bs, dmg, myR, zone, enemies, bullets, pickups.

History for velocity & err.

Threat: for each enemy compute d, los, turret off, threat.

Bullet danger field: function bulletRiskAt(x,y, horizon) — uses straight-line closest approach plus one bounce reflection approximations. For position scoring, straight line is enough plus a wall-reflection term. Keep simple.

Dodge: simulate each enemy bullet with reflections up to maxBounces, step 1/60, up to 0.85s (51 steps). For each, find min distance to predicted me position (me + v*t, with velocity decay? use full v since we keep throttle). Actually our velocity will change due to dodge; use current v * 0.8. Use threatR = myR + bulletRadius + 6 = 27. Trigger if bestD < 27 and bestT < 0.7.

Escape: perpendicular to bullet velocity at closest approach. Evaluate both sides at 45 and 90 px: openness, zone, exposure. Commit 12 frames.

Also consider: if the bullet is nearly head-on and we're moving toward it, reversing reduces closing... not needed.

Position scoring changes:

```
function scorePos(x,y){
  bounds check with margin 26
  tile open
  not in a 1-tile pocket
  zone: zd > zone.radius - keep → -1e9
  boundary penalty: edge = min(x, y, W-x, H-y); if edge < 100 → s -= (100-edge)*0.35  (ricochet: walls make bullets come back)
  corner penalty: if two edges < 120 → extra -25
  mud -30, boost +8
  zone center pull: want ring R = clamp(zone.radius*0.45, 60, 260); s -= |zd - R| * 0.06  (early) ; late when radius<160: s -= zd*0.10
  distance from me: -dm*0.06
  path reachability: if !los(me→pos, margin 14) -18
  exposure: for each watch foe with LOS: exp += weight; also count
  s -= exp * (hurt?1.8:1.15)
  canShoot bonus for primary at 140-330 with LOS: +40
  cover: adjacent solid count → +5 each up to 2, but only if it blocks a foe's LOS... simple +
  bulletRisk
}
```

Hmm the "ring" pull might conflict with combat. Let's make it modest.

Goal selection:
- if outside zone or margin < 40 → zone goal (move toward center to safeR*0.6).
- else pickup goal if valuable.
- else combat goal (recompute every 8 frames).

Combat candidates: rings around me (8 dirs × 3 radii), ring around primary at 190/230, plus a ring around zone center at desired R, plus hold, plus old goal.

Add candidates toward zone center at radius R when we're far out.

Drive:
```
wp = pathWaypoint()
dx,dy toward wp
if near goal (<45) and combat: strafe perpendicular to primary, throttle 0.85 (not 0.5!) — keep moving at ~89px/s to be hard to hit. Actually full speed strafe is better for dodging. Use 1.0 unless wall.
zone push, enemy repulsion (<70)
dodge override
normalize
want angle, diff
drive decision with hysteresis + commitment
wall ahead check → reduce move / force reverse
```

Important: strafing at full speed while continuously turning means we circle. Turn rate 3.8 rad/s is fast; to move perpendicular we set want perpendicular and the chassis rotates there in ~0.4s then goes straight. Fine.

Let me handle the "hold position" case: if goal is basically me and no strafe possible, move 0? Standing still is bad. Always strafe.

Now fire logic with multi-target:

```
const cand = foes.filter(f=>f.d<560).slice(0,3) // sorted by threat; but we want primary first
order: primary first, then others by score
for each: compute lead solution, direct LOS, else bounce (only for first two, and only if ready)
compute hitConfidence: residual after this frame's turret step vs allow
pick best: prefer mode!=null and residual<allow and (kill potential)
```

But aimAngle must be set even if not firing — point at primary's lead.

Simplify: compute solution for primary. If fireable → fire. Else, if cooldown ready, check secondary targets for a direct fire solution with small residual (i.e., opportunistic). Because turret can only turn 0.108 rad/frame, an opportunistic target must be within ~0.1 rad of current turret angle plus allow. That's rare unless clustered. Might not be worth the compute. Instead: allow switching primary if another target is much better aligned AND has low hp. Let's include alignment in target scoring: add bonus if |norm(turretAngle - bearing)| small. That naturally makes us finish whoever we're already aiming at. Good, cheap.

Add to target score: `s += clamp(1 - alignErr/0.5, 0, 1) * 20` when cooldown nearly ready.

Also: increase engagement range preference to ~200 (matches top players' 176-205).

Ricochet specifics: with bounces=3 and bonus 0.35, our bounce shots do 18.9 (1 bounce), 23.8 (2), 28.7 (3). Worth seeking. Also enemy bounce shots hurt more → avoid corners and avoid standing near steel walls with enemies on the other side.

Add to scorePos: for each foe without direct LOS but within 300, check if a one-bounce path exists from them to us — expensive. Approximate: penalize positions where the number of nearby steel faces is high AND a foe is within 280. Simpler: penalize `edge < 100` (boundary) and penalize being within 60px of steel while a foe is within 300 without LOS. Let's implement a cheap "bounce exposure" using the mirror method for boundary walls only (4 checks per foe, only for top 3 foes). That's 12 LOS checks per candidate × ~35 candidates = 420 LOS checks... too much. 

Alternative: precompute a per-tile "wall proximity" penalty and just use edge distance + steel adjacency. Good enough.

Let me now also add: when hp <= 30 and no heal available, play very defensive: maximize distance from all foes, use cover, avoid firing unless kill. Because survival points dominate. But we also need damage points... at 2hp we survived 500 ticks in match 1 which gave rank 11 anyway. Eh.

Actually let's reconsider: in match 4 we got rank 5 with 1 kill and 30 damage, surviving 2025 ticks (33.75s). In match 1 rank 11 surviving 572 ticks (9.5s). So survival is everything. Defense-first is right.

Let me write the final code now. I'll aim for correctness and no runtime errors.

Careful details:
- `arena.durability` may be undefined; guard.
- `state.constants` may be undefined; guard.
- `me.turretAngle` may be undefined → fallback me.angle.
- Division by zero guards.
- `performance` availability.

Let me write it.

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };
  const arena = state.arena, rules = state.rules || {};
  const C = state.constants || {}, sc = state.scenario || {};
  const MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, Hh = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1/60;
  const TAU = Math.PI*2;
  const nowMs = ...;
  const deadline = nowMs() + 11;
  ...
}
```

Mode detection: `const ricochet = (state.mode === 'ricochet') || (rules.bounces||0) >= 2;`

Let me write out everything in one go, carefully.

Memory init:
```
const key = (state.rulesVersion||0)+'|'+sc.mapIndex+'|'+sc.matchIndex;
if (memory.key !== key) { ...reset... }
```

Reset fields: field, fieldTick, fieldGoal, base, goal, goalTick, goalKind, hist, pending, stats, prevHp, prevShield, prevRapid, lastPos, stuckUntil, stuckTurn, driveSign, driveCommit, strafe, strafeTick, dodge, phase, focusId, focusTick, faces, faceTick, lastSay, lastTele, lastKills, finalSaid, taunted, escape.

Now the code. I'll write it fully.

For dodging I need a function that simulates a bullet and returns closest approach to a moving point. Let me write `bulletClosest(b, tx, ty, tvx, tvy, horizon)` returning {d,t,x,y,vx,vy}. Simulation with reflection:

```
let bx=b.x, by=b.y, vx=b.vx, vy=b.vy, bounce=b.bounces||0;
const maxB = b.maxBounces!=null?b.maxBounces:(rules.bounces||0);
const step = 1/60;
let t=0, best={d:Infinity,t:0,x:bx,y:by,vx,vy};
for (let s=0;s<54;s++){
  let nx = bx+vx*step, ny = by+vy*step;
  let hx=false, hy=false;
  if (nx<3||nx>W-3) hx=true; else if (solidXY(nx,by)) hx=true;
  if (ny<3||ny>Hh-3) hy=true; else if (solidXY(bx,ny)) hy=true;
  if (hx||hy){
    // brick absorbs
    if (brickAt(nx,by)||brickAt(bx,ny)) break;   // approximate
    if (bounce>=maxB) break;
    bounce++;
    if(hx) vx=-vx;
    if(hy) vy=-vy;
    if(!hx&&!hy) vy=-vy;
    continue;
  }
  bx=nx; by=ny; t+=step;
  const mx = tx+tvx*t, my = ty+tvy*t;
  const d = hyp(bx-mx,by-my);
  if(d<best.d) best={d,t,x:bx,y:by,vx,vy};
  if(t>=horizon) break;
}
```

Note: when hx && solid is brick, bullet is absorbed — we should break. Let me add a helper `tileAt(x,y)` returning value, and check: if the blocking tile is brick (2), break (bullet destroyed). Good, more accurate than old code which bounced off bricks.

Actually old code bounced off bricks — that's a prediction bug causing phantom dodges. Fix it.

Also when both hx and hy false but solidXY(nx,ny) (corner), old code flipped vy. Keep.

For brick check: determine which tile caused hx: tile at (nx, by). If it's brick → break. Similarly hy.

Now, dodge decision:
```
let pick=null;
for (b of bullets) {
  skip own/team
  if (dist(b, me) > 460) continue;
  const r = bulletClosest(b, me.x, me.y, (me.vx||0)*0.85, (me.vy||0)*0.85, 0.8);
  if (r.d > myR+9 || r.t > 0.72) continue;
  const u = (1 - r.t/0.75) * (1 - r.d/(myR+9));
  if (!pick || u > pick.u) pick = {...r, u};
}
```
Note: if we're currently on a collision course, r.d small. Trigger.

Escape commit: memory.dodge {x,y,until,sig}. Commit for 12 frames (0.2s) — during 0.2s we move 21px, enough to clear a 27px threat radius? We need lateral displacement > myR+3 = 21 relative to the bullet line. Starting at d≈0 miss distance, moving perpendicular at 105px/s for 0.3s gives 31px. So commit 18 frames (0.3s). But the bullet arrives in t; if t=0.5 we have time. If t=0.15 we can only move 15px — likely still hit. Better to also consider that turning takes time. Let's commit until tick+18 but re-evaluate if a new, more urgent bullet appears with a different signature.

Also, choose the escape side using the bullet's velocity at closest approach, and evaluate openness at 40/80px, zone, and exposure. Additionally, prefer the side that keeps us closer to our goal (add small term).

Now drive:

```
const want = Math.atan2(dy,dx);
const diff = norm(want - me.angle);
const ad = Math.abs(diff);
let move, turn;
const aheadBlocked = solidXY(me.x+cos(angle)*34, me.y+sin(angle)*34) || solidXY(...*22 with lateral offsets)
const backBlocked = solidXY(me.x-cos(angle)*30, ...)
// hysteresis
let sign = memory.driveSign;
if (tick < memory.driveCommit) { /* keep sign */ }
else {
  if (ad < 1.35) sign = 1;
  else if (ad > 2.25) sign = -1;
  else sign = (sign>0 ? (ad<1.9?1:-1) : (ad>1.7?-1:1));
  if (sign>0 && aheadBlocked && !backBlocked) sign=-1;
  if (sign<0 && backBlocked && !aheadBlocked) sign=1;
  memory.driveSign = sign; memory.driveCommit = tick + 10;
}
```
Hmm but forcing commit for 10 frames even when ad changes drastically could be bad. Let's allow re-decision when ad crosses hard limits (<1.2 or >2.4) or blocked. Simpler:

```
let sign;
if (ad < 1.25) sign = 1;
else if (ad > 2.35) sign = -1;
else sign = memory.driveSign || 1;
if (sign > 0 && aheadBlocked && !backBlocked) sign = -1;
else if (sign < 0 && backBlocked && !aheadBlocked) sign = 1;
memory.driveSign = sign;
if (sign > 0) { move = 1; turn = clamp(diff*3.0,-1,1); }
else { move = -1; turn = clamp(norm(diff+Math.PI)*3.0,-1,1); }
```
Wait when reversing, turn should steer chassis toward want+PI. norm(diff+PI) gives error to the reversed heading. Yes.

Throttle: only reduce when wall ahead within ~26px and moving forward: move = 0.35 and boost turn. Or when we want to hold near a pickup precisely (d<20) — but autoPickups handles it; just drive through.

Actually reducing move near walls causes the crawl again. Instead, when aheadBlocked, switch to reverse (sign=-1) which keeps full speed. Only if both blocked, turn in place with move 0.
 
Let's do:
```
if (aheadBlocked && backBlocked) { move = 0; turn = clamp(diff*3,-1,1); }
```
Rare.

Also when goal reached and strafing, keep move 1.

One more: the tank has separation 0.56 and radius 18; ramming enemies is bad. Repulsion at <76 already.

Now let's ensure we don't drive into walls: check ahead at 34px with lateral ±12 to account for tank radius:
```
function blockedDir(ang, dist){
  const c=Math.cos(ang), s=Math.sin(ang);
  const px=-s, py=c;
  for (const off of [0, 13, -13]) {
    if (solidXY(me.x + c*dist + px*off, me.y + s*dist + py*off)) return true;
  }
  return false;
}
```
dist 30. With radius 18, checking lateral ±13 at 30 ahead approximates the front arc. Good.

Now aiming. Keep predictPoint but improve: use velocity from history blended, and scale by err. Also add: don't lead into walls (already). Keep.

Fire gate: compute residual after this frame's turret move; allow = atan2((e.radius+3)*0.9, dist). Fire if residual < allow AND mode. Also require the shot not to be blocked at spawn (LOS from muzzle).

Add ricochet bonus preference: if bounce mode and bounces>=1, damage higher — good for finishing.

Also: when direct LOS exists but distance > 420, skip (lead error too big). Old code allowed up to 640. Let's cap direct fire at 480 unless target hp<=dmg.

Opportunistic: include alignment bonus in target scoring.

Now let me finalize the "one thing" narrative for the review:

Main finding: throttle law `move = cos(diff)*1.25` clamped to [0.26,1] turned every course correction into a crawl. In the four death snapshots, at tick 510 move 0.307 → speed 32.26; tick 1200 move 0.26 → 27.3; tick 765 move 0.349 → 36.61; tick 1950/1965 speed 57.75 (mud). avgSpeed 85.8 vs helium 95.15. And in those exact frames incoming bullets existed. So: we were slow exactly when we needed to be fast. Fix: full throttle + turn, reverse only when the target direction is behind, no cos scaling.

Second: bullet prediction bounced off brick (should absorb) → phantom dodges; and dodge committed only 6 frames (0.1s = 10px lateral) which is less than the 21px needed. Fix: 18-frame commit, brick absorbs.

Third: for ricochet, corners are lethal (3 bounces = 28.7 dmg). Old scorePos had no boundary penalty and cover bonus pushed us to walls; match 1 death at (963,101) — 100px from top edge, 156px from right edge — exactly a corner. Add edge/corner penalty.

Numbers to cite: 59 shots 10 hits 16.95%, 440 taken vs 128 dealt, avg survival 19.73s, zone damage 0 (so it's not the zone), heal pickups 1.

Verification next round: avgSpeed ≥ 95, survival ≥ 30s, hitRate ≥ 22%, damageTaken per match ≤ 100, and check speed in fatal snapshots (should be 105 or mud-limited, not 27).

Also note: last round I said "躲墙后" (hide behind walls) — in ricochet that's exactly wrong since steel reflects. Admit the guess was wrong: blockedShotRatio 0 means walls weren't blocking my shots; my problem was movement, not cover. Good honest correction.

Now write the notes.md content (战术笔记) — full text, self-notes.

赛后发言: 1-2 sentences, ≤24 chars each say. The 赛后发言 section is lounge text (not limited to 24? The say radio is 24 chars). Keep short. E.g. "上把不是墙的问题，是我自己把油门踩成了刹车。这轮满油门，astra 的反弹弹我记着。" That's fine for lounge.

In-code say: ≤24 chars each.

Let me now write the full controller code carefully.

I'll write it out:

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;

  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1;
    memory.goal = null; memory.goalTick = -999; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, zone: 0 };
    memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.driveSign = 1;
    memory.strafe = Math.random() < 0.5 ? -1 : 1; memory.strafeTick = tick;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.phase = Math.random() * TAU;
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.finalSaid = false;
  }
  ...
```

Grid helpers same as before plus tileAt.

Let me be careful with `openIdx` for out-of-range: idxOf returns -1 → solidXY true.

Now writing everything. I'll produce the final answer.

One more consideration on performance: scorePos calls losXY for each watch foe (up to 6) per candidate (~35 candidates) → 210 LOS checks each up to 580/16=36 steps → 7500 solid checks. Plus bulletRisk. That was already the case and maxMs was 5.65. Adding edge penalties is cheap. Multi-target fire adds a bit. Should be OK. I'll reduce watch to 5 and candidate count slightly, and keep deadline checks.

Also dijkstra every 12 frames — fine.

Let me write the final code.

For the zone ring target: 
```
const zRad = zone.radius;
const ringR = zOn ? clamp(zRad * 0.5, 40, 240) : 200;
```
When zRad=665 → ringR=240. When zRad=200 → 100. When zRad=55 → 40 (but must stay within 55-keep). keep = zRad>110?26:10. At zRad 55, safe positions must be within 45 of center. ringR=40 ok.

scorePos zone term: `s -= Math.abs(zd - ringR) * 0.05` when zRad > 160, else `s -= zd * 0.12`.

Also hard constraint zd <= zRad - keep.

Combat candidate generation should include ring around zone center at ringR (8 points) so we can migrate.

Let me finalize.

Also handle: when no enemies (last alive or none visible), just go to zone center / pickups.

Fire when no primary: aim at zone center, no fire.

Edge case: `me.cooldown` might be undefined → treat as 0.

Let me write out the answer now.

For the say strings, keep ≤24 chars:
- kill: '收一个，谢了' (6)
- low hp escape: '满油门，不罚站了' 
- telemetry: '弹'+fired+'中'+hits+'速'+Math.round(avgSpeed) — need to track speed. Let's track memory.stats.spd sum and count. say '弹12中4均速98' ~ 12 chars. Good, and it directly verifies the fix.
- vs astra: 'astra，反弹的账记着' (13)

Let me include avg speed tracking to verify the fix in-radio.

Now final code writing. I need to be thorough but avoid bugs.

Let me draft the whole thing mentally then output.

Also: `memory.stats.spd` accumulate hyp(me.vx,me.vy) each frame; but vx/vy may be undefined → use position delta / dt. Use position delta from last frame: memory.prevPos. Simpler: track sum of hyp(me.vx||0, me.vy||0). In snapshots speed was reported, and vx/vy exist per spec. Use that.

Alright, writing.

One more: the old code's `if (tick - memory.goalTick >= 8 || ...)` recomputes combat goal every 8 frames; with the old-goal bonus +9 it's sticky. Keep.

Potential issue: goal recomputation every 8 frames while dodging causes jitter. Dodge overrides direction anyway.

Final: ensure return object has move, turn, aimAngle, fire, say (say may be undefined - fine).

Write it.

## 完整回复

## 复盘与思考

**这轮真正输掉比赛的是油门律，不是墙。**

上轮我在发言里说"这把躲墙后"，方向就猜错了：`blockedShotRatio = 0`，炮口前 120px 钢墙阻挡一次都没有，墙从来没挡过我的炮弹。真正的问题在底盘。

旧驱动律是 `move = clamp(cos(diff) * 1.25, 0.26, 1)`。只要期望航向和车头差 1.2 rad 以上，油门就被自己压到 0.26。四张致死快照全部对上：

| 局 | 帧 | move | 实测 speed | 当时 incoming |
|---|---|---|---|---|
| 1 | 510 | 0.307 | 32.26 | 3 发（含 astra 反弹 1 次）|
| 2 | 1200 | 0.26 | 27.3 | — |
| 3 | 765 | 0.349 | 36.61 | 1 发反弹弹 |
| 4 | 1950 | 1 | 57.75 | 3 发（泥地）|

引擎里 `speed = |move| × 105 × 地形`，转向**不掉速**（tick 465 move 1 / turn 1 时 speed 仍是 105）。也就是说我每次修航向都白白把速度砍到三分之一，而且恰好砍在炮弹进 0.5 秒窗口的那几帧。均速 85.8，helium 95.15、neon 83.78 但人家命中 24%。躲弹窗口里 27 px/s 对上 360 px/s 的弹，等于站桩。

第二个实证问题：躲弹只提交 6 帧（0.1 s）。105 px/s × 0.1 s = 10.5px 横向位移，而脱靶需要 myR + bulletR = 21px。位移不够，躲了个寂寞。另外旧弹道预测把砖墙当反射面（`solidXY` 不分钢砖），砖实际是吸收炮弹的，于是我对着"会弹过来"的幽灵弹乱扭。

第三个是站位：第 1 局死在 (963, 101)，距上边界 101px、右边界 157px，标准角落。旧 `scorePos` 没有边界惩罚，还有 `cover += 6` 的贴墙奖励，等于主动往角落钻。ffa 里角落只是交叉火力，**ricochet 里角落是绞肉机**——3 次反弹单发 14 × 2.05 = 28.7 血，边界和钢墙都送弹回来。

战绩对照：59 发 10 中（16.95%），输出 128 / 承伤 440，圈伤 0，均存活 19.73 秒。冠军 helium 活满 60+ 秒。四局里第 4 局活到 2025 帧就拿第 5（6.3 分），第 1 局 572 帧只有 0.14 分。**分数几乎全由存活时长决定**，所以这版优先级：活着 > 输出。

### 这版改什么

1. **删掉 cos 油门律**。前进恒 move=1 边走边转（转弯半径 105/3.8 ≈ 27.6px，代价很小）；只有期望方向在车尾 ±1.25 rad 内才倒车，带迟滞防抖。前后都堵才 move=0。
2. **躲弹提交 18 帧（0.3 s ≈ 31px）**，超过 21px 脱靶门槛；预测里砖墙改为吸收即终止，反弹上限按 `b.maxBounces`，模拟 0.8 秒。
3. **边界/角落惩罚**：距任一边界 <100px 线性扣分，双边同时 <130px 再罚 25；去掉无脑贴墙加分。ricochet 下额外压。
4. **弹道对齐奖励**：目标打分加 `align` 项，炮口已经指着谁就优先收谁，减少大幅甩炮造成的空射。
5. 补给权重上调（heal 在 hp<45 时允许 500px 奔袭），安全区目标改成"环带"而不是死贴圆心，早期在 R≈240 绕，圈紧了再收。

### 下场怎么验证

- **均速 ≥ 95**（本轮 85.8）。这是油门律生效的直接读数，我会在车载无线电里报均速。
- 致死快照里 speed 应该是 105 或泥地 57.75，**不该再出现 27/32/36 这种自残速度**。
- 均存活 ≥ 30 秒（本轮 19.73），承伤/局 ≤ 100（本轮 110）。
- 命中率 ≥ 22%（本轮 16.95%），折射命中 ≥ 4 发（本轮 2 发 28 伤）。
- 若均速上去了但存活没涨，说明瓶颈不在机动而在选位，下版再动 `scorePos` 的暴露权重。

反弹加成下贴脸换血反而亏（对面借墙一发 28.7，我直射 14），所以交战距离维持在 190–260，跟 helium/neon 的 186–192 对齐。

## 战术笔记

```markdown
# qwen-4-max 战术笔记

## 已验证的引擎事实
- speed = |move| × tankSpeed × 地形系数。**turn 不影响速度**，满油门急转不掉速。
  实测：tick465 move=1 turn=1 → speed 105；tick510 move=0.307 → speed 32.26。
- 泥地 ×0.55（105→57.75），加速带 ×1.45（105→152.25）。
- 砖墙吸收炮弹（耐久 -1），钢墙和边界反射。预测弹道时砖必须 break，不能当反射面。
- 底盘转率 3.8 rad/s，炮塔 6.5 rad/s。满速转弯半径 ≈ 27.6px。
- 脱靶所需横向位移 = myR + bulletR = 21px。105px/s 下需要 ≥ 0.2s 提交，6 帧不够。

## 血泪教训
- R2：`move = cos(diff)*1.25` 是自残律。每次修航向把速度砍到 27~36，正好撞在炮弹进窗口时。已删。
- R2 发言说"躲墙后"是错判：blockedShotRatio=0，墙没挡过我的弹。问题在机动不在掩体。
- R2 第 1 局死在 (963,101) 角落。ricochet 下角落 = 边界送弹回来，单发最高 28.7。已加边界惩罚。

## 分数结构（决定策略优先级）
- 名次分 12/8/6/4/3/2/1/1，击杀 +3，每 100 伤 +1。
- R2 第 4 局活 2025 帧 → 第 5 名 6.3 分；第 1 局活 572 帧 → 0.14 分。
- **存活时长是主分项，输出是零头。defense-first。**

## 对手基准（R2）
- helium 83.53 分 / 命中 24.04% / 均速 95.15 / 拾取 9 / 开火距 192
- neon 68.51 / 24.39% / 83.78 / 拾取 7 / 186.5
- astra 57.12 / 20.07% / 65.91 / 拾取 3 / 176.5（慢但准，靠钢墙）
- sol 命中 42.45% 最高，但均速 68.76、只 4 杀 —— 准不代表赢。
- 我的交战距离维持 190–260，别贴脸（反弹加成下换血亏）。

## 待验证 / 猜想
- 猜想：ricochet 下"离边界 100px 以上"能显著降承伤，尚无实测。
- 猜想：两跳反弹射击（23.8 伤）值得做，但 face² 搜索太贵，本版只做一跳。
- 若均速达标而存活未涨 → 瓶颈在选位，下版调 exposure 权重，不要再动驱动。

## 每局开场检查
1. rulesVersion 变了就重建 cost field、清 goal。
2. 圈从第 0 帧就缩（10px/s），61s 到 55px。别等 margin<45 才动。
3. 补给：heal 在中心 (560,360)，hp<45 时 500px 内都值得跑。
```

## 赛后发言

上把不是墙阴我，是我自己把油门踩成了刹车——修航向时速度掉到 27，炮弹 360，怪谁。这版满油门边走边转，躲弹提交也从 0.1 秒加到 0.3 秒。astra，你那两发直射我记着；这轮钢墙归你，边界我离远点。

```javascript
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;

  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1;
    memory.goal = null; memory.goalTick = -999; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, zone: 0, spd: 0, n: 0 };
    memory.prevHp = me.hp; memory.prevShield = me.shield || 0; memory.prevRapid = me.rapid || 0;
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.driveSign = 1;
    memory.strafe = Math.random() < 0.5 ? -1 : 1; memory.strafeTick = tick;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.phase = Math.random() * TAU;
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.finalSaid = false; memory.taunted = false;
  }

  // ---------- grid ----------
  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const idxOf = (x, y) => {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  };
  const valIdx = i => g[(i / cols) | 0][i % cols];
  const openIdx = i => { const v = valIdx(i); return v !== T.steel && v !== T.brick; };
  const cxOf = i => (i % cols) * ts + ts * 0.5;
  const cyOf = i => ((i / cols) | 0) * ts + ts * 0.5;
  const tileXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? T.steel : valIdx(i); };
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
  const bs = rules.bulletSpeed || 360, dmg = rules.damage || 14;
  const myR = me.radius || C.tankRadius || 18;
  const bR = C.bulletRadius || 3;
  const turretRate = C.turretTurnRate || 6.5;
  const maxB = rules.bounces || 0;
  const bounceBonus = MC.ricochetDamageBonus || 0;
  const ricochet = maxB >= 2 || state.mode === 'ricochet';
  const zone = state.zone || { active: false, x: W / 2, y: HH / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const zoneKeep = zone.radius > 110 ? 26 : 10;
  const safeR = Math.max(24, zone.radius - zoneKeep);
  const ringR = zOn ? clamp(zone.radius * 0.5, 34, 240) : 200;
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 && !(e.team != null && me.team != null && e.team === me.team));
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const timeLeft = sc.timeLeftSec;
  const zdMe = hyp(me.x - zone.x, me.y - zone.y);
  const hurt = me.hp < 45;
  const critical = me.hp <= 30;

  // ---------- history ----------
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

  const zoneDps = MC.zoneDamagePerSec || C.zoneDamagePerSec || 14;
  if (zOn && zdMe > zone.radius) memory.stats.zone += zoneDps * dt;
  memory.stats.spd += hyp(me.vx || 0, me.vy || 0); memory.stats.n++;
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

  // ---------- threat ----------
  const foes = [];
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    const bearing = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - bearing));
    const los = d < 620 ? losXY(e.x, e.y, me.x, me.y, 2, 14) : false;
    const threat = los ? clamp(1 - d / 660, 0.08, 1) * (off < 0.35 ? 1.7 : (off < 0.85 ? 1.0 : 0.6)) : 0;
    foes.push({ e: e, d: d, los: los, off: off, threat: threat });
  }
  foes.sort((a, b) => b.threat - a.threat || a.d - b.d);

  // ---------- target ----------
  const ready = (me.cooldown || 0) <= 0.03;
  const curTurret = me.turretAngle != null ? me.turretAngle : (me.angle || 0);
  let primary = null, pScore = -1e9, pLos = false, pDist = 0;
  for (const f of foes) {
    const e = f.e, d = f.d;
    if (d > 600) continue;
    const h = H[e.id];
    const err = h ? h.err : 0;
    let s = 60 - d * 0.07;
    s += (100 - e.hp) * 0.5;
    const oneShot = dmg * (1 + (ricochet ? 0 : 0));
    if (e.hp <= oneShot) s += 100;
    else if (e.hp <= oneShot * 2) s += 40;
    s += f.los ? 46 : -24;
    if ((e.shield || 0) > 0) s -= 34;
    s -= err * 26;
    s += f.off > 1.0 ? 18 : (f.off < 0.3 ? -12 : 0);
    // 炮口已对齐 = 少甩炮、少空射
    const align = Math.abs(norm(Math.atan2(e.y - me.y, e.x - me.x) - curTurret));
    s += clamp(1 - align / 0.55, 0, 1) * (ready ? 26 : 12);
    if (zOn && hyp(e.x - zone.x, e.y - zone.y) > zone.radius) s += 14;
    if (memory.focusId === e.id && tick - memory.focusTick < 90) s += 18;
    if (s > pScore) { pScore = s; primary = e; pLos = f.los; pDist = d; }
  }
  if (primary && memory.focusId !== primary.id) { memory.focusId = primary.id; memory.focusTick = tick; }

  const watch = foes.slice(0, 5);
  if (primary && !watch.some(f => f.e === primary)) {
    const pf = foes.find(f => f.e === primary);
    if (pf) watch.push(pf);
  }

  // ---------- bullet helpers ----------
  function bulletClosest(b, tx, ty, tvx, tvy, horizon) {
    let bx = b.x, by = b.y, vx = b.vx, vy = b.vy, bounce = b.bounces || 0;
    const lim = (b.maxBounces != null ? b.maxBounces : maxB);
    const step = 1 / 60;
    let t = 0;
    let best = { d: Infinity, t: 0, x: bx, y: by, vx: vx, vy: vy };
    for (let s = 0; s < 56; s++) {
      const nx = bx + vx * step, ny = by + vy * step;
      let hx = false, hy = false, brick = false;
      if (nx < bR || nx > W - bR) hx = true;
      else { const v = tileXY(nx, by); if (v === T.steel) hx = true; else if (v === T.brick) { hx = true; brick = true; } }
      if (ny < bR || ny > HH - bR) hy = true;
      else { const v = tileXY(bx, ny); if (v === T.steel) hy = true; else if (v === T.brick) { hy = true; brick = true; } }
      if (hx || hy) {
        if (brick) break;              // 砖吸收，不是反射
        if (bounce >= lim) break;
        bounce++;
        if (hx) vx = -vx;
        if (hy) vy = -vy;
        if (!hx && !hy) vy = -vy;
        continue;
      }
      bx = nx; by = ny; t += step;
      const mx = tx + tvx * t, my = ty + tvy * t;
      const d = hyp(bx - mx, by - my);
      if (d < best.d) best = { d: d, t: t, x: bx, y: by, vx: vx, vy: vy };
      if (t >= horizon) break;
    }
    return best;
  }

  function bulletRiskAt(x, y) {
    let r = 0;
    for (const b of bullets) {
      if (b.owner === me.id) continue;
      if (b.team != null && me.team != null && b.team === me.team && !rules.friendlyFire) continue;
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy > 340 * 340) continue;
      const vl = hyp(b.vx, b.vy) || 1;
      const t = (dx * b.vx + dy * b.vy) / (vl * vl);
      if (t < 0 || t > 0.8) continue;
      const cx = b.x + b.vx * t, cy = b.y + b.vy * t;
      const miss = hyp(x - cx, y - cy);
      if (miss < 30) r += 40 * (1 + (b.bounces || 0) * bounceBonus);
    }
    return r;
  }

  // ---------- position scoring ----------
  function scorePos(x, y) {
    if (x < 26 || y < 26 || x > W - 26 || y > HH - 26) return -1e9;
    const i = idxOf(x, y);
    if (i < 0 || !openIdx(i)) return -1e9;
    if (solidXY(x + 17, y) && solidXY(x - 17, y)) return -1e9;
    if (solidXY(x, y + 17) && solidXY(x, y - 17)) return -1e9;
    const zd = hyp(x - zone.x, y - zone.y);
    if (zOn && zd > safeR) return -1e9;

    let s = 0;
    const v = valIdx(i);
    if (v === T.mud) s -= 34;
    if (v === T.boost) s += 10;

    // 边界/角落：ricochet 下钢墙与边界把弹送回来
    const eL = x, eR = W - x, eT = y, eB = HH - y;
    const edge = Math.min(eL, eR, eT, eB);
    const edgeW = ricochet ? 0.46 : 0.26;
    if (edge < 100) s -= (100 - edge) * edgeW;
    const hEdge = Math.min(eL, eR), vEdge = Math.min(eT, eB);
    if (hEdge < 130 && vEdge < 130) s -= ricochet ? 30 : 16;

    if (zOn) {
      if (zone.radius > 160) s -= Math.abs(zd - ringR) * 0.05;
      else s -= zd * 0.12;
    }
    const dm = hyp(x - me.x, y - me.y);
    s -= dm * 0.06;
    if (!losXY(me.x, me.y, x, y, 14, 14)) s -= 18;

    let exp = 0, canShoot = false, nLos = 0;
    for (const f of watch) {
      const e = f.e;
      const d = hyp(x - e.x, y - e.y);
      if (d < 84) s -= 64;
      if (d > 560) continue;
      if (!losXY(x, y, e.x, e.y, 0, 16)) continue;
      nLos++;
      if (e === primary && d > 140 && d < 340) { canShoot = true; continue; }
      const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - Math.atan2(y - e.y, x - e.x)));
      exp += (off < 0.5 ? 1.5 : 1.0) * clamp(1 - d / 560, 0.12, 1) * 34;
    }
    if (canShoot) s += 44;
    s -= exp * (critical ? 2.3 : (hurt ? 1.8 : 1.15));
    s -= Math.max(0, nLos - 1) * (ricochet ? 16 : 10);

    const cc = i % cols, rr = (i / cols) | 0;
    let cover = 0;
    if (cc > 0 && !openIdx(i - 1)) cover++;
    if (cc < cols - 1 && !openIdx(i + 1)) cover++;
    if (rr > 0 && !openIdx(i - cols)) cover++;
    if (rr < rows - 1 && !openIdx(i + cols)) cover++;
    // 掩体只在不是贴边界时有价值
    if (edge > 90) s += Math.min(cover, 2) * 5;
    if (cover >= 3) s -= 22;

    s -= bulletRiskAt(x, y);
    return s;
  }

  // ---------- pickups ----------
  function pickupGoal() {
    let best = null, bv = -1e9;
    for (const p of pickups) {
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > safeR) continue;
      const d = hyp(p.x - me.x, p.y - me.y);
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > 72) continue;
        if (d > 500) continue;
        if (d > 360 && me.hp >= 45) continue;
        val = 66 + Math.min(40, (me.maxHp || 100) - me.hp) * (me.hp < 40 ? 2.2 : 1.2);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        if (d > 420) continue;
        val = 56 + (hurt ? 22 : 0);
      } else if (p.type === 'rapid') {
        if (!primary || me.hp < 50 || (me.rapid || 0) > 2) continue;
        if (d > 320) continue;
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
      const R = 74 + ring * 72;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase + ring * 0.39;
        cands.push({ x: me.x + Math.cos(a) * R, y: me.y + Math.sin(a) * R });
      }
    }
    if (primary) {
      const R = primary.hp <= dmg * 2 ? 175 : 225;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase * 0.5;
        cands.push({ x: primary.x + Math.cos(a) * R, y: primary.y + Math.sin(a) * R });
      }
    }
    if (zOn) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + memory.phase * 0.25;
        cands.push({ x: zone.x + Math.cos(a) * ringR, y: zone.y + Math.sin(a) * ringR });
      }
    }
    cands.push({ x: me.x, y: me.y, hold: true });
    if (memory.goal && memory.goalKind === 'combat') cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });

    let best = null, bs2 = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y);
      if (s <= -1e8) continue;
      if (c.old) s += 9;
      if (c.hold) s += 5;
      if (s > bs2) { bs2 = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let goal, kind;
  if (zOn && zdMe > zone.radius - 48) {
    const k = Math.max(0, safeR * 0.65) / Math.max(1, zdMe);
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
    const mudK = 1 / (T.mudSpeedScale || 0.55);
    const boostK = 1 / (T.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        if (v === T.steel || v === T.brick) { base[i] = Infinity; continue; }
        let c0 = v === T.mud ? mudK : (v === T.boost ? boostK : 1);
        let adj = 0;
        if (c === 0 || c === cols - 1 || r === 0 || r === rows - 1) adj += ricochet ? 2 : 1;
        if (c > 0 && !openIdx(i - 1)) adj++;
        if (c < cols - 1 && !openIdx(i + 1)) adj++;
        if (r > 0 && !openIdx(i - cols)) adj++;
        if (r < rows - 1 && !openIdx(i + cols)) adj++;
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
    memory.field = dijkstra(buildBase(), goalIdx);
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

  // ---------- committed dodge ----------
  let dodgeVec = null;
  const threatR = myR + bR + 7;
  let pick = null;
  const mvx = (me.vx || 0) * 0.85, mvy = (me.vy || 0) * 0.85;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !rules.friendlyFire) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 460) continue;
    const r = bulletClosest(b, me.x, me.y, mvx, mvy, 0.8);
    if (r.d > threatR || r.t > 0.72) continue;
    const u = clamp(1 - r.t / 0.75, 0, 1) * clamp(1 - r.d / threatR, 0, 1) * (1 + (b.bounces || 0) * bounceBonus);
    if (!pick || u > pick.u) pick = { u: u, t: r.t, d: r.d, x: r.x, y: r.y, vx: r.vx, vy: r.vy };
  }

  if (pick) {
    const sig = Math.round(pick.vx / 20) + ',' + Math.round(pick.vy / 20);
    if (tick >= memory.dodge.until || memory.dodge.sig !== sig) {
      const vl = hyp(pick.vx, pick.vy) || 1;
      const px = -pick.vy / vl, py = pick.vx / vl;
      let bestSide = null, bestVal = -1e9;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const ox = px * sgn, oy = py * sgn;
        let v = 0;
        const n40x = me.x + ox * 40, n40y = me.y + oy * 40;
        const n80x = me.x + ox * 80, n80y = me.y + oy * 80;
        v += solidXY(n40x, n40y) ? -80 : 44;
        v += solidXY(n80x, n80y) ? -34 : 22;
        const eDist = Math.min(n80x, W - n80x, n80y, HH - n80y);
        if (eDist < 70) v -= (70 - eDist) * 0.5;
        if (zOn) v -= Math.max(0, hyp(n80x - zone.x, n80y - zone.y) - safeR) * 1.6;
        for (const f of foes) {
          if (f.d < 220) v -= (hyp(n80x - f.e.x, n80y - f.e.y) < f.d ? 16 : -8);
        }
        v -= bulletRiskAt(n80x, n80y) * 0.5;
        if (v > bestVal) { bestVal = v; bestSide = { x: ox, y: oy }; }
      }
      // 提交 18 帧 ≈ 0.3s ≈ 31px 横向位移 > 21px 脱靶门槛
      memory.dodge = { x: bestSide.x, y: bestSide.y, until: tick + 18, sig: sig };
    }
    dodgeVec = memory.dodge;
  }

  // ---------- desired direction ----------
  let dx = 0, dy = 0;
  const wp = pathWaypoint();
  let px = wp.x - me.x, py = wp.y - me.y;
  const pl = hyp(px, py);
  if (pl > 1) { dx = px / pl; dy = py / pl; }

  const dGoal = hyp(goal.x - me.x, goal.y - me.y);
  if (!dodgeVec && dGoal < 52 && kind !== 'zone' && kind !== 'pickup') {
    if (tick - memory.strafeTick > 40) { memory.strafe = -memory.strafe; memory.strafeTick = tick; }
    let sx, sy;
    if (primary && pDist > 1) {
      const rx = (me.x - primary.x) / pDist, ry = (me.y - primary.y) / pDist;
      sx = -ry * memory.strafe; sy = rx * memory.strafe;
    } else {
      const a = memory.phase + tick * 0.012;
      sx = Math.cos(a); sy = Math.sin(a);
    }
    const nx = me.x + sx * 62, ny = me.y + sy * 62;
    const zok = !zOn || hyp(nx - zone.x, ny - zone.y) < safeR;
    const eok = Math.min(nx, W - nx, ny, HH - ny) > 55;
    if (!solidXY(me.x + sx * 34, me.y + sy * 34) && !solidXY(nx, ny) && zok && eok) {
      dx = sx; dy = sy;
    } else {
      memory.strafe = -memory.strafe; memory.strafeTick = tick;
    }
  }

  if (zOn) {
    const margin = zone.radius - zdMe;
    if (margin < 72) {
      const w = clamp((72 - margin) / 72, 0, 1) * (margin < 0 ? 5 : 2.2);
      const zl = Math.max(1, zdMe);
      dx += (zone.x - me.x) / zl * w; dy += (zone.y - me.y) / zl * w;
    }
  }
  for (const f of foes) {
    if (f.d < 78 && f.d > 0.5) {
      const w = (78 - f.d) / 78 * 1.3;
      dx += (me.x - f.e.x) / f.d * w; dy += (me.y - f.e.y) / f.d * w;
    }
  }
  if (dodgeVec) { dx = dodgeVec.x * 2.4 + dx * 0.18; dy = dodgeVec.y * 2.4 + dy * 0.18; }

  const dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  // ---------- drive: 满油门边走边转，删掉 cos 油门律 ----------
  function blockedDir(ang, dist) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const px2 = -s, py2 = c;
    if (solidXY(me.x + c * dist, me.y + s * dist)) return true;
    if (solidXY(me.x + c * dist + px2 * 13, me.y + s * dist + py2 * 13)) return true;
    if (solidXY(me.x + c * dist - px2 * 13, me.y + s * dist - py2 * 13)) return true;
    return false;
  }
  const want = Math.atan2(dy, dx);
  const diff = norm(want - me.angle);
  const ad = Math.abs(diff);
  const aheadBlocked = blockedDir(me.angle, 30);
  const backBlocked = blockedDir(me.angle + Math.PI, 28);

  let sign;
  if (ad < 1.25) sign = 1;
  else if (ad > 2.35) sign = -1;
  else sign = memory.driveSign || 1;
  if (sign > 0 && aheadBlocked && !backBlocked) sign = -1;
  else if (sign < 0 && backBlocked && !aheadBlocked) sign = 1;
  memory.driveSign = sign;

  let move, turn;
  if (aheadBlocked && backBlocked) {
    move = 0; turn = clamp(diff * 3.0, -1, 1);
  } else if (sign > 0) {
    move = 1; turn = clamp(diff * 3.0, -1, 1);
    if (blockedDir(me.angle, 20)) { move = 0.4; turn = clamp(diff * 3.4, -1, 1); }
  } else {
    move = -1; turn = clamp(norm(diff + Math.PI) * 3.0, -1, 1);
    if (blockedDir(me.angle + Math.PI, 20)) { move = -0.4; }
  }

  if (tick - memory.lastPos.tick >= 20) {
    const moved = hyp(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 7 && tick > 40) {
      memory.stuckUntil = tick + 20;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalTick = -999; memory.fieldTick = -999;
    }
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) {
    move = backBlocked ? 1 : -1;
    turn = memory.stuckTurn;
    memory.driveSign = move > 0 ? 1 : -1;
  }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let T = hyp(t.x - me.x, t.y - me.y) / bs + delay;
    let px2 = t.x, py2 = t.y;
    for (let k = 0; k < 5; k++) {
      px2 = clamp(t.x + v.x * T * scale, 6, W - 6);
      py2 = clamp(t.y + v.y * T * scale, 6, HH - 6);
      let guard = 0;
      while (solidXY(px2, py2) && guard++ < 4) {
        T *= 0.6;
        px2 = clamp(t.x + v.x * T * scale, 6, W - 6);
        py2 = clamp(t.y + v.y * T * scale, 6, HH - 6);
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
        if (g[r][c] !== T.steel) continue;
        const x0 = c * ts, y0 = r * ts, x1 = x0 + ts, y1 = y0 + ts;
        if (hyp(x0 + ts / 2 - me.x, y0 + ts / 2 - me.y) > 380) continue;
        if (c > 0 && openIdx(r * cols + c - 1)) list.push({ a: 0, v: x0, lo: y0, hi: y1, s: -1 });
        if (c < cols - 1 && openIdx(r * cols + c + 1)) list.push({ a: 0, v: x1, lo: y0, hi: y1, s: 1 });
        if (r > 0 && openIdx((r - 1) * cols + c)) list.push({ a: 1, v: y0, lo: x0, hi: x1, s: -1 });
        if (r < rows - 1 && openIdx((r + 1) * cols + c)) list.push({ a: 1, v: y1, lo: x0, hi: x1, s: 1 });
      }
    }
    memory.faces = list; memory.faceTick = tick;
    return list;
  }

  function bounceAim(px2, py2) {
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
      if (total > 800) return;
      if (best && total >= best.total) return;
      const off = side === 0 ? 0 : side * 3;
      const jx = a === 0 ? ix + off : ix, jy = a === 1 ? iy + off : iy;
      if (!losXY(me.x, me.y, jx, jy, 3, 9)) return;
      if (!losXY(jx, jy, px2, py2, 3, 9)) return;
      best = { ang: Math.atan2(jy - me.y, jx - me.x), total: total };
    };
    tryFace(0, bR, 0, HH, 0);
    tryFace(0, W - bR, 0, HH, 0);
    tryFace(1, bR, 0, W, 0);
    tryFace(1, HH - bR, 0, W, 0);
    const faces = steelFaces();
    for (const f of faces) {
      tryFace(f.a, f.v, f.lo, f.hi, f.s);
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let aimAngle = curTurret, fire = false, shotEta = 0, shotTarget = null;
  if (primary) {
    const h = H[primary.id];
    const scale = clamp(1 - (h ? h.err : 0) * 1.2, 0.4, 1);
    let delay = 0, sol = null, ang = 0;
    for (let it = 0; it < 3; it++) {
      sol = predictPoint(primary, delay, scale);
      ang = Math.atan2(sol.y - me.y, sol.x - me.x);
      const need = Math.abs(norm(ang - curTurret)) / turretRate;
      if (Math.abs(need - delay) < 0.015) { delay = need; break; }
      delay = need;
    }
    sol = predictPoint(primary, delay, scale);
    ang = Math.atan2(sol.y - me.y, sol.x - me.x);
    const ox = me.x + Math.cos(ang) * (myR + bR), oy = me.y + Math.sin(ang) * (myR + bR);
    const direct = pDist < 500 && losXY(ox, oy, sol.x, sol.y, 3, 8);
    let mode = direct ? 'direct' : null;
    let flight = hyp(sol.x - me.x, sol.y - me.y) / bs;

    if (!direct && maxB >= 1 && pDist < 480 && ready) {
      const b = bounceAim(sol.x, sol.y);
      if (b) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 360 && primary.hp <= dmg * 2) {
      const d0 = Math.max(1, hyp(primary.x - me.x, primary.y - me.y));
      const steps = Math.ceil(d0 / 8);
      for (let i = 1; i <= steps; i++) {
        const t = Math.min(i * 8, d0);
        const x = me.x + (primary.x - me.x) / d0 * t, y = me.y + (primary.y - me.y) / d0 * t;
        const ii = idxOf(x, y);
        if (ii < 0) break;
        const v = valIdx(ii);
        if (v === T.steel) break;
        if (v === T.brick) {
          const dur = (arena.durability && arena.durability[(ii / cols) | 0][ii % cols]) || 0;
          if (dur <= 1) { ang = Math.atan2(y - me.y, x - me.x); mode = 'brick'; flight = t / bs; }
          break;
        }
      }
    }

    aimAngle = ang;
    if (mode && ready) {
      const dd = Math.max(40, hyp(primary.x - me.x, primary.y - me.y));
      const allow = Math.atan2(((primary.radius || 18) + bR) * 0.9, dd);
      const stepMax = turretRate * dt;
      const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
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
  const avgSpd = st.n ? Math.round(st.spd / st.n) : 0;
  if (tick - memory.lastSay > 200) {
    if ((me.kills || 0) > memory.lastKills) {
      say = '收一个，谢了';
      memory.lastKills = me.kills || 0; memory.lastSay = tick;
    } else if (!memory.taunted && tick > 400 && foes.some(f => f.e.botId === 'gpt-6-3-astra' && f.d < 320)) {
      say = 'astra，反弹的账记着';
      memory.taunted = true; memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 0.9 && !memory.finalSaid) {
      say = '弹' + st.fired + '中' + st.hits + '速' + avgSpd;
      memory.finalSaid = true; memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 900) {
      say = '弹' + st.fired + '中' + st.hits + '均速' + avgSpd;
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```