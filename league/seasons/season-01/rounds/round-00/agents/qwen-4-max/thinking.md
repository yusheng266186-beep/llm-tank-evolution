We need to produce a tank controller for a free-for-all battle. Let me design carefully.

Key facts:
- 13 tanks total (me + 12). FFA, 4 matches, 4500 frames each (75s).
- HP 100, speed 105 px/s, bullet 360 px/s, cooldown 0.82s, damage 14, bounces max 1, vision full map.
- Zone center (560,360), initial radius 665.7, shrinking from frame 1 at 6px/s, min 55. At 75s radius = 665.7 - 450 = 215.7.
- Pickups: heal at center (560,360), shield (220,360), rapid (900,360). Respawn every 7s random.
- Scoring: last alive wins; timeout: alive first, then kills, then HP. N points for first, N-k for k≥2, +1 per kill.

So with 13 tanks, kills are valuable (+1 each), and survival matters a lot (first = 13 points, second = 11, third = 10...). Actually N-k: k=2 → 11, k=3 → 10, k=4 → 9. So surviving matters more than kills mostly. But kills give +1 each and also eliminate competitors.

Strategy: survive to end, stay in zone, pick up heals/shields, engage opportunistically at medium range with lead prediction, avoid bullets, use walls for cover, break bricks to open lines but keep cover.

Important: zone shrinks to 215.7 at end; center fixed (560,360). So everyone converges to center. Mud slows. Need to handle mud avoidance.

Design components:

1. Rules/version handling: recompute derived constants when rulesVersion changes; clear path cache.

2. Movement: use a steering approach with a grid-based path (A* or BFS on tiles) toward a goal point, plus local avoidance of bullets and enemies. Given 16ms per frame budget and 28x18=504 tiles, BFS is cheap. Do pathfinding every ~15 frames or when goal changes significantly.

3. Goal selection:
   - If outside zone or near zone edge → move toward safe interior point.
   - If low HP and heal pickup available and reachable safely → go get it.
   - Shield/rapid pickups: value them, especially early.
   - Otherwise: pick a fighting position at preferred range from the nearest/weakest enemy, with cover, inside zone.

4. Combat: aim with predictive lead using iterative solution for intercept time; check line of sight (raycast through grid, bricks block, steel blocks); consider one bounce shot off steel when no direct LOS (optional, adds complexity — maybe implement simple mirrored-target bounce check against steel walls and arena boundaries).

Actually bounce shots: bullet reflects off steel and boundaries. Max 1 bounce. Implementing a mirror-image approach: for arena boundaries, mirror target across the wall line, check path from self to mirror point crosses that boundary segment and that the reflection point is reachable... For simplicity, do direct shots plus boundary-bounce shots when target is behind brick? Hmm, bricks absorb bullets, so bouncing off arena boundary can hit enemies around corners. That's a nice edge but risky. Let me implement a limited bounce search: for each of 4 arena walls, mirror the predicted target position, compute straight line from muzzle to mirrored point; find intersection with the wall; verify segment self→wallPoint is clear and wallPoint→target is clear; also verify the wall at that point is actually boundary (always is) and no steel/brick blocking. Then aim at wall point. Only use when no direct shot. Also need to check bounce doesn't hit other things. Keep it optional and gated.

Actually with 13 tanks in FFA and full vision, direct shots will be plentiful. Bounce logic adds risk of wasted shots and complexity. I'll include a cheap version for boundary walls only, used when no direct LOS and enemy within ~450px.

5. Bullet dodging: for each enemy bullet, compute if its trajectory passes near us within time horizon; compute perpendicular distance and time to closest approach. If threat, steer perpendicular away. Also account for bullet bounce? Predict bullets one step ahead with reflection maybe — keep simple: simulate bullet forward up to ~0.6s with grid collision & reflection (cheap: bullets few). Actually simulating each bullet ~40 steps of 4px... bullets maybe 20 on field → 800 steps, each with grid lookup — fine within 16ms. But do it every frame? Let's simulate at coarse step (bullet moves 6px/frame at 360*1/60=6px). Use step of 6px, up to 45 steps (0.75s) → 20 bullets * 45 = 900 checks. Fine.

Simpler threat: compute closest approach analytically for straight line, plus check wall blocking between bullet and us. Then dodge direction perpendicular to bullet velocity, choosing side away from bullet path and toward safety.

6. Fire control: fire when cooldown ready (self.cooldown <= 0), aim error small, LOS clear, target within effective range, and predicted hit probability decent. Avoid firing when a teammate... FFA friendlyFire false but no allies. Avoid firing when shot would hit a brick that we don't want to break? Breaking bricks is fine, opens lines. But shooting bricks wastes shots; only shoot bricks if they block path to enemy and enemy is close? Actually brick has 3 HP, 3 shots to break — expensive. Prefer moving to get LOS.

Also avoid shooting when enemy has shield (shield blocks one shot) — actually shooting removes their shield which is useful, but wastes damage. Prefer target without shield if equally good.

Target selection: score by distance (prefer 150-380px), low HP (finish kills), whether they're aiming at us, whether we have LOS, whether they're low-shield. Prefer finishing kills (hp <= 14 → kill) for +1 point.

7. Anti-crowding: separation from other tanks (avoid ramming, they might be at close range). Keep preferred distance ~220-320 px: far enough to dodge (bullet travel 0.6-0.9s gives dodge time), close enough to hit.

Actually with speed 105 and bullet 360, dodging is feasible at range > 250. At close range <120, hits are near-guaranteed both ways. Damage 14, 8 hits to kill. Cooldown 0.82 → ~1.2 shots/s. Trading at close range is a coin flip. Better: mid-range kiting with dodging, and let others fight. Since scoring rewards survival heavily, play safe: stay near zone edge-ish but inside, keep cover, snipe weakened enemies, grab heals.

But "到时存活车优先，依次比击杀、剩余血量" — at timeout, alive tanks ranked by kills then HP. With 13 tanks and 75s, likely many die. If several survive, kills matter. So we want some kills. Aim for finishing blows on low-HP enemies.

Let me think about zone: at t=75, radius 215.7 centered (560,360). Zone damage 8/s outside. Radius shrinks 6px/s. Our speed 105 px/s >> 6, so staying inside is easy. Keep a margin: target position within radius - 60 or so.

Spawn positions unknown; presumably around the map. Initial radius 665.7 covers most of arena (arena diagonal half ~ 666). Actually arena 1120x720, center (560,360), corner distance = sqrt(560²+360²)=665.7. So initial zone exactly covers corners. Good.

Pickups: heal at center — contested. Shield at (220,360), rapid at (900,360).

Plan: early game grab shield or rapid if near, then fight at mid range near cover, converge to center as zone shrinks, grab heals when hp < 60.

Let me now think about the pathfinding & movement more concretely.

Grid: 28 cols x 18 rows, tile 40. Tank radius 18, so tank diameter 36 < 40 — can fit through 1-tile gaps but barely (needs alignment). For pathfinding, treat a tile as passable if empty/mud/boost, and require... To be safe, mark tiles adjacent to blocked tiles as "tight" with higher cost, and use a path that prefers open corridors. Simple approach: cost map with base cost 1 for open, mud cost 1.8, boost 0.7, plus penalty for tiles adjacent to walls (0.6) to keep center of corridors. Then Dijkstra (uniform-ish costs) from goal → produces distance field; then steer downhill. That's robust: compute a distance field from goal over the grid with Dijkstra using a simple bucket/priority queue. 504 nodes — trivial.

