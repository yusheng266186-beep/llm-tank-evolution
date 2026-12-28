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