Then movement: desired direction = gradient of distance field toward goal, but use "waypoint" = center of next tile along the best descent, and when close to goal use direct vector. Also add local avoidance forces (bullets, enemies, zone).

Alternative simpler and robust: use the distance field to pick a target tile among neighbors (8-dir) minimizing dist + penalties, then steer to its center. Recompute field when goal tile changes or every 20 frames.

Steering: combine
- path direction (weight 1)
- bullet dodge (strong, weight up to 2.5 when imminent)
- zone pull (if outside or near edge)
- separation from enemies too close (< 90px)
- pickup attraction handled by goal selection

Then convert desired world direction to move/turn: compute angle diff to chassis angle; if |diff| > ~1.9 rad, reverse (move negative and turn toward reversed heading) — tanks can drive backwards at same speed presumably (move negative). Yes move ∈ [-1,1] backward. Using reverse avoids slow turning. Turn = clamp(diff / 0.5, -1, 1) roughly; chassisTurnRate 3.8 rad/s → 0.063 rad/frame. To align 90° takes ~0.4s. Movement while turning: scale move by cos(diff) maybe, but keep moving to dodge. Let's do: if |diff| <= 1.2 → move = 1 (or cos-scaled min 0.35), turn = clamp(diff*2.5). If |diff| > 1.9 → move = -1, turn = clamp((diff - sign*π)*2.5) i.e. align rear. Between: move = 0.3, turn full.

Turret: aimAngle directly (world angle). The engine presumably rotates turret toward aimAngle at turretTurnRate 6.5 rad/s. Fire when turret aligned within threshold — but we don't know actual turret angle error... we do: self.turretAngle. So check angular error between turretAngle and desired aim < ~0.06 rad + accounting for target angular size. Fire when error small enough that predicted shot hits: allowed error ≈ atan(radius / dist) * 0.8. Also require cooldown <= 0.

Also lead prediction must account for turret turn delay: aim at predicted position where target will be when turret can align. Compute needed turret rotation time = |angleDiff| / 6.5, then predict target at t = interceptTime + turnTime? Iterative: predict target position at time t, compute aim angle, compute turret time, adjust. Simpler: iterate intercept solution using target current velocity, then add turret alignment delay to prediction time and re-solve. Two iterations fine.

Target velocity: use vx, vy given. Enemies may be dodging, so prediction imperfect; prefer targets moving predictably (low |v| or straight). Track history of enemy positions in memory to estimate velocity more robustly and detect erratic movement. Also track enemy last-seen tick, their heading changes.

Memory usage: track per-enemy position history (few frames) for velocity smoothing, and record our shots (tick, target id, predicted point) to compute hit rate — the review asks for "打了几发才命中" stats. We can track shots fired and hits detected (enemy.hp drop or enemy.hit flag). Let's implement shot tracking: when we fire, record {tick, targetId, expectedHitTick, aimPoint}. Then check enemy hp decrease within window → count hit. Also count damage taken outside zone (we can compute: if outside zone, accumulate 8*dt) for the review "多少血丢在圈外". Also say stats occasionally? The say limit 24 chars. Could broadcast taunts occasionally. Keep say sparse (e.g., on kill or when winning). Actually say is optional; use rarely to avoid noise. Maybe on kill: "拿下 X" etc. Let's include a light say on kill and on low-hp escape. Keep ≤24 chars (Chinese chars count as chars presumably). Keep short.

Also we should log stats to memory so the post-match review can use them — but the review is written by me from 战报 provided by the judge. Still, memory stats help. We can't read memory after match though (the harness gives 战报). Fine, keep counters anyway; maybe emit via say at end? Not needed.

Now let's think about the "one thing that really affects winning" for round 0 review: no battle yet, so describe plan and what to measure: shots/hit ratio, zone damage taken, deaths cause, pickup count.

Let me now write the controller carefully with attention to correctness and runtime.

Structure:

```js
function think(state, memory) {
  // init
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) { recompute constants; reset caches }
  ...
  return {move, turn, aimAngle, fire, say};
}
```

Note: entry `think(state, memory)` — must be a global function. Deliver standalone code, no external deps. I'll write `function think(state, memory) {...}` with helper functions declared inside or outside (outside is fine, all in one code block).

Let me define helpers:

- `angNorm(a)` → (-π, π]
- `tileAt(arena, x, y)` → grid value with bounds → steel outside.
- `isSolid(v)` → v===1 || v===2 (steel & brick block bullets and tanks).
- `rayClear(arena, x0,y0,x1,y1, opts)` → step along at 6px increments checking tile solid; return {clear, hitType, dist}. For LOS we need blocking; for shooting we want clear to target. Use step 8px maybe (tile 40, so 8px step won't skip tiles since min tile 40 — a ray could clip a corner but fine). Use step = 10 for speed, but for accuracy near tank radius use 8.

Actually careful: bullets have radius 3 and tank radius 18; a ray that grazes a wall corner might actually be blocked for the bullet. Add margin: check tiles at offsets perpendicular ±? Simplify: check the center ray plus two parallel rays offset by ±10px perpendicular? That triples cost. Instead check center ray with a "wall inflation": treat a tile as blocking if the ray passes within ~6px of it... Simpler: sample points along ray and check the tile at each point AND require that the point is at least (bulletRadius+2) from solid tile boundary? Hmm.

Pragmatic: sample every 8px; at each sample check tile solid. Also check the 4 neighboring tiles only if the sample is within 5px of their edge... too costly. Let's just do center-ray sampling at 6px and additionally treat "tight" shots (ray passing near corners) as lower confidence. Good enough.

- `predictAim(shooter, target, bulletSpeed, extraDelay)` → iterative intercept:
```
let t = dist/bulletSpeed;
for (i=0;i<4;i++){
  px = target.x + target.vx*t; py = target.y + target.vy*t;
  t = hypot(px-sx, py-sy)/bulletSpeed;
}
```
Clamp predicted point inside arena and not inside solid tile (if inside solid, fall back to current position or skip).

- Muzzle position: self.x + cos(aim)*(radius+ muzzleInset?) Actually muzzleInset 1 suggests bullet spawns at radius - 1? Let's use radius + 2 for LOS origin checks; use self center for distance math but check ray from muzzle to target so we don't shoot a wall right in front. Use origin = self.x + cos(a)*(r+3).

- Bounce shot: mirror across arena boundaries. For wall x=0: mirrored target (−tx, ty). Line from self to mirrored crosses x=0 at y = sy + (ty−sy)*(0−sx)/(mx−sx)... compute intersection param. Then check reflection point within [0, height], path self→refl clear and refl→target clear. Similar for x=W, y=0, y=H. Also steel tiles could reflect but too complex; boundaries only. Note: does the bullet bounce off arena boundary? "钢墙和边界可反弹" — yes.

But careful: bullet bounces max 1, and after bounce it can hit. Also our own bullet doesn't hurt us. Bounce shots are a nice trick. Include with lower priority.

- Distance field pathfinding: 
```
function buildField(arena, goalTile, costFn) -> Float32Array(cols*rows)
```
Dijkstra with a simple binary heap or bucket queue. Costs: entering tile cost = base(tile) + wallAdjPenalty. Use 4-neighbor + diagonal? 8-neighbor with diagonal cost √2 and corner-cut prevention. Let's do 8-neighbor for smoother paths.

504 tiles * 8 = 4032 edges, heap ops fine. Recompute at most every ~12 frames or when goal changes tile. Cache in memory (but memory must be JSON-serializable? Probably it's just an object persisted; Float32Array may be fine but safer to use plain arrays). Use plain Array of numbers.

Actually, do we even need full pathfinding? Maps: cross fortress, brick maze, open sniper field, four quadrants. Brick maze needs pathing. Yes, include Dijkstra.

Simplify: compute field from goal, then movement picks best neighbor tile center. But that yields zig-zag; add smoothing: from current position, look ahead along descending field to find a farthest visible waypoint (string pulling): iterate tiles along the path (greedy descent from current tile) up to ~12 steps, and pick the farthest one whose center is reachable by straight clear ray (with tank clearance). Then steer toward that waypoint. This gives smooth motion.

Tank clearance ray: check ray with radius margin — sample points and check tile at point plus tiles at ±(r-2) perpendicular offsets. That's 3 samples per step; step 10px over ≤400px = 40 steps *3 = 120 lookups per candidate; with up to 8 candidates = ~1000 lookups. Fine, but do it only when recomputing waypoint (every few frames).

Let me structure movement:

```
goal = chooseGoal(state, memory)  // world point
if (goal changed tile || tick - lastFieldTick > 15) field = dijkstra(goal)
waypoint = stringPull(field, self)
desiredDir = normalize(waypoint - self)
```

Then local modifiers.

Bullet avoidance:
For each bullet not owned by us (and team != ours; FFA all enemies), simulate:
- relative position, velocity. Compute time to closest approach t* = -(rel·vel)/|vel|², clamp [0, 1.2].
- closest distance d. If d < self.radius + bulletRadius + 14 (margin) and t* < 1.0 → threat.
- Check that bullet path to us isn't blocked by wall (ray from bullet pos to predicted closest point) — if blocked, ignore (unless it bounces... ignore).
- Dodge: direction perpendicular to bullet velocity, sign chosen to increase distance from bullet line: side = sign(cross(vel, rel)) → move away along that side. Add force weight ∝ (1 - t*) and (1 - d/threshold).
- Also consider "speed along" — moving perpendicular is best.

Additionally, if a bullet is very imminent (t* < 0.15) and we can't dodge, maybe reverse. The perpendicular force handles it.

Also we should account for our own velocity: dodging requires chassis alignment; the desired direction combining path + dodge may conflict. Weight dodge heavily (e.g., 2.2 vs path 1.0) when t* < 0.5.

Enemy avoidance: if enemy within 70px, push away (separation) to avoid collision (separation constant 0.56 suggests engine pushes tanks apart). Also avoid enemies with high hp at close range.

Zone: if dist from zone center > radius - 45 → add strong pull inward (weight scaled). If outside → weight 4.

Goal selection logic (priority):
1. If outside zone or predicted outside soon: goal = point toward center at radius*0.6 (or nearest safe tile). Actually just set goal = zone center-ish offset toward our side: goal = center + normalize(self-center) * min(currentDist, radius*0.55). Ensures we move inward but not all the way to the meat grinder center.
2. If hp <= 55 and a heal pickup exists and reachable (path distance) and not too dangerous → goal = heal.
3. If shield pickup exists and we have no shield and it's within ~350px and inside zone → goal = shield.
4. If rapid pickup and within ~300 and we plan to fight → maybe.
5. Combat positioning: choose target enemy (best score). Desired standoff distance D = 260 (adjust: if enemy hp low, close in to 180 to finish; if our hp low, keep 340). Goal = point at distance D from enemy, on our side, inside zone, preferably with cover nearby and not in mud. Sample candidate points around enemy at radius D (12 angles) plus points around zone center; score by: inside zone margin, LOS to enemy (want clear LOS for shooting, but also want cover from OTHER enemies), distance from us (prefer nearby), mud penalty, distance from other enemies (avoid being surrounded), brick adjacency for cover.

Hmm — want LOS to target but cover from others. Score = w1*losToTarget + w2*(-exposure to others) + w3*(-travelDist) + w4*zoneSafety - mud.

That's a decent amount of computation: 12 candidates * (LOS to target + LOS to up to 12 others) = 12*13 ray casts * ~40 samples = 6000 lookups. Every ~10 frames that's fine (16ms budget per frame; 6000 simple ops ≈ <1ms). Actually ray casts of 400px at 8px = 50 samples; 12*13*50 = 7800 tile lookups — fine, ~0.3ms. OK.

But do it every 10 frames and cache goal. Also hysteresis: keep current goal if new score isn't better by margin.

Simplify to reduce risk: candidate set = 16 points around target at standoff distance + 8 points around current position (small offsets) + zone-safe fallback. Evaluate.

Let me also handle "no enemies visible" (all dead or vision) → goal = zone center area / nearest pickup.

Endgame: if few enemies left (1v1), be more aggressive if we have HP advantage, else kite and use zone. Also at timeout approaching (timeLeftSec < 10) and we're alive with kills lead → avoid risk, stay in zone, keep distance. Actually ranking at timeout: alive first, then kills, then HP. If we're alive and others alive with more kills, we should try to get kills. Hmm. Let's incorporate: if timeLeft < 15 and our kills < max enemy kills among alive → seek engagement to steal kills; else play safe (avoid damage, keep HP high).

Also "最后存活者获胜" — killing everyone gives win. With 13 tanks it's likely a bloodbath; staying alive with HP is good.

Let me think about the aggression balance more concretely. 13 tanks, 75s, each shot 14 dmg, 8 shots to kill, cooldown 0.82s → minimum ~6.6s to kill one target if all hit. Total kills possible per tank in 75s ≈ 11 theoretically but realistically 2-4. Points: first 13, second 11, third 10, fourth 9, 5th 8... plus kills. So placing 1st with 0 kills = 13; placing 5th with 4 kills = 8+4=12. Survival is king but kills close the gap. Strategy: survive, opportunistically finish low-HP enemies. Good.

Key risk: getting focused by multiple tanks. Mitigate: keep to edges/cover, avoid the center early, avoid being the closest target to many enemies, keep moving unpredictably (jitter/strafe) to dodge.

Add strafing: perpendicular oscillation relative to nearest threat while maintaining standoff — makes us harder to hit. Implement as a sinusoidal lateral offset in goal or as an added steering component with period ~1.2s and randomized phase. Also randomize direction flips when a bullet is incoming.

Now, firing decisions:
- Compute best target with LOS and predicted intercept.
- Fire if cooldown <= 0 (self.cooldown presumably counts down seconds; also spawnCooldownSec 0.35 initial).
- Require turret alignment error < threshold.
- Avoid firing if the shot path passes very close to another enemy? No — hitting anyone is fine (FFA), actually good.
- Avoid firing at shielded targets unless nothing better (shield absorbs). Prefer unshielded.
- Prefer targets with hp <= 14 (kill shot) strongly.
- Don't fire if predicted point is inside a wall or LOS blocked.
- Don't fire at targets that are about to be blocked (moving behind wall) — check LOS at predicted time too (ray from muzzle to predicted point).

Also: leading a dodging target — use velocity estimate from history (average over last ~6 frames) rather than instantaneous vx,vy which may be noisy. And add "erraticism" penalty: if target's velocity direction changed a lot recently, prefer closer range or skip.

Aim error compensation: none needed.

Let me also handle recoil: after firing, recoil 0.14s — maybe affects movement? Probably visual. Ignore.

Now let's think about implementing `self.cooldown`: it's the remaining cooldown. Fire when <= 0.001. Also we should fire only when aligned; if we wait for alignment we lose time; turret rate 6.5 rad/s is fast (full turn 0.97s). Fine.

Aim strategy when not firing: keep turret pointed at the most likely target (pre-aim) so alignment is quick. If no target, point toward zone center or movement direction.

Now the say: max 24 chars. Use on kill: e.g. `say = "收割 +1"`. Keep rare (speechTime gating). Let's do: on kill event (enemy count decreased and we shot recently) say short taunt; at most once per ~8s. Also a start-of-match greeting? Round 0 maybe "开局先抢盾，别送血" (10 chars). Eh, keep minimal: one at match start tick<30 maybe. I'll include a kill taunt and a low-hp retreat line rarely. Keep it simple to avoid noise.

Now let me write the code.

```js
// ===== Qwen 4 Max controller =====
const TAU = Math.PI * 2;

function norm(a){ while(a > Math.PI) a -= TAU; while(a < -Math.PI) a += TAU; return a; }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function dist(ax,ay,bx,by){ return Math.hypot(ax-bx, ay-by); }
```

Grid helpers with arena cached in a module-level `G` object rebuilt when mapIndex/rulesVersion changes. Since memory resets per match and module state may persist across matches, safer to store derived cache in memory and rebuild when `memory.mapKey !== state.scenario.mapIndex + ':' + matchIndex`. Use memory for everything persistent; module-level only pure functions. But building cost arrays each match is fine.

Let me write:

```js
function think(state, memory){
  const t0 = Date.now(); // budget guard? Date.now available? Probably. Use performance? Use Date.now guarded.
```
Time budget guard: use `Date.now()` if available to bail out of expensive loops. I'll include a soft deadline check in heavy loops (candidate evaluation) using a helper `now()`. Keep it simple: compute `const deadline = (typeof performance!=='undefined'?performance.now():Date.now()) + 10;` and check in loops. Good safety.

Init:
```js
  const rules = state.rules, C = state.constants, arena = state.arena;
  const key = state.rulesVersion + '|' + state.scenario.mapIndex + '|' + state.scenario.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.goal = null;
    memory.hist = {}; memory.shots = []; memory.stats = {fired:0, hits:0, zoneDmg:0, kills:0, pickups:0};
    memory.phase = Math.random()*TAU;
    memory.dodgeSign = 1; memory.lastSay = -999;
    memory.prevHp = state.self.hp; memory.prevEnemyHp = {};
    // static tile cost array
    ...
  }
```

Static per-map arrays: `blocked` (Uint8-ish plain array), `cost`.

Also recompute derived: `bulletSpeed = rules.bulletSpeed`, `range = bulletSpeed * constants.bulletLifeSec` (1800px, whole map), effective engagement range limited by prediction accuracy: max 520.

Now main flow:

1. Update stats: zone damage accumulation, enemy hp tracking → hits/kills attribution.
2. Update enemy history.
3. Threat assessment (bullets).
4. Goal selection.
5. Path field + waypoint.
6. Steering → move/turn.
7. Aim + fire.
8. say.

Let me write the code in detail.

```js
function tileIdx(arena, x, y){
  const c = Math.floor(x / arena.tileSize), r = Math.floor(y / arena.tileSize);
  if (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) return -1;
  return r*arena.cols + c;
}
function tileVal(arena, x, y){
  const c = Math.floor(x/arena.tileSize), r = Math.floor(y/arena.tileSize);
  if (c<0||r<0||c>=arena.cols||r>=arena.rows) return 1; // out of bounds = steel
  return arena.grid[r][c];
}
function solidAt(arena,x,y){ const v = tileVal(arena,x,y); return v===1||v===2; }
```

Ray clear:
```js
function rayClear(arena, x0,y0,x1,y1, margin){
  const dx=x1-x0, dy=y1-y0, d=Math.hypot(dx,dy);
  if (d < 1) return true;
  const steps = Math.ceil(d/8);
  const ux=dx/d, uy=dy/d;
  const px=-uy, py=ux;
  const m = margin||0;
  for(let i=1;i<=steps;i++){
    const t=i*8 > d ? d : i*8;
    const x=x0+ux*t, y=y0+uy*t;
    if (solidAt(arena,x,y)) return false;
    if (m>0){
      if (solidAt(arena,x+px*m,y+py*m)) return false;
      if (solidAt(arena,x-px*m,y-py*m)) return false;
    }
  }
  return true;
}
```
For LOS to target we should stop before the target's own tile (target isn't a wall, fine). But the endpoint near target may be inside a brick if target overlaps? Tanks can't be in walls. Fine.

For shooting, margin ~ 4 (bullet radius 3). For tank movement clearance, margin ~ 15 (radius 18 minus a bit to allow squeezing).

Note: with margin 15 and tile 40, a 1-tile corridor (40 wide) center leaves 20 each side → margin 15 passes only if centered within 5px. Good, that means paths through 1-tile gaps are considered "not straight-clear" unless aligned, which is fine since waypoint steering will align.

Dijkstra field:
```js
function buildField(arena, goal, cache){
  const cols=arena.cols, rows=arena.rows, n=cols*rows;
  const dist=new Array(n).fill(Infinity);
  const gi = ...goal tile; if blocked, find nearest open tile.
  // cost of entering tile i
  const cost = cache.cost; // per tile, Infinity if blocked
  // heap
}
```
Implement binary heap with arrays.

Cost per tile:
- steel/brick: Infinity (impassable). Brick could be shot through but treat impassable for movement.
- empty: 1
- mud: 1/0.55 ≈ 1.82
- boost: 1/1.45 ≈ 0.69
- plus adjacency penalty: for each of 4 neighbors solid → +0.35 (keeps center-ish). Actually penalty makes hugging walls costly, good for avoiding scraping. But cover-seeking wants wall adjacency... The goal selection handles cover; path cost keeps us from scraping corners. Use +0.25 per solid orthogonal neighbor, and mark diagonal-only blocked corners.

Also add danger cost: tiles near enemies? Dynamic; skip (recomputed rarely). Maybe add zone cost: tiles outside current zone radius get big penalty (so paths stay inside). Since zone shrinks, recompute field periodically anyway (every 15 frames). Add: if tile center distance from zone center > radius - 25 → cost += 6 (strongly avoid). If outside radius → +20. This makes paths route inside the zone. 

Diagonal moves: allow only if both orthogonal neighbors passable.

Field distance in "cost units" ~ tiles. Then descent.

String pulling:
```js
function pickWaypoint(arena, field, self, cache){
  let ci = tile index of self;
  // descend up to 14 steps collecting path tiles
  const path=[];
  let cur=ci;
  for(let k=0;k<16;k++){
    best = neighbor with min field (with diagonal rule);
    if (field[best] >= field[cur]) break;
    path.push(best); cur=best;
    if (field[cur] === 0) break;
  }
  // farthest reachable
  let wp = center of goal or self;
  for(let k=path.length-1;k>=0;k--){
    const p = tileCenter(path[k]);
    if (rayClear(arena, self.x,self.y,p.x,p.y, 14)) { wp = p; break; }
  }
  if none clear → use first path tile center (adjacent) or direct gradient.
}
```
Hmm, if none of the path tiles is straight-clear (e.g., we're in a corner), fall back to the immediate next tile center. Also if self tile field is 0 (at goal) → wp = goal point exactly.

Also final approach: if goal is within the same tile or direct ray clear to goal with margin 14 → wp = goal.

Edge case: self inside a blocked tile (shouldn't happen) or field[selfTile] === Infinity (e.g., we're in mud? mud passable; or we're standing on a tile that became... ). If self tile is blocked/Infinity, escape: pick nearest open tile center and steer directly.

Unstick logic: track position history; if movement intent high but displacement < 6px over 30 frames → set memory.stuck timer, choose reverse direction for ~25 frames with a turn. Implement: `if (memory.stuckUntil > tick) { move = -0.9; turn = memory.stuckTurn; }`.

Now goal selection details. Let me write `chooseGoal`:

```js
function chooseGoal(state, memory, ctx){
  const me=state.self, z=state.zone, enemies=ctx.enemies;
  const zd = dist(me.x,me.y,z.x,z.y);
  const safeR = Math.max(30, z.radius - 55);
  // 1. zone emergency
  if (z.active && zd > z.radius - 40) {
     const k = Math.max(0, safeR*0.75)/Math.max(1,zd);
     return {x: z.x + (me.x-z.x)*k, y: z.y + (me.y-z.y)*k, kind:'zone'};
  }
  // 2. pickups
  ...
  // 3. combat stance
}
```

Pickup evaluation: for each pickup compute path-ish distance (use field? we don't have field to pickup). Use Euclidean * detour estimate via rayClear (if clear → euclid, else euclid*1.5). Value:
- heal: value = (maxHp - hp) capped, urgency high if hp < 60. score = healAmount / (travelTime + 0.5) minus danger (enemies near pickup, exposure).
- shield: value ~ 14 (blocks one shot) + utility; if already shielded, value 0.
- rapid: value ~ extra DPS for 8s: cooldown halves → ~9 extra shots... value high if enemies near.

Contest check: if an enemy is much closer to the pickup than us and healthy, skip (they'll get it / it's a trap).

Compute pickup score = value / (1 + travelDist/200) - riskPenalty; compare with combat goal score baseline. Simpler: use explicit rules:
- heal if hp <= 62 and travelDist < 420 and (no enemy within 90px of pickup closer than us by 100px... ) → go.
- shield if !shield and travelDist < 330 and inside zone.
- rapid if travelDist < 260 and enemies exist and hp > 45.
Also always: if a pickup is within 60px, grab it (detour small).

Then combat stance.

Combat target selection (for both aiming and positioning):
```js
score(enemy):
  d = dist
  if d > 620 → skip (too far to predict)
  los = rayClear(muzzle→enemy, margin 3)
  base = 100 - d*0.12
  + (enemy.hp <= damage ? 60 : 0)  // kill shot
  + (100 - enemy.hp)*0.35          // finish wounded
  + (los ? 45 : 0)
  - (enemy.shield>0 ? 25 : 0)
  + (enemy aimed at us ? 12 : 0)   // they're a threat, trade? Actually prefer to shoot those shooting us
  - erratic*15
  + (enemy near zone edge / outside ? 10 : 0) // they're taking zone damage, finish them
```
Pick max as `primary`. For positioning use primary.

Positioning candidates: around primary at standoff R:
```
R = clamp(230 + (myHp - enemyHp)*0.6, 150, 380)
```
If enemy hp <= 28 → R = 170 (press for kill). If my hp < 35 → R = 330 (kite).

Candidates: 12 angles around enemy at R, plus 6 around me at 90px, plus current goal (hysteresis). Filter: inside safe zone (dist to zone center < radius - 45), tile passable, not mud (penalty), reachable-ish.

Score candidate:
```
+ losToPrimary ? 40 : 0  (want to shoot)
- exposure: sum over other enemies of (los && dist<420 ? (420-d)/420 * 12 : 0)
- travel: dist(me,cand)*0.06
- mud: 25 if mud tile
+ cover: adjacency to solid tiles count * 4 (max ~8)  // near walls for cover
- enemyProximity: if dist(cand, any enemy) < 110 → -30
+ zone margin: (safeR - distToCenter) small bonus, prefer not dead center early
+ hysteresis: if cand ≈ current goal → +8
```
Also prefer candidates that keep distance from the *center* early game (avoid the cross-fortress middle where everyone converges) — the exposure term handles that.

Then goal = best candidate.

Recompute goal every 8 frames or when primary changes / zone emergency. Keep memory.goal.

Wait: recomputing goal every 8 frames with hysteresis +8 may cause dithering; fine.

Also add strafing: instead of changing goal, add lateral steering component when in combat and no immediate bullet threat: 
```
const strafe = Math.sin(tick*0.045 + memory.phase); // period ~2.3s
desired += perpendicular(toPrimary) * strafe * 0.55
```
This makes us weave. Good for dodging.

Bullet dodge detail: also dodge bullets that will bounce? Simulate reflection for threats: cheap approach — for each bullet, if straight-line closest approach is blocked by a wall, simulate with reflection up to 1 bounce. Let's implement a small simulator:

```js
function bulletThreat(arena, b, me, horizon){
  let x=b.x,y=b.y,vx=b.vx,vy=b.vy,bounces=b.bounces;
  const maxB = b.maxBounces;
  let t=0; const step=1/60; // 6px
  let best={t:Infinity,d:Infinity};
  for(let i=0;i<70 && t<horizon;i++){
    // closest approach within this segment relative to me (assume me static-ish; use me + vel*t?)
    ...
  }
}
```
Simulating with reflection off grid walls requires detecting axis of collision. Doable: move in 6px steps; if next tile solid, determine whether horizontal or vertical by testing (x+dx, y) and (x, y+dy) separately; reflect accordingly; if both, reflect both. Boundary reflection similarly.

Cost: 70 steps * up to ~25 bullets = 1750 iterations with a few tile lookups each → ~5000 lookups/frame. That's OK (<1ms). But we also need closest-approach math per step. Let's do analytic per-segment: within each straight segment (until bounce), compute closest approach to predicted me position. Simpler: per step, compute distance from bullet to me's predicted position at time t (me.x + me.vx*t*0.6...). If distance < threatRadius and t < horizon → record min. Step 6px granularity gives distance error ≤3px, acceptable with margin.

Actually simpler & cheaper: analytic straight-line closest approach first (no walls). If threat found and path clear → dodge. If path blocked → simulate with bounces only for bullets whose straight path is blocked and which are within 350px. That limits simulation count. Hmm, but a bullet heading toward a wall near us could bounce into us — worth simulating for nearby bullets (< 300px). Let's just simulate all hostile bullets within 420px with the step loop (max 60 steps = 0.6s horizon... bullet travels 216px in 0.6s; a bullet 420px away won't reach us in 0.6s unless we move toward it). Use horizon 0.9s (54 steps) and only bullets within 400px. Typically < 10 bullets nearby. Fine.

Let me write the simulation to also produce the dodge direction: at the time of closest approach, we know bullet velocity direction; dodge perpendicular to it, on the side away from the bullet's line (i.e., increase perpendicular offset). Compute rel = me - bulletPosAtThreat... Actually use the vector from bullet's closest-approach point to me: that's the perpendicular offset direction; if it's near zero (direct hit), pick the side with more open space / toward zone center.

Implementation:
```
threat = {t, d, px, py, vx, vy} // bullet pos at closest approach
offset = me_at_t - bulletPos_at_t
if |offset| > 1 → dodgeDir = normalize(offset)
else → perpendicular of velocity, sign chosen by open space & zone
weight = clamp((threatR - d)/threatR,0,1) * clamp(1 - t/0.9,0,1) * 3.0
```
Also add "don't dodge into walls": if dodgeDir leads into a solid tile within 40px, flip or reduce. Check `solidAt(me + dodgeDir*35)` → if solid, try the opposite side; if both blocked, reduce weight and rely on path.

Also we should predict me position with current velocity for threat: me moves at up to 105px/s; over 0.5s that's 52px — significant. Use me.x + me.vx*t*0.7 (damped, since we'll change velocity). Use factor 0.6.

OK. Also we must not dodge ourselves out of the zone: after combining, if the resulting desired direction points outside zone strongly, the zone force counteracts.

Fire decision & aim:

```js
function computeShot(state, memory, target){
  const me=state.self;
  const bs = state.rules.bulletSpeed;
  // velocity estimate
  const v = estimateVel(memory, target);
  let delay = 0;
  let aim=null;
  for (let iter=0; iter<3; iter++){
    const t = delay;
    let px = target.x + v.x*t, py = target.y + v.y*t;
    // intercept solve
    let tt = dist(me.x,me.y,px,py)/bs;
    for(let k=0;k<3;k++){
      px = target.x + v.x*(tt+delay); py = target.y + v.y*(tt+delay);
      tt = dist(me.x,me.y,px,py)/bs;
    }
    const ang = Math.atan2(py-me.y, px-me.x);
    const turnTime = Math.abs(norm(ang - me.turretAngle))/state.constants.turretTurnRate;
    if (Math.abs(turnTime - delay) < 0.02) { delay = turnTime; aim={ang,px,py,t:tt+delay}; break; }
    delay = turnTime;
    aim = {ang, px, py, t: tt+delay};
  }
  return aim;
}
```
Clamp predicted point to arena bounds and reject if solidAt(px,py) (target moving into wall — actually they can't, but prediction may overshoot; clamp to last valid position along the ray). Better: march the prediction from target position along v until hitting a wall, cap t there.

Then check rayClear from muzzle to (px,py) with margin 3. If clear → direct shot candidate with confidence based on distance & target erraticism.

If not clear → try bounce (boundary) shots. Also consider shooting the brick if it's the only blocker and enemy is close and brick durability 1 (one shot breaks it, next shot goes through) — that's actually valuable: if durability === 1, shooting it opens the lane. Let's allow firing at brick with durability 1 when it blocks LOS to a good target within 400px. Also if durability >= 2, don't waste.

Hmm, but breaking bricks also removes our cover. Situational; allow only when target hp <= 28 (pressing for kill).

Bounce implementation:
```js
function bounceShot(arena, me, px, py, bs){
  const W=arena.width,H=arena.height;
  const walls=[{axis:'x',v:0},{axis:'x',v:W},{axis:'y',v:0},{axis:'y',v:H}];
  let best=null;
  for(const w of walls){
    let mx=px,my=py;
    if(w.axis==='x') mx = 2*w.v - px; else my = 2*w.v - py;
    const dx=mx-me.x, dy=my-me.y;
    let t;
    if(w.axis==='x'){ if(Math.abs(dx)<1e-6) continue; t=(w.v-me.x)/dx; }
    else { if(Math.abs(dy)<1e-6) continue; t=(w.v-me.y)/dy; }
    if(t<=0.02||t>=0.98) continue;
    const ix=me.x+dx*t, iy=me.y+dy*t;
    if(w.axis==='x'){ if(iy<8||iy>H-8) continue; } else { if(ix<8||ix>W-8) continue; }
    // path checks
    if(!rayClear(arena, me.x,me.y, ix,iy, 3)) continue;
    if(!rayClear(arena, ix,iy, px,py, 3)) continue;
    const total = dist(me.x,me.y,ix,iy)+dist(ix,iy,px,py);
    if(!best || total<best.total) best={ang:Math.atan2(iy-me.y,ix-me.x), total, px, py};
  }
  return best;
}
```
Note: the bullet reflects at the boundary — but does the arena boundary reflect at x=0 exactly, or at bulletRadius? Minor. Also the mirrored-target method assumes the target is stationary at (px,py) which is the predicted point; the flight time is total/bs, so prediction time should use total/bs. Iterate once: recompute predicted point with t = total/bs. Keep it approximate; bounce shots are opportunistic. Also require total < 700 and the angle incidence not too grazing.

Also important: after bounce, does damage stay same? ricochetDamageBonus 0 → same. Fine.

Priority: direct shot if available; else bounce shot if target within 420 and bounce total < 650; else brick-break; else no fire.

Fire gate:
```
canFire = me.cooldown <= 0.02 && aligned && shotFound && !tooRisky
```
"tooRisky": firing reveals position? No stealth mechanic. Recoil 0.14s might slow us? Unknown. Just fire.

Alignment: err = |norm(aimAng - me.turretAngle)|; allowed = atan2(target.radius*0.85, d) but at least 0.035 rad. Also if we plan to fire this frame but turret not aligned, we still set aimAngle so it rotates.

Important subtlety: `aimAngle` sets desired turret world angle; engine rotates at 6.5 rad/s. Since we recompute each frame with lead including turn delay, it converges.

Also: don't fire at a target if a friendly... no allies in FFA. But `friendlyFire:false` and same model bots — wait, "同模型友伤" means friendly fire between same-model bots is false. In FFA, are other qwen-4-max bots allies? There are 12 other drivers, presumably different models. team field exists. We should skip targets with same team as us (allies) — check `e.team === me.team` → skip (they're allies, and friendlyFire false means we can't hurt them). Actually in FFA each is own team. Use: skip if `e.team != null && e.team === me.team`. Safe.

Also bullets from same team → ignore for dodging (they can't hurt us if friendlyFire false). Use that.

Now stats tracking for review:
- memory.stats.fired++ when we return fire true.
- Track pending shots: {tick, targetId, eta}. Each frame, for each enemy, if hp decreased vs last frame and there's a pending shot at that enemy within eta window ±0.35s → count hit, remove pending. Also attribute kill if hp goes to 0 / enemy disappears after our shot.
- zoneDmg: if outside zone, add rules... zoneDamagePerSec * dt when outside (approx).
- pickups: count when hp jumps up or shield appears or rapid appears.

These stats aren't visible to me post-match unless the 战报 includes them, but harmless. Actually — could I output stats via `say` at the end of match? Say max 24 chars, e.g. `命中 5/12 圈外0`. That could show in the 战报 and give me real numbers for the review! Clever: at the last ~30 frames of the match (or when we die... we can't act when dead), broadcast a compact stat line. Let's do: when `state.scenario.timeLeftSec` < 0.6 and alive, say `打${fired}中${hits} 圈${zoneDmg|0}` (≤24 chars). That gives me real data next round. Nice touch. Also on death we can't speak, so also emit periodically? Emitting stats every ~15s might clutter but gives data if we die. Let's emit a compact stat line every ~20s (tick % 1200 === 0) — that's 3-4 per match, plus final. Hmm, radio spam might be penalized socially but it's fine and useful. Let's do every 25s (1500 frames) and at end. Keep ≤24 chars.

Actually careful: say strings float above turret; other drivers see them. Sharing our hit rate is minor intel. It's fine and it gives me telemetry. I'll do it at ~t=25s, 50s, and final 1s. Format: `弹${fired} 中${hits} 圈伤${z}` — count chars: e.g. "弹12 中5 圈伤0" = 11 chars. Good.

Let me now also handle `state.self` possibly null when dead? The engine probably stops calling think when dead. Guard: if (!state.self) return {move:0,turn:0,fire:false}.

Also handle `memory` being undefined? Signature guarantees it. Guard anyway with `memory = memory || {}`—can't reassign param usefully if not persisted; skip.

Now let me think about the field rebuild frequency and cost. Dijkstra over 504 nodes with 8 neighbors, every 12 frames → 5 times/sec. Cheap.

But zone cost changes continuously; rebuilding every 12 frames (0.2s) is fine.

Let me write the heap:

```js
function dijkstra(cost, cols, rows, startIdx){
  const n=cols*rows;
  const dist=new Array(n).fill(Infinity);
  const heapI=[], heapD=[];
  function push(i,d){ heapI.push(i); heapD.push(d); let c=heapI.length-1; while(c>0){ const p=(c-1)>>1; if(heapD[p]<=heapD[c])break; swap... } }
  function pop(){ ... }
```
Write inline with arrays and sift operations. Let me write it cleanly.

Alternatively use a simple bucket queue since costs are small floats — heap is fine.

I'll write a compact binary heap implementation.

Now, one more consideration: the goal tile may be blocked (e.g., candidate inside a wall). Ensure candidates are filtered to passable tiles; and zone fallback point may land in a wall (cross fortress center is likely steel/brick!). Map 0 "十字要塞" center probably has a cross-shaped steel structure. The heal pickup at (560,360) is at center — if center is a wall, the pickup would be inaccessible... The engine presumably places pickups on open tiles. Center (560,360) is tile col 14, row 9 — likely open. OK.

For goal fallback, snap to nearest passable tile center (search radius up to 3 tiles).

Let me write `nearestOpen(arena, x, y)` scanning spiral.

Now write the steering conversion:

```js
let dx = desired.x, dy = desired.y; normalize
const want = Math.atan2(dy,dx);
let diff = norm(want - me.angle);
let move, turn;
if (Math.abs(diff) > 2.0){
  const back = norm(diff + Math.PI); // heading of rear relative
  move = -1; turn = clamp(back*2.2, -1, 1);
} else {
  move = clamp(Math.cos(diff)*1.2, 0.25, 1);
  turn = clamp(diff*2.4, -1, 1);
}
```
Hmm when |diff| ~ 1.5 (86°), cos ~0.07 → move 0.25, turning in place mostly. chassisTurnRate 3.8 → 0.063 rad/frame; to turn 1.5 rad takes 24 frames (0.4s). During that we crawl at 26px/s. Acceptable. But when dodging we want speed; if diff large and dodge urgent, reversing is faster: use reverse when |diff| > 1.9. Let's set threshold 1.75 and when reversing move=-1 (full speed backward) — is backward speed same? Probably yes.

Also, to avoid oscillation between forward/reverse near threshold, add hysteresis using memory.lastMoveSign.

Turret while moving: independent.

Stuck detection: compare position every 20 frames; if intended |move|>0.5 and moved < 8px → stuck for 30 frames: move = -1, turn = ±1 (random sign), and clear field/goal to reselect. Also during stuck, keep firing.

Let me now consider the "separation" constant 0.56 — engine pushes overlapping tanks. Ramming isn't damaging. Fine.

Another consideration: boost tiles (speed 1.45) — path cost favors them. Good.

Mud: avoid.

Now let me think about early-game behavior with 13 tanks: spawns probably spread around edges. Our goal selection picks nearest good target and stands off ~230px. With full vision, we'll shoot from early. That's fine — damage trades. But we want to avoid being focus-fired. The exposure penalty in candidate scoring helps.

Also consider: prefer targets that are already engaged with someone else (their turret pointed elsewhere) → we can shoot them freely. Add to target score: if enemy's turretAngle points away from us (> 1.2 rad) → +12 ("they're distracted"). And prefer targets whose nearest enemy isn't us. Let's add: `enemyBusy` if another enemy within 300px of them and their turret points at that other → +15.

Let's finalize target scoring:
```
d = dist(me, e)
if (d > 640) skip
los = rayClear(muzzle-ish, e, 3)
s = 0
s += 70 - d*0.09            // closer better (at 200 → 52, at 600 → 16)
s += (100 - e.hp) * 0.45    // wounded
if (e.hp <= dmg) s += 70    // killable now
if (e.hp <= dmg*2) s += 20
s += los ? 40 : -20
s -= e.shield > 0 ? 30 : 0
s += distracted ? 14 : 0
s += aimingAtUs ? 8 : 0
s -= erratic * 18
s += outsideZone(e) ? 15 : 0
```
Then primary = argmax. For positioning we use primary even if no LOS (we move to get LOS).

Now `erratic`: from history, compute average absolute change in velocity direction over last ~20 frames, normalized. Store per-enemy last positions (ring of 6 samples at 5-frame intervals). Compute v1 from samples, compare directions. Let's store `hist[e.id] = {x,y,t, vx,vy, dirChanges, samples}`. Simplify: keep last 8 records of {x,y,tick}; velocity = (p_now - p_5framesAgo)/(dt*5). erratic = angle between recent velocity and older velocity / π.

Memory size: 13 enemies * 8 records — fine.

Also handle enemies list containing only alive ones; prune hist for missing ids periodically.

Let me write estimateVel: use provided vx,vy if available and magnitude > 5; blend with historical estimate. Actually provided vx,vy is instantaneous actual velocity — best for short lead. Historical smoothing helps for oscillating targets. Use blend: v = 0.65*inst + 0.35*hist. For erratic targets, reduce lead (use 0.6 * t) — no, better to just use inst.

Hmm. Dodging enemies strafe; leading with constant velocity over 0.6s flight can miss by 50px. Mitigation: prefer closer targets (score favors close), and use "aim at current position + partial lead" for erratic targets: leadScale = clamp(1 - erratic, 0.35, 1).

Good.

Now let me also add a "don't shoot through our own cover" check — rayClear handles.

One more: bullets in flight toward us from a target we're about to shoot — trading. Fine.

Let me write the final code now. I'll be careful about syntax and completeness.

One more thought on `move` scaling: when the desired direction is nearly aligned but we're at the goal (dist < 25), we should stop or strafe rather than overshoot. Add: if distToGoal < 30 and no dodge → move *= 0.3, and add strafe. Actually arriving at the standoff point and sitting still makes us an easy target; the strafe component keeps us moving. Let's ensure desired always includes strafe when in combat, so we orbit the target. Good: orbiting at standoff distance is ideal kiting.

Actually, better: when within ~40px of goal, set desired direction = tangent to the circle around primary (orbit) blended with radial correction. That's naturally what path+strafe gives. Let me explicitly implement: if dist(me, primary) is within [R-60, R+60] and LOS clear and no urgent dodge → desired = tangential (perp to (primary - me)) * orbitSign + radial correction * 0.35. orbitSign flips every ~2.5s (memory.phase & tick) or when hitting a wall. This produces clean circling. And skip pathfinding in that case (saves time), but check wall ahead: if solidAt(me + desired*45) → flip orbitSign.

That's a nice combat movement mode. Let's implement `combatOrbit` when: primary exists, LOS clear, dist in [140, 420], inside zone with margin > 60, no imminent bullet threat (handled by dodge override), and no pickup goal.

Then desired = normalize(tangent*orbitSign + radial*( (d - R)/120 ) + zonepull + dodge*...).

Where radial direction points from primary to me (outward). If d > R → move inward (negative radial), if d < R → outward.

Let me define:
```
const rx = (me.x - p.x)/d, ry = (me.y - p.y)/d; // outward
const tx = -ry, ty = rx; // tangent
const radialErr = clamp((d - R)/100, -1, 1);
desired.x = tx*orbit - rx*radialErr;
desired.y = ty*orbit - ry*radialErr;
```
Wait: if d > R we want to move inward → -outward → -rx * positive radialErr. Yes as written.

orbit sign: memory.orbit flips when wall ahead or every ~140 frames with randomization.

Check wall ahead: sample me + desiredDir*40 and *70; if solid → flip orbit and recompute; if still solid → fall back to path mode.

Good. This gives smooth kiting.

Now zone pull is added on top with weight depending on margin.

Let me finalize and write. I'll write the code in one go, carefully.

Also: `say` must be ≤24 chars — ensure strings short.

Let me draft the full code.

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };
  const arena = state.arena, rules = state.rules, C = state.constants;
  const cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const tick = state.tick, dt = state.dt || C.dt;
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const deadline = nowMs() + 11;

  const key = state.rulesVersion + '|' + state.scenario.mapIndex + '|' + state.scenario.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = null;
    memory.goal = null; memory.goalTick = -999;
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, zone: 0, kills: 0, pick: 0 };
    memory.prevHp = me.hp; memory.prevShield = me.shield; memory.prevRapid = me.rapid;
    memory.orbit = Math.random() < 0.5 ? -1 : 1;
    memory.orbitTick = 0;
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.lastPos = { x: me.x, y: me.y, tick: tick };
    memory.lastSay = -999; memory.lastTelemetry = -999;
    memory.moveSign = 1;
    memory.base = null;
  }
  if (rulesDelta...) // key includes rulesVersion so covered
```
Note rulesVersion change mid-match: key changes → resets stats too. Acceptable (spec says recompute & clear paths). Fine.

Build base cost array when memory.base is null:
```js
  if (!memory.base) {
    const base = new Array(N);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r*cols+c, v = arena.grid[r][c];
      let k;
      if (v === 1 || v === 2) k = -1;
      else if (v === 3) k = 1 / (C.mudSpeedScale || arena.tiles.mudSpeedScale || 0.55);
      else if (v === 4) k = 1 / (arena.tiles.boostSpeedScale || 1.45);
      else k = 1;
      if (k > 0) {
        let adj = 0;
        if (c===0||c===cols-1||r===0||r===rows-1) adj++;
        if (c>0 && (arena.grid[r][c-1]===1||arena.grid[r][c-1]===2)) adj++;
        ... etc
        k += adj * 0.22;
      }
      base[i] = k;
    }
    memory.base = base;
  }
```
Brick durability changes could open paths — rebuild base if a brick disappears. Cheap check: track a signature? Just rebuild base every 60 frames (1s) — 504 iterations, trivial. Let's rebuild base whenever we rebuild the field (every 12 frames) — 504*4 lookups = 2000 ops, fine. Simpler: rebuild base each field rebuild. I'll do that: `buildBase()` called in field rebuild.

OK, writing final code now. Let me be thorough and produce it.

Also: pending shot hit detection uses enemy hp deltas; store prevHp per enemy in memory.hist[id].hp.

Kill detection: if enemy disappears from list and we had a pending shot at them within window → kills++. Also state.self.kills is authoritative — use me.kills delta for stats.kills. Simpler: stats.kills = me.kills.

Let me write it.

Final code (long). Let me carefully produce.

For say telemetry: 
```js
let say;
if (tick - memory.lastSay > 240) {
  if (me.kills > (memory.lastKillCount||0)) { say = '收一个，谢了'; memory.lastKillCount = me.kills; memory.lastSay = tick; }
  else if (tick - memory.lastTelemetry > 1500 && tick > 600) { say = `弹${stats.fired}中${stats.hits}圈${Math.round(stats.zone)}`; memory.lastTelemetry = tick; memory.lastSay = tick; }
  else if (timeLeft != null && timeLeft < 0.8 && !memory.finalSaid) { say = ...; memory.finalSaid = true; }
}
```
Ensure lastKillCount initialized.

Char count: "弹12中5圈0" = 8 chars. Good.

Now write everything out.

I also want to double check the `turn` semantics: turn ∈ [-1,1] chassis turning, positive = clockwise (since angles clockwise positive). diff = norm(want - me.angle); positive diff means we need to rotate clockwise → turn positive. Yes.

Reverse: when reversing, to make the tank's rear point toward `want`, we want chassis angle = want + π. diffBack = norm(want + π - me.angle) = norm(diff + π). turn = clamp(diffBack * 2.2). And move = -1. Correct.

Let me write the code.

Also guard: if `state.enemies` undefined → [].

Writing now — final.

Regarding `memory.hist` pruning: every 60 frames delete ids not present.

Let me write out the whole thing.

I'll now compose the answer with the four sections.

For the review section (round 0, no combat yet): state the plan and what to measure. Keep it concise but substantive: the key bet is survival-first scoring (13/11/10 vs +1 per kill), so the controller is built around zone margin, dodge, and finishing wounded enemies; measure hit rate (shots/hits), zone damage, and whether we die to focus fire.

Let me write the notes.md content (战术笔记) — full text, concise, with parameters and open questions.

赛后发言: one or two short lines, ≤24 chars each? The say limit is 24 chars for radio; the 赛后发言 section is a sentence or two. Keep short: "首轮先活着，圈边不送血。谁在中心开局蹲维修包，报个坐标。" Something like that. Fine.

Now write the code fully and double-check syntax mentally.

Let me write it:

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };
  const arena = state.arena, rules = state.rules, C = state.constants, sc = state.scenario;
  const cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const tick = state.tick, dt = state.dt || C.dt || 1 / 60;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;
  const TAU = Math.PI * 2;
  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hyp = Math.hypot;

  const key = state.rulesVersion + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) { ...reset... }

  const solidIdx = i => { const v = ...; };
```
Hmm, I need grid access by index: `grid[(i/cols)|0][i%cols]`. Define `valIdx(i)` returning grid value, and `blockedIdx(i)` = v===1||v===2.

Define:
```js
  const g = arena.grid;
  const valIdx = i => g[(i / cols) | 0][i % cols];
  const openIdx = i => { const v = valIdx(i); return v !== 1 && v !== 2; };
  const cxOf = i => (i % cols) * ts + ts / 2;
  const cyOf = i => ((i / cols) | 0) * ts + ts / 2;
  const idxOf = (x, y) => {
    const c = (x / ts) | 0, r = (y / ts) | 0;
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  };
  const solidXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? true : !openIdx(i); };
```
Note `(x/ts)|0` truncates toward zero; for negative x it gives 0 → wrong, but we check c<0 via x<0 separately. Let me use Math.floor for safety: `const c = Math.floor(x/ts)`. Fine.

rayClear as described.

OK, let me write the final answer now. I'll aim for correctness and completeness.

Let me think about how `memory.field` stored as plain array of numbers — fine.

Writing the code in full:

(I'll compose it now, mentally checking each function.)

Potential issue: `dijkstra` called with cost array containing Infinity for blocked; dist init Infinity; start pushed with 0 even if blocked? We ensure goal tile open.

Also self tile might be blocked (tank overlapping wall corner) → field[myIdx] Infinity → descent fails → fallback: move toward goal directly if rayClear else pick nearest open tile center. Handle.

Let me write `steerTo(tx,ty)` returning desired vector; then mode selection.

Alright, writing.

Also for performance: rayClear called many times in candidate scoring (16 candidates × up to 13 enemies). Add early exit: only check exposure for enemies within 430px of candidate. And break out if deadline passed (use current best).

Let me finalize numbers:
- standoff R base 250.
- max engage range 620.
- dodge horizon 0.85s, threat radius me.radius + 3 + 16 = 37.

Let me write the code.

Final check on fire alignment threshold: `allow = Math.max(0.03, Math.atan2(t.radius * 0.8, d))`. At d=250, atan(14.4/250)=0.0576 rad. Turret moves 0.108 rad/frame, so we might overshoot alignment window; but engine likely clamps rotation to the target angle (won't overshoot). Fine.

Also add: fire only if `me.cooldown <= 0.001` — but if cooldown is exactly 0 when ready. Use <= 0.02 to avoid float issues; engine will reject if not ready anyway (no penalty). Use <= 0.02.

Write it.

One more: when we have no primary (no enemies), aim turret toward zone center or movement direction; move toward zone center / pickups.

Also when timeLeft is null (unlimited) handle gracefully.

Now compose the answer.