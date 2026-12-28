## RAW COT 原始思考链

Let me understand the task. I'm HY 4, a tank battle competitor. I need to write a JavaScript controller for a 2D tank battle game.

Let me analyze the rules carefully:

- Entry point `think(state, memory)`, called 60 times per second (dt ≈ 0.01667)
- Coordinate: top-left origin, x right, y down, angles in radians, 0 = right, clockwise positive
- state.tick from 0, dt per frame
- arena: 1120x720, tileSize 40, cols 28, rows 18, grid, durability, tiles
- grid[row][col] marks terrain; durability same coords gives brick wall remaining HP
- tiles: empty=0, steel=1, brick=2, mud=3, boost=4, brickMaxHp=3, mudSpeedScale default 0.55, boostSpeedScale 1.45
- Steel walls and boundaries reflect bullets; brick walls reduce 1 per hit and absorb bullets; disappear at 0
- Mud and boost apply by tank center

Fields for self, enemies[], allies[]: id, botId, name, color, team, role, radius, x, y, vx, vy, angle (chassis), turretAngle, hp, maxHp, shield, shieldRegen (regen countdown), rapid, cooldown, hillScore, kills, flash, hit, recoil (recoil strength), say, speechTime, trackDistance

bullets[]: x, y, vx, vy, owner (tank id), botId, team, bounces (already bounced), maxBounces, damage (current damage), life. Bullets don't hurt shooter.

pickups[]: x, y, type (heal repairs by max HP, rapid shortens cooldown, shield blocks one shot and doesn't stack). Bullets and pickups visible by vision.

zone{active, x, y, radius}: outside continuously loses HP, ignores shield.

rules: maxHp, tankSpeed, bulletSpeed, cooldown, damage, bounces, shrinking, vision (0 = full map), autoPickups, friendlyFire (same model friendly fire), timeout (per-frame ms).

mode and modeConfig determine special mechanics:
- ffa: free-for-all, shrinking zone and elimination
- boss: one vs many · Titan hunt, Titan team=boss, default HP ×3.2, damage ×1.35, radius 24, starts with shield and replenishes every 14s. Coalition role=hunter, team=hunters, no friendly fire, killing Titan shares victory.
- koth: King of the Hill
- ricochet: ricochet chamber
- mutator: rule mutation

constants: dt, tankRadius, bulletRadius, chassisTurnRate, turretTurnRate, bulletLifeSec, pickupRadius, healRatio, rapidDurationSec, rapidCooldownScale, shieldBlocks, zoneMinRadius, pickupIntervalSec, spawnCooldownSec, muzzleInset, bulletStep, recoilSec, separation, plus modeConfig fields.

Check rulesVersion each frame. rulesDelta is most recent change [{key,from,to}]. First frame and version changes recompute range, lead, avoidance, hill timing based on actual rules, constants, modeConfig, and terrain; clear expired paths. Use current frame values.

Return {move, turn, aimAngle, fire, say}. move forward/negative reverse, turn chassis steering, both [-1,1]. aimAngle is turret world angle, or can omit it and use turretTurn ∈ [-1,1]. fire boolean, say optional limited to 24 chars.

Consider wall avoidance/escape, trajectory prediction, pickups, bullet dodging, safe zone.

This round 2 matches, each max 4500 frames. Maps cycle: 0 cross fortress, 1 brick maze, 2 open sniper field, 3 four-quadrant hill.

Current mode ffa · free-for-all. Each for themselves, watch shrinking, survive to last.

modeConfig given with zoneShrinkRate 6, zoneDamagePerSec 8, zoneMinRadius 55.

rules: maxHp 100, tankSpeed 105, bulletSpeed 360, cooldown 0.82, damage 14, bounces 1, shrinking true, vision 0, autoPickups true, friendlyFire false, timeout 16.

Need to write:
1. `## 复盘与思考` - tactical reasoning, problems, improvement plan. First round list assumptions. No evidence = state unknown, don't hide failures, don't fabricate records, no "as an AI assistant" clichés.
2. `## 战术笔记` - overall update long-term memo (optional, "可写")
3. `## 赛后发言` - 1-2 sentences public speech
4. Complete ```javascript code block with independent controller

Also can include `## 战术笔记` which updates notes.md.

Let me think about the strategy carefully.

First round, no prior data. List assumptions:
- 4 tanks FFA, 2 matches (map 0 cross fortress, map 1 brick maze), 4500 frames = 75 seconds each
- Bullet speed 360, tank speed 105, so bullets are ~3.4x faster than tanks
- Cooldown 0.82s (rapid pickups halve to 0.41)
- Damage 14, HP 100 → ~8 hits to kill (7.14 → 8 hits). Actually 100/14 = 7.14, so 8 hits.
- Bullet life 5s → max range 1800 px (more than arena diagonal ~1330), so bullets effectively live long enough to cross whole map; bounces 1 (steel/boundary reflect once)
- Zone shrinking: zoneShrinkRate 6 (probably radius per second? or per tick?). Let's think: zoneMinRadius 55, zoneDamagePerSec 8. zoneShrinkRate 6 likely radius shrinks 6 px/sec. Start radius maybe ~600 (arena diagonal/2 ≈ 665). If 6 px/s over 75s → 450 px shrink. That's modest. Actually might be 6 px per second... Hmm. Typical implementations: zone radius starts at something like half the diagonal and shrinks at zoneShrinkRate * dt. With 6/s over 75s = 450 shrink, from ~640 → 190. Fine. But unknown — need to handle generically: read zone from state each frame, avoid being outside.
- Vision 0 = full map, so we see all enemies and bullets — no fog of war. Great for prediction.
- autoPickups true — pickups collected automatically on contact.
- friendlyFire false.
- timeout 16 ms per frame — our code must be fast. Avoid heavy simulation (e.g., no giant BFS over 28x18=504 cells every frame with many candidates). Actually BFS over 504 cells is fine, 16ms is plenty for JS with a few thousand operations. But careful: we should keep it bounded, e.g., run pathfinding at low frequency or with limited iterations.

Key tactical choices:
1. Aiming with lead prediction (intercept) — bullets travel at bulletSpeed, target moves with vx,vy. Solve quadratic for intercept time. Account for our own turret turn rate limit (6.5 rad/s), and fire only when aim error small.
2. Bullet dodging — predict bullet paths and avoid. With bullet speed 360 and radius 3 + tank radius 18 = 21 px collision radius, we need lateral dodge. A bullet at distance d arrives in d/360 seconds. Tank speed 105 → can move ~105*(d/360) = 0.29d px. At d=200, 58 px — enough to dodge if we start immediately. So dodge bullets whose predicted closest approach to us is < some threshold.
3. Wall avoidance — avoid steel/brick walls; use grid to check collisions. Tanks are radius 18, tiles 40. Need to keep center at least 18+margin from solid tiles.
4. Zone — stay inside zone; move toward zone center when outside or near edge.
5. Pickups — go for heal/shield/rapid when safe.
6. Combat positioning — prefer targets with low HP, or closest, avoid getting shot from multiple angles, use walls as cover (steel reflects bullets, brick absorbs).
7. Brick walls absorb bullets (destroy after 3 hits) — can shoot through to open paths or to hit enemies behind? Bullets absorbed so no. But can destroy brick to create escape routes/cover removal. Mostly avoid wasting shots on bricks.

Let me design the controller architecture:

```js
function think(state, memory) {
  // init / rules version
  // gather constants from state.rules, state.constants, state.modeConfig
  // ...
}
```

Since memory is per-tank and reset each match, we can store: rulesVersion, cached derived values, path (list of cells), repath timer, target id, stuck detection, etc.

Let me write carefully with defensive coding (state fields might be missing? Assume present but guard key ones).

Detailed components:

**Initialization / rules version:**
```js
const r = state.rules, c = state.constants, mc = state.modeConfig || {};
if (memory.rv !== state.rulesVersion) {
  memory.rv = state.rulesVersion;
  memory.path = null; // clear stale paths
  memory.gridSig = null;
  // recompute derived
  memory.D = {
    tankSpeed: r.tankSpeed,
    bulletSpeed: r.bulletSpeed,
    ...
  };
}
```
Actually simplest: recompute derived each frame from current values (cheap), and clear paths on version change. Requirement: "首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准。" So on first frame & version change, recompute derived constants (range = bulletSpeed*bulletLifeSec, lead = bulletSpeed relative, dodge thresholds = tank radius + bullet radius etc., hill timing), and clear stale path. Use current frame values.

I'll implement `recompute(memory, state)` that sets memory.cfg with derived values and clears memory.path.

Derived:
- `range = bulletSpeed * bulletLifeSec` (1800)
- `bulletStep = c.bulletStep || 4`
- `dodgeR = tankRadius + bulletRadius + margin` (~18+3+8=29)
- `horizon = clamp(range / bulletSpeed, ...)` = bulletLifeSec = 5s (but practical ~1.5-2s for aiming)
- `maxLeadTime = ...`
- `wallPad = tankRadius + 3`
- `zoneMargin`
- `shotInterval = cooldown * (rapid ? rapidCooldownScale : 1)`
- `killHits = ceil(maxHp / damage)` = 8

**Terrain helpers:**
```js
function tileAt(state, x, y) {
  const a = state.arena;
  const col = Math.floor(x / a.tileSize), row = Math.floor(y / a.tileSize);
  if (row < 0 || row >= a.rows || col < 0 || col >= a.cols) return 1; // boundary = steel-like
  return a.grid[row][col];
}
function isSolid(t) { return t === 1 || t === 2; } // steel, brick
```
Note arena.tiles constants might be given (empty0, steel1, brick2, mud3, boost4) — use state.arena.tiles if present with fallback.

Free-space check for tank center: sample around circle (radius pad). Implement `blocked(state, x, y, pad)` checking tile at center and 8 offsets at pad distance. To be efficient, precompute grid occupancy array each frame? Grid changes as bricks break. 504 cells per frame is fine.

```js
function cellFree(state, col, row) { ... }
function posFree(state, x, y, pad) {
  // check tiles overlapping the circle
  const a = state.arena, ts = a.tileSize;
  const c0 = Math.floor((x-pad)/ts), c1 = Math.floor((x+pad)/ts);
  const r0 = Math.floor((y-pad)/ts), r1 = Math.floor((y+pad)/ts);
  for (let rr=r0; rr<=r1; rr++) for (let cc=c0; cc<=c1; cc++) {
    if (rr<0||rr>=a.rows||cc<0||cc>=a.cols) return false;
    const t = a.grid[rr][cc];
    if (t===1||t===2) {
      // AABB vs circle
      const nx = Math.max(cc*ts, Math.min(x, cc*ts+ts));
      const ny = Math.max(rr*ts, Math.min(y, rr*ts+ts));
      if ((x-nx)**2 + (y-ny)**2 < pad*pad) return false;
    }
  }
  return true;
}
```
This is accurate and cheap (at most 4 cells).

**Bullet collision / ray casting for shooting:**
Need to check if shot from muzzle to target is blocked by walls, and whether steel would bounce (bounces=1). With bounces=1, a ricochet shot can be useful, especially in "cross fortress" map. But to keep it simple and robust: simulate bullet path with steps and bounces for aiming evaluation — but this can be heavy if done for each target each frame. Let's estimate: bullet step 4 px, range up to ~1800 → 450 steps per candidate. With up to 3 enemies = 1350 steps per frame. Each step does a tile lookup and wall reflection. ~1350 * simple ops = maybe 0.1-0.3ms. That's fine within 16ms. But we can limit simulation to distance to target + margin (e.g., 1.3 * range to target), which is typically < 1000 px → 250 steps.

Also need "will my shot hit a wall before reaching target" check for fire decision. And "danger from incoming bullets" — simulate each visible enemy bullet forward to see if it threatens us, including bounces. Bullets count maybe up to ~10-20. 20 bullets * 200 steps = 4000 steps — fine.

Actually careful: we should avoid over-engineering but the task explicitly asks for "预判弹道" (trajectory prediction), "躲弹" (bullet dodging), "避墙脱困" (wall avoidance/escape), "拾取道具" (pickups), "安全区" (safe zone). So a reasonably complete controller is expected.

Let me think about what makes a strong FFA bot:
- Since vision=0 (full map) and bullets visible, dodging is very effective. A bot that dodges well and shoots accurately with lead will dominate.
- Aim: solve intercept for target's current velocity (assume constant velocity over flight time). Iterate a couple times for accuracy.
- Fire only when turret angle converged and clear line of fire (no wall between muzzle and target predicted position) and not hitting teammate? friendlyFire false so no worry.
- Movement: kiting — maintain distance from enemies (prefer mid-range ~250-400 px where dodging is easy but our bullets still hit), strafe perpendicular to the line to target to make enemy's aim harder, while dodging bullets and staying in zone and out of walls. Also approach pickups.
- Zone: shrinking forces convergence; use walls for cover; late game with small zone, camping near cover and shooting is good.

Movement decision framework: candidate-direction scoring. Sample ~16 directions (or 24), evaluate a short lookahead position (e.g., move at tankSpeed for 0.3-0.5s), score by:
- bullet threat (simulate bullets, compute min distance to candidate trajectory over next T seconds) — strongly negative if hit
- wall collision (can't go there)
- zone (outside = heavy negative, near edge moderate negative)
- enemy proximity (avoid too close, prefer keeping distance where we can dodge; but also want to be in weapon range)
- pickup attraction
- cover (near steel walls = good? Actually steel reflects bullets which can be dangerous if enemy bounces at us; but steel blocks direct shots)
- target LOS (positions from which we can shoot target without wall blocking)
- smoothness (avoid oscillation): prefer direction close to current heading, penalize reverse unless needed.

This "potential field / candidate scoring" approach is robust and simple to implement. Then convert best direction into move/turn: move is forward/back along chassis angle; turn is chassis steering. Since chassisTurnRate=3.8 rad/s and turretTurnRate=6.5, the turret can turn much faster than chassis, so we can keep turret aimed at target independent of chassis direction. Movement direction should ideally align with chassis angle to avoid slow turning. We can drive toward desired direction by choosing move = ±1 and turn = clamp(angleDiff(desired, chassisAngle)) — if |diff| > ~2 rad, reverse instead of turning around (faster). Actually with turn rate 3.8 rad/s, turning 180° takes 0.83s; reversing lets us move backward at full speed immediately (but chassis still points away; turret can still aim). We can use continuous: `move = cos(diff) > 0 ? 1 : -1` and `turn = clamp(diff / (turnRate*dt) , -1, 1)` (or sign with smoothing). Let me design:

Let `diff = normalizeAngle(desiredAngle - self.angle)`. 
- If |diff| < 0.35: move = 1 (or scaled), turn = clamp(diff*1.5, -1, 1).
- If |diff| > 2.4: move = -1 (reverse), turn = small (turn toward opposite). Actually if reversing, desired heading is desiredAngle + π relative to chassis; turn toward that.
- Else: move = 0.5-1, turn = sign(diff) * min(1, |diff|/(turnRate*dt*something)). Since turn input [-1,1] maps to chassisTurnRate*dt*input per frame (probably angle += turn * chassisTurnRate * dt). So to fully correct we'd set turn = clamp(diff / (chassisTurnRate*dt), -1, 1) = sign basically. Use turn = clamp(diff*2.2, -1,1) for smoothing.

Simpler and effective: choose `turn = clamp(diff / 0.5, -1, 1)` and `move = clamp(Math.cos(diff)*1.2, -1, 1)` maybe with a "go" gate. Actually if |diff| ~ π/2, cos = 0 → move 0 while turning, fine. If diff = π, cos = -1 → reverse. That's a nice continuous mapping: move = cos(diff) scaled, turn = sign toward diff. But careful: moving backward with turret aimed forward is fine.

Threat modeling: For each enemy bullet (or all bullets, including own? own bullets don't hurt us, so skip bullets whose owner===self.id; also team bullets if friendlyFire false can't hurt us — but to be safe skip bullets with team === self.team when friendlyFire false... in FFA each has own team presumably. Actually `botId`/`team`: in ffa each tank is its own team likely. Let's skip bullets where `b.owner === self.id` or (`!r.friendlyFire` && `b.team === self.team`)). Note "炮弹不伤发射者" (bullets don't hurt shooter), so skip own.

For candidate trajectory: we predict our position at time t = k*dtSim along chosen direction (assuming we move at effective speed considering mud/boost at candidate point). For each bullet, compute closest approach over horizon H (say 1.2s) at coarse steps, with bullet bouncing off steel/boundaries. Scoring: if min distance < dodgeR (~26-30), heavy penalty proportional to (1 - minDist/dodgeR) * damage/hp etc.; plus penalty for bullets that will be near us soon.

Instead of simulating our own motion for threat (expensive: 16 dirs × bullets × steps), precompute bullet "danger field": for each bullet, simulate its path over H seconds and record sampled points with time. Then for each candidate direction, check our predicted positions (say 6 samples over 0.6s) against bullet path samples at matching times. That's 16 dirs × 6 samples × (bullets × samples) — could be big. Optimization: for each bullet path sample, store (x,y,t). For each candidate sample (our x,y at t), check distance to bullet samples near t (index by step). Since both simulated with the same dt, we can align by step index! Simulate bullets at dtSim = 1/60 (or dt = state.constants.dt) stepping with bulletStep... hmm, bullet motion in engine likely uses bulletStep=4 sub-steps per frame (bullet moves bulletSpeed*dt per frame, checked in steps of 4 px for collision). Let's simulate bullet with dtSim = dt (0.01667), moving bulletSpeed*dt per step, checking wall collisions along the way. Our tank position at step k = pos + dir * effSpeed * k*dt (approx). Then for each k, compare our position to each bullet's position at step k. That's O(dirs × steps × bullets) = 16 × 40 × 12 ≈ 7680 distance checks per frame — fine (16ms budget, this is nothing).

Wall bounces for bullets: reflection on steel and boundaries; brick absorbs bullet (destroy brick, bullet dies). We can simulate:
```js
function advanceBullet(b, state, cfg, steps, out) {
  let x=b.x, y=b.y, vx=b.vx, vy=b.vy, bounces=b.bounces||0, maxB=b.maxBounces != null ? b.maxBounces : cfg.bounces;
  for (k=0..steps) {
    // substep of bulletStep px
    ...
  }
}
```
Actually to keep it manageable, do per-frame step: `nx = x + vx*dt, ny = y + vy*dt`, then check tile at (nx,ny) with bullet radius; if solid:
- if steel (1) or boundary: reflect. Determine axis of collision by checking which side: try reflecting vx and checking if previous position was free... Standard approach: check tile at (nx, y) vs (x, ny):
  - if tileAt(nx, y) solid → vx = -vx
  - if tileAt(x, ny) solid → vy = -vy
  - if both → both flip
  - increment bounces; if bounces > maxBounces, bullet dies.
- if brick (2): bullet dies (and brick loses durability — we don't need to track for our sim, but note brick may have been destroyed by the time bullet arrives; we use current durability so it's an approximation; acceptable).

Given bounces=1 and bullet life 5s, fine.

Also for our own shooting: check line of fire by simulating a hypothetical bullet from muzzle toward aim angle over the distance to target; if it hits target's predicted position before any wall → clear shot. Plus consider bounce shots: if direct blocked, maybe aim at steel wall for a single bounce to hit target. That's fancy; could add a simple "mirror target across wall" attempt. Might be over-engineering; but "预判弹道" suggests trajectory prediction including bounces. Let's implement a limited bounce-shot search: for nearby steel tiles, compute reflection of target across the wall plane and see if aiming at the mirrored point yields a bounce path that ends near target. Actually simpler: sample a handful of candidate aim angles (e.g., target angle ± small deltas, plus angles toward steel walls that could reflect), simulate bullet path for ~0.8s and see if it passes within hit radius of target's predicted position; pick best. That's expensive but we can do a few candidates (e.g., 7-15 angles) with ~150 steps each = ~2000 steps, fine.

But careful: our shots should not be wasted. With cooldown 0.82s, each shot matters (8 hits to kill). Prefer high-confidence shots. I'll implement:
- Compute intercept solution for each enemy (using their vx, vy, our bullet speed).
- Check direct path clear (simulate bullet until it reaches target distance; if wall first → blocked).
- Choose best target by score: clear shot, low HP, closer, fewer enemies nearby, alignment with turret.
- Set aimAngle to intercept angle; fire when |angleDiff(aimAngle, self.turretAngle)| < ~0.06 rad (turretTurnRate 6.5 rad/s → per frame 0.108 rad, so 0.08 is reachable) and cooldown≈0 and path clear.

Since we can also use `turretTurn` instead of aimAngle, but aimAngle is simpler: engine presumably rotates turret toward aimAngle at turretTurnRate. Let's use aimAngle; fire when converged.

Intercept math:
```
rx = tx - mx, ry = ty - my (muzzle pos)
relative: solve |r + v_t * t| = bulletSpeed * t  (bullet fired from muzzle; target velocity vt)
(a) (vt·vt - bs²) t² + 2 (r·vt) t + r·r = 0
t = smallest positive root
aim point = target pos + vt * t
```
Also account for our own movement? Bullet doesn't inherit tank velocity (probably fired at bulletSpeed from muzzle), so no.

Note muzzle: `muzzleInset=1` — muzzle maybe at turret tip: `mx = self.x + cos(turretAngle)*(radius+muzzleInset?)`. Actually radius + something. Let's approximate muzzle at self.x + cos(aim)*(self.radius+2). Minor.

Target velocity: `vx, vy` given; engine likely uses these directly (px/s). Good.

Iterative refinement: after computing t, recompute aim point with target's velocity, then recompute t from new distance; 2 iterations.

**Pickup logic:**
types: heal (repair 40% maxHp), rapid (halve cooldown for 8s), shield (blocks 1 shot). Score pickups by distance and need:
- heal: value high if hp < 70
- shield: value high always (blocks 14 damage, basically a free hit)
- rapid: high (doubles DPS for 8s)
Penalize if far or in danger or outside zone.
Since autoPickups=true, just touching pickupRadius (12 + tankRadius?) collects it. Move toward best pickup when safe and it's closer than ~250 px, or when safe and no immediate threat.

**Zone logic:**
```
zone = state.zone
if (zone && zone.active) {
  d = dist(self, zone center)
  if (d > zone.radius - margin) → strongly desire moving toward center
}
```
Also prefer being near zone center as it shrinks (but center camping can be dangerous; balance). Use candidate scoring: penalty for d > radius*0.75 growing to huge outside radius. Also if outside, add strong pull toward center.

**Wall escape / stuck detection:**
Track `memory.lastPos`, `memory.stuckTicks`: if moved < ~2 px over 0.5s while wanting to move, set escape mode: pick direction that is free and leads away from walls (candidate scoring handles this anyway), plus random-ish direction bias to break symmetry. Also `trackDistance` given might help but not needed.

Candidate scoring details:

For each of N=16 directions θ_i (evenly spaced, plus maybe include current heading), compute:
- `sp = effSpeed(x,y,θ)` = tankSpeed * terrainScale (mud 0.55, boost 1.45) at candidate point
- sample positions at times t_k = k * 0.1s for k=1..6 (0.6s horizon) assuming straight motion (approximation; we re-decide each frame anyway).
- valid if all samples `posFree(state, x, y, pad)`; if first sample blocked, skip (score -Inf).
- threat: for each k, for each bullet path sample at k, if dist < dodgeR → penalty; also compute "time to impact" weighting (earlier = worse).
- zone penalty: based on final sample position distance to zone center vs radius.
- enemy proximity: prefer distance band [180, 450] from nearest enemy; too close (<120) bad, too far (>600) slight bad (no shots). Also penalize being in crossfire (multiple enemies with LOS to candidate) — approximate by counting enemies within 500 whose line to candidate is unobstructed.
- LOS to chosen target: bonus if candidate has clear shot line to target's predicted position (so we can keep firing while moving).
- pickup attraction: reduce distance to best pickup.
- direction smoothness: bonus for small |diff| from current chassis angle (avoids turn delay and oscillation), penalty for reversal.
- cover: bonus if near steel wall (within ~60 px) — blocks direct enemy fire. But steel also reflects; keep modest.
- momentum: penalize rapid direction changes (|θ_i - memory.lastDir|) small.

Then pick max score → desiredAngle.

Also danger from enemies' turrets: enemies can fire at any time (cooldown tracked in `enemy.cooldown` — likely remaining cooldown; if cooldown<=0 they can shoot). Danger: if an enemy has cooldown ready and has LOS and is aiming roughly at us, we should strafe/dodge preemptively. Add penalty for candidates that stay in enemy's line of fire (aligned with enemy turretAngle) when enemy.cooldown small. This is "预判弹道" partly. Let's include: for each enemy with cooldown < 0.15 and clear LOS to us (or to candidate), compute their likely intercept angle and penalize candidate positions near that firing line. Simpler: treat "potential shot" as a virtual bullet from enemy muzzle along their turretAngle (or their aim-intercept angle toward our predicted pos) with damage; add to threat simulation with a probability weight. Could be good. Let's add virtual bullets for enemies ready to fire, aimed at our current predicted position with lead, with lower weight (0.5) — encourages dodging before shots are fired.

We should be careful about performance: 16 dirs × 6 samples × (bullets~10 + virtual~3) × (enemies~3 LOS checks) ≈ 16*6*13 = 1248 distance checks + LOS checks with tile stepping (each ~30 steps) → 16×3×30=1440 tile lookups. Totally fine.

Implementation of LOS check (segment vs solid tiles) with step ~8-12 px:
```js
function losClear(state, x0,y0,x1,y1, step) {
  const d = Math.hypot(x1-x0,y1-y0), n = Math.ceil(d/step);
  for (let i=1;i<=n;i++){
    const t=i/n, x=x0+(x1-x0)*t, y=y0+(y1-y0)*t;
    const tile = tileAt(state,x,y);
    if (tile===1||tile===2) return false; // brick also blocks (absorbs)
    if (tile===-1) return false; // out of bounds
  }
  return true;
}
```
For our own fire-path check, use bullet-radius-aware stepping (bulletStep=4) and include bounce possibility? For firing decision, require direct clear path; simpler. But`losClear` with step 8 might miss thin wall corners; use step = min(6, ...) for accuracy. With distances up to 900 → 150 steps × few candidates → fine.

Actually let's use precise simulation for our own shot: `traceShot(state, cfg, mx, my, angle, maxDist, hitX, hitY, hitR)`: step bulletStep (4 px), at each step check tile: if brick/steel/out-of-bounds → return {blocked:true, dist}; if within hitR of target predicted point → return {hit:true, dist}. This handles walls accurately.

For bounce shots: simulate with reflections and check near target. Let me include a modest bounce-shot search:
- Generate candidate angles: direct intercept angle, plus ±0.05, ±0.12 (for moving targets / slight turret error), plus angles to hit steel walls for one bounce... Actually a cheaper approach: for each solid steel tile edge near the line between us and target, compute mirror of target across the wall's plane, and aim at mirror point; then trace with bounce to verify. Might be complex. Alternative: sample ~24 angles spanning ±0.6 rad around the direct angle plus full circle coarse (say 24 angles), simulate bounce path up to ~700 px, check if it comes within hitR of any enemy's current/predicted position. Choose the candidate with best score (hit + damage + low risk). This doubles as target selection. 24 angles × 175 steps = 4200 steps/frame — still fine but with tile lookups per step ~ maybe 0.5ms. Acceptable. But is it worth it? In "十字要塞" (cross fortress) with steel walls and bounces=1, ricochet shots could be valuable. But risk: firing at weird angles wastes shots. I'll add bounce candidates only when no direct clear shot is available, and require high confidence (path passes within ~tankRadius+4 of predicted enemy position), with damage check. Let's set maxBounces from rules.

Hmm, complexity is growing. Let me keep the controller organized but not insane. Aim for ~350-450 lines of clean JS. The requirement says "强力、有趣" (strong, interesting) controller. Let's deliver.

Let me define the structure:

```js
function think(state, memory) {
  const self = state.self;
  if (!self) return {move:0,turn:0,aimAngle:0,fire:false};
  const r = state.rules, c = state.constants, a = state.arena;
  const tiles = a.tiles || {empty:0,steel:1,brick:2,mud:3,boost:4};
  const ST = tiles.steel, BR = tiles.brick, MU = tiles.mud, BO = tiles.boost;
  // cfg derived (recomputed on version change / first frame)
  if (memory.rv !== state.rulesVersion || !memory.cfg) {
    memory.rv = state.rulesVersion;
    memory.cfg = derive(state);
    memory.path = null;   // clear expired paths
    memory.bulletCache = null;
  }
  const cfg = memory.cfg;
  const dt = c.dt || 1/60;
  ...
}
```

derive(state):
```js
function derive(state){
  const r=state.rules,c=state.constants,mc=state.modeConfig||{};
  const bs=r.bulletSpeed, bl=c.bulletLifeSec||5;
  return {
    tankSpeed:r.tankSpeed, bulletSpeed:bs, cooldown:r.cooldown,
    damage:r.damage, maxHp:r.maxHp, bounces:r.bounces,
    bulletLife:c.bulletLifeSec, range:bs*bl,
    tankRadius:c.tankRadius||state.self.radius||18,
    bulletRadius:c.bulletRadius||3,
    chassisTurn:c.chassisTurnRate||3.8, turretTurn:c.turretTurnRate||6.5,
    bulletStep:c.bulletStep||4, muzzleInset:c.muzzleInset||1,
    pickupRadius:c.pickupRadius||12,
    rapidScale:c.rapidCooldownScale||0.5,
    mudScale:c.mudSpeedScale||0.55, boostScale:1.45,
    zoneDamage:mc.zoneDamagePerSec??8, zoneShrink:mc.zoneShrinkRate??6,
    zoneMin:mc.zoneMinRadius||c.zoneMinRadius||55,
    dodgeR:(c.tankRadius||18)+(c.bulletRadius||3)+10,
    pad:(c.tankRadius||18)+2,
    killHits: Math.ceil((r.maxHp||100)/(r.damage||14)),
    friendlyFire:!!r.friendlyFire,
    mode:state.mode
  };
}
```
Note modeConfig has zoneShrinkRate 6 etc.; constants also has them. Use modeConfig preferentially since mode-specific. Also `r.shrinking`.

Main steps:
1. `enemies = state.enemies || []`; `bullets = state.bullets || []`; `pickups = state.pickups || []`; zone.
2. Compute effective speed at our position & muzzle pos (using current turretAngle for muzzle; but aimAngle we choose). For shooting, muzzle from self center along aimAngle at radius+2 (ignore tiny inset).
3. For each enemy compute intercept time/aim point (using target velocity, 2 iterations). Also filter enemies that are behind walls (for direct). Choose best "primary target".
4. Determine aimAngle: direct intercept to primary; if blocked, attempt bounce angles (small search). Fire when converged & cooldown<=0 & clear/bounce hit.
5. Simulate existing bullet paths for H = min(1.0, ...) seconds → array of arrays per bullet of {x,y} at step k (k=0..K). Include virtual bullets for ready enemies.
6. Candidate direction scoring → desiredAngle.
7. Convert to move/turn. Also stuck escape.
8. say: optional short radio message (≤24 chars). We can include occasional flavor like "钢墙折射，别贴脸" — Chinese chars count as chars presumably. Keep ≤24 chars. Maybe leave say mostly empty or a short taunt. Requirement says radio/公开 speech free to use or leave blank. I'll add a few contextual short lines (e.g., when low HP: "血量吃紧，先绕后"), but keep it minimal. Actually `say` costs nothing; a small dynamic say can be "有趣". Let's add occasional lines based on state, at most once every few seconds using memory.lastSayTick.

Let me now write the bullet simulation:

```js
function simulateBullets(state, cfg, self, enemies, bullets, K, dt) {
  const paths = [];
  const add = (b, weight) => {
    let x=b.x, y=b.y, vx=b.vx, vy=b.vy;
    let nb = b.bounces||0;
    const maxB = (b.maxBounces!=null?b.maxBounces:cfg.bounces);
    const pts = new Array(K+1);
    let alive = true;
    for (let k=0;k<=K;k++){
      if (!alive) { pts[k]=null; continue; }
      pts[k] = {x,y};
      // advance one frame dt, with substeps of bulletStep
      const dist = Math.hypot(vx,vy)*dt;
      const steps = Math.max(1, Math.ceil(dist/cfg.bulletStep));
      const sx = vx*dt/steps, sy = vy*dt/steps;
      for (let s=0;s<steps;s++){
        const nx = x+sx, ny = y+sy;
        const tX = tileAt(state,nx,y), tY = tileAt(state,x,ny), tN = tileAt(state,nx,ny);
        // brick absorption
        if (tN===BR || (tX===BR && tY===BR)) { alive=false; break; }
        let hitSolid = false;
        if (tN===ST || tN===OOB || ... ) ...
      }
    }
    paths.push({pts,weight,damage:b.damage||cfg.damage});
  };
}
```
Hmm, reflection detection robustly: check if tile at (nx,ny) is solid (steel/steel-like boundary). If brick → bullet dies. If steel/boundary → reflect: determine axis:
```
const solidH = isSolid(tileAt(state, nx, y)); // horizontal movement blocked
const solidV = isSolid(tileAt(state, x, ny));
```
If solidH && !solidV → vx=-vx; elif solidV && !solidH → vy=-vy; else both flip. Then nb++; if nb>maxB → alive=false. Also need to avoid immediate re-collision loops: after reflection, nudge x,y back or forward slightly. Our step is small (4px); after flipping, next steps move away from wall, fine.

Boundary handling: tileAt returns ST for out-of-bounds; reflection via solidH/solidV: if nx<0 or >width, solidH true. Good.

Note the engine's bullet reflection may use maxBounces from rules (=1), meaning one bounce then dies on second wall hit. Our sim should match: if nb > maxB → dead. Let's define nb counts bounces already; on hit: nb++; if (nb > maxB) alive=false. Given bounces=1: after 1 bounce allowed, second wall kills.

Hmm "bounces:1" in rules and bullet has maxBounces. Use b.maxBounces when available.

The step advancement inside bullet sim: I'll simplify — move `vx*dt` per frame with a single collision check (plus intermediate checks at bulletStep increments). Let me write a helper `stepBullet(state, cfg, p, dt)` that advances a bullet object {x,y,vx,vy,nb,alive} by one frame with substeps. Use it both for threat sim and shot tracing. Good reuse.

```js
function stepBullet(state, cfg, p, dt) {
  const v = Math.hypot(p.vx,p.vy);
  const total = v*dt;
  const steps = Math.max(1, Math.ceil(total/Math.max(2,cfg.bulletStep)));
  const sx = p.vx*dt/steps, sy=p.vy*dt/steps;
  for (let s=0;s<steps;s++){
    const nx=p.x+sx, ny=p.y+sy;
    const tn = tileAt(state,nx,ny);
    if (tn===BR){ p.alive=false; return; }
    if (tn===ST || tn===OOB){
      const sh = (tileAt(state,nx,p.y)===ST||tileAt(state,nx,p.y)===OOB);
      const sv = (tileAt(state,p.x,ny)===ST||tileAt(state,p.x,ny)===OOB);
      if (sh && !sv) p.vx=-p.vx;
      else if (sv && !sh) p.vy=-p.vy;
      else { p.vx=-p.vx; p.vy=-p.vy; }
      p.nb++;
      if (p.maxB!=null && p.nb>p.maxB) { p.alive=false; return; }
      // don't move into wall this substep; keep position, advance next substep in new direction
      continue;
    }
    p.x=nx; p.y=ny;
  }
}
```
Careful: `tn===OOB` for boundary — tileAt returns `OOB` (= -1 or ST). Let's make tileAt return ST (1) for out-of-bounds so steel logic covers it, but for brick detection we need to distinguish. Let me define `tileAt` returns -1 for OOB, and `isSolidT(t)= t===ST || t===-1`, `isBrick=t===BR`.

Actually if arena boundary reflects, returning ST for OOB is fine (boundary behaves like steel). But brick check first: `tn===BR` false for OOB. So returning ST for OOB works. Let's do that: OOB → ST. Simpler. And for `posFree`, OOB tiles also solid → tank can't leave arena. Good.

Wait: arena.width=1120=28*40, height=720=18*40, so grid covers exactly. Boundary reflection exists for bullets at edges. If grid edge tiles are steel as well, fine.

Now `stepBullet` with `continue` on reflection keeps position; if the bullet is exactly at wall boundary and repeatedly flips, could stall (vx flips each substep → oscillation). Usually nx,n y will be at wall; after flip, next substep moves away. But since we `continue` without updating position, next substep tries nx again with flipped vx → moves away from wall (since nx = x + sx where sx sign flipped), so ok. However `sh`/`sv` computed with flipped? No, computed before flip using old direction. Fine.

But there's a subtlety: reflection detection based on tile at (nx,y) and (x,ny) — if bullet hits a corner diagonally, both solid → flip both. OK.

Threat sim:
```js
const K = Math.min(60, Math.ceil(0.9/dt)); // ~54 steps for 0.9s
const paths=[];
for (const b of bullets) if (b.owner!==self.id && !(b.team===self.team && !cfg.friendlyFire)) {
  const p={x:b.x,y:b.y,vx:b.vx,vy:b.vy,nb:b.bounces||0,maxB:b.maxBounces!=null?b.maxBounces:cfg.bounces,alive:true};
  const pts=[];
  for(let k=0;k<=K;k++){
    if(!p.alive){pts.push(null);continue;}
    pts.push({x:p.x,y:p.y});
    stepBullet(state,cfg,p,dt);
  }
  paths.push({pts,w:1,dmg:b.damage||cfg.damage});
}
```
At K=54 with ~10 bullets, 540 stepBullet calls, each ~2 substeps (bullet moves 6px/frame, steps=2) → ~1080 tile lookups ×3 = fine.

Virtual bullets for enemies ready to fire: for each enemy with `cooldown <= 0.1` (or unknown) and dist < 700 and LOS clear (approx), create a bullet from enemy muzzle along their intercept angle to our current position (with our velocity lead). Add with w=0.55. But careful: enemy.cooldown might be "remaining cooldown" — yes likely. If undefined, skip. This makes us dodge preemptively — good. Let me add with a modest weight so it doesn't dominate.

Actually enemy turretAngle is given; they may aim anywhere. Using intercept angle toward us is a reasonable prediction of a competent enemy. Weight 0.5.

Candidate scoring:
```js
const dirs = 16 (or 20);
const H2 = 6 samples at 0.1s each (dt*6 each ≈ 0.1s)
```
Align sample times with bullet path indices: sample j corresponds to time (j+1)*0.1s ≈ 6 frames → path index k = (j+1)*6. Let's use `sampleFrames = 6` (dt*6 = 0.1s), samples j=1..6 → k = min(K, j*6).

Our predicted position at k frames: `x + dirx * sp * (k*dt)`, `y + diry * sp * (k*dt)`, where sp = effective speed (from terrain at candidate start; mud/boost along path might vary; use average of start and mid sample terrain — approximate with start). Actually we should compute speed at each sample point for better accuracy. Let's compute `spAt(x,y)` and accumulate distance incrementally: `xk += dirx * spAt(xk,yk) * dt*6`. Since we re-evaluate each frame, small errors fine.

Threat penalty:
```js
for each path:
  const pt = path.pts[k];
  if (!pt) continue;
  const d = dist(xk,yk,pt.x,pt.y);
  const R = cfg.dodgeR; // ~31
  if (d < R) score -= path.w * (1 - d/R) * (nearer in time more weight) * 60 * (dmg/maxHp)... 
```
Let's set base weight: a hit costs 14/100 = 14% HP; a candidate that guarantees a hit should lose a lot (e.g., -40). Score scale: I'll build score in arbitrary units where main terms are ~0-30. Let's define:
- threat: `-w * 45 * (1 - d/R) * timeWeight` where timeWeight = 1.2 - 0.12*j (earlier = slightly more).
- Also small penalty for bullets passing within 2R (near miss) to prefer safer lanes: `-w*6*(1-d/(2R))`.

Other terms (each ~0-20):
- zone: `dzone = dist(pos_final_or_each_sample, zoneCenter)`; if `dzone > zone.radius - 30` → penalty up to -60; mild pull for being far from center relative to radius: `-8 * (dzone/radius)^3`; if outside → -80 additional. Use final sample and also max over samples.
- walls: invalid → skip.
- enemy distance: `dmin` from nearest enemy at final sample. Prefer band: `+6*exp(-((dmin-300)/180)^2)`? Simpler: `+6*clamp(1-|dmin-320|/320,0,1)`; penalty if dmin<110: `-20*(110-dmin)/110`.
- crossfire: count enemies within 600 with `losClear` to candidate final pos: `-3*(count-1)`.
- target LOS: if `losClear(finalPos, targetPredicted)` → +5 else -2 (minor).
- pickup: `+10*(1 - dist(finalPos,pickup)/400)` weighted by need. Use best pickup score.
- smoothness: `+3*cos(θ - self.angle)` (prefer forward), `+2*cos(θ - memory.lastDir)` (avoid oscillation), penalty for reversal `-1.5*|cos(θ-self.angle)|`? no.
- cover: if within 55 px of a steel tile → +2.
- speed: prefer boost tiles & avoid mud: `+2*(sp/cfg.tankSpeed - 1)*...` Actually mud halves speed which hurts dodging; add `+3*(sp/cfg.tankSpeed - 1)` → mud -1.35, boost +1.35. Minor but fine.
- center-ish position late game? zone term handles it.

Then choose best; if best invalid (all blocked) → escape: try directions with posFree at short range and pick max clearance; use random jitter from memory to break out of pockets.

Stuck detection:
```js
if (memory.lastX!=null) {
  const moved = Math.hypot(self.x-memory.lastX, self.y-memory.lastY);
  memory.stuck = moved < 0.5 ? (memory.stuck||0)+1 : 0;
}
memory.lastX=self.x; memory.lastY=self.y;
if (memory.stuck > 30) { // ~0.5s stuck
  // add bias toward direction with most free space
}
```
Candidate scoring already avoids blocked directions; if stuck in a pocket, all directions may be invalid at 0.6s horizon but valid short-term. So use adaptive horizon: if stuck, use shorter samples (0.3s) and add strong bias toward changing direction. Simpler: compute validity with horizon 0.6s; if no valid dir, recompute with horizon 0.25s. And add penalty for direction ≈ current chassis angle when stuck.

Let's also handle "no enemies visible" (all dead or out of vision; vision=0 so none visible means we won or they're gone): then camp near zone center, seek pickups, minimal movement to avoid walls.

Now shooting details:

```js
// build target list with intercept
function intercept(self, e, cfg, aimAngleGuess) {
  const bs = cfg.bulletSpeed;
  const mx = self.x + Math.cos(aimAngleGuess)* (cfg.tankRadius+4);
  const my = self.y + Math.sin(aimAngleGuess)* (cfg.tankRadius+4);
  let t = Math.hypot(e.x-mx,e.y-my)/bs;
  let px=e.x, py=e.y;
  for (let i=0;i<3;i++){
    px = e.x + (e.vx||0)*t;
    py = e.y + (e.vy||0)*t;
    const rx=px-mx, ry=py-my, vx=e.vx||0, vy=e.vy||0;
    const A=vx*vx+vy*vy-bs*bs, B=2*(rx*vx+ry*vy), C=rx*rx+ry*ry;
    let tt=t;
    if (Math.abs(A)>1e-6){ const disc=B*B-4*A*C; if(disc>=0){ const s=Math.sqrt(disc); const t1=(-B-s)/(2*A), t2=(-B+s)/(2*A); const cands=[t1,t2].filter(v=>v>0); if(cands.length) tt=Math.min(...cands); } }
    else if (Math.abs(B)>1e-6) tt = -C/B;
    t = Math.min(tt, cfg.bulletLife);
    if(!isFinite(t)||t<=0) t = Math.hypot(e.x-mx,e.y-my)/bs;
  }
  return {t, px, py, angle: Math.atan2(py-my, px-mx), dist: Math.hypot(px-mx,py-my)};
}
```
Careful with muzzle depending on aimAngleGuess — circular. Use guess = current turretAngle or angle to enemy first, then iterate once more with new aimAngle. Good enough; muzzle offset ~20px introduces small error over 300px (a few degrees) — okay since tank radius 18 gives ~3.4° tolerance at 300px... Actually hit radius = tankRadius + bulletRadius = 21 px, at 300 px angular tolerance ≈ 4°. Muzzle offset error: if muzzle is placed at 20px along a wrong angle by 30°, lateral error ~10px — could cause misses at long range. So iterate: compute intercept with guess, then set guess = returned angle, recompute. Let's do 2 outer iterations.

Trace shot (with bounces) to verify hit:
```js
function traceShot(state,cfg,angle,tx,ty,hitR,maxFrames,dt){
  const p={x:self.x+cos*(R+3), ... vx:cos*bs, vy:sin*bs, nb:0, maxB:cfg.bounces, alive:true};
  for(let k=0;k<maxFrames;k++){
    stepBullet(state,cfg,p,dt); // but need to check hit along the way, not just at frame end
    if(!p.alive) return null;
    if (dist(p.x,p.y,tx,ty) <= hitR) return {k, angle};
  }
}
```
Better: check hit inside stepBullet substeps. I'll write a dedicated `trace` that loops substeps directly:
```js
function trace(state,cfg,mx,my,angle,tx,ty,hitR,maxDist,dt){
  const bs=cfg.bulletSpeed, step=Math.max(2,cfg.bulletStep);
  const p={x:mx,y:my,vx:Math.cos(angle)*bs,vy:Math.sin(angle)*bs,nb:0,maxB:cfg.bounces,alive:true};
  let travelled=0;
  while(p.alive && travelled<maxDist){
    const before={x:p.x,y:p.y};
    // advance one substep
    stepBullet(state,cfg,p,step/bs); // dt such that movement = step px
    if(!p.alive) return null;
    travelled += Math.hypot(p.x-before.x,p.y-before.y) || step; // if reflected, ~0
    if(Math.hypot(p.x-tx,p.y-ty)<=hitR) return {dist:travelled, angle};
    // guard against no-travel loops
  }
  return null;
}
```
Hmm, stepBullet uses dt computed from velocity magnitude: `total = v*dt`, so with dt = step/bs, total = step px. Good. But reflection `continue` causes zero travel, and travelled increases by `||step` fallback — that would count reflection as travel, slightly off but ok. Let me instead count iterations to bound: maxIters = ceil(maxDist/step)*2, decrement; no travel counting needed. Use `for (let i=0;i<maxIters && p.alive;i++)`.

Also check blocked: if bullet dies before reaching target → null (no hit). If it bounces and then hits → valid bounce shot! Great, this handles bounce shots for free when we search angles.

Fire decision:
- cooldown: `self.cooldown` presumably remaining until can fire. Fire when `self.cooldown <= 0.001` (or <= dt). Also `self.rapid` affects cooldown scale: engine handles.
- turret convergence: `|norm(aimAngle - self.turretAngle)| < max(0.05, cfg.turretTurn*dt*1.2)` ≈ 0.13 rad. If turret hasn't converged, we can still set aimAngle and wait. But careful: if we set aimAngle to target each frame and fire when converged, engine rotates turret toward aimAngle at turretTurnRate — so after a few frames we fire. Good.
- Additional: don't fire if our shot would hit a brick wall right in front (wasted) — trace handles (returns null).
- Don't fire if aim path hits an ally? friendlyFire false so no issue; but bullets can be blocked by allies? Tanks probably don't block bullets (only walls); skip.

Target selection:
score each enemy:
- `s = 0`
- if trace hit → +25 (+ bounce bonus small? no, equal)
- `+ (1 - hp/maxHp)*8` (finish low HP)
- `+ 6*(1 - dist/700)` (closer easier)
- `+ 4*|turret aligned|` (less turn time): `+2*(1 - |norm(angle - self.turretAngle)|/π)`
- `- time to hit t/... ` prefer shorter flight: `+3*(1 - t/1.5)`
- `- 3 * (# other enemies within 250 of target)`? Not relevant.
- If target is `role==='boss'` etc. — ffa only, ignore.
Choose max; if best has no traced hit, still aim at it (to reposition turret / prepare) but don't fire, and consider bounce-angle search:

Bounce search: sample angles around the direction to target and toward steel surfaces. Simplest: sample 36 angles over full circle (every 10°) — too many with 400 maxDist/4 = 100 substeps each → 3600 stepBullet calls, each with ~3 tile lookups → ~10k lookups, plus 36 traces. Probably ~1-2ms. Acceptable but we should only do it when no direct shot and cooldown is ready (i.e., we're about to shoot anyway). Actually we can do it every frame when no direct hit and enemies exist; throttle to every 3rd frame using memory (tick%3). Let's implement `findBounceShot` with ~24 angles covering full circle at 15° increments, plus refine by ±5° around best. Check hit against each enemy's predicted position (trace to a point). Return best {angle, enemy, dist}.

That yields ricochet kills in wall maps — "有趣" and strong. With bounces=1, only one reflection allowed.

However there's a risk: bounce shots may hit ourselves? Bullets don't hurt shooter, so no. They may hit brick walls (absorbed → wasted shot) — trace returns null for those, so we only fire when path reaches an enemy. Good.

Let me also add: when we fire a bounce shot, we still want our turret to converge to that angle. Just set aimAngle to bounce angle when it's chosen.

Priority: if direct hit available, use direct (faster, less error). Else if bounce found, use bounce. Else aim at best enemy (no fire).

Additionally: shooting at brick walls to open a path could be useful but wasteful; skip.

Now, let's be careful about the `fire` semantics: fire boolean true triggers a shot if cooldown ready. Some engines accept fire=true every frame and gate by cooldown. To be safe, `fire = (cooldownReady && converged && shotConfirmed)`. If engine auto-gates, no harm.

**say**: 24 char limit. Let's produce short Chinese lines occasionally:
- Tick 0: "首轮立假设：全图视野，优先算提前量" — that's 18 chars? Let me count: 首轮立假设：全图视野，优先算提前量 = 18 chars roughly. Actually count: 首(1)轮2立3假4设5：6全7图8视9野10，11优12先13算14提15前16量17 → 17. OK.
But say on tick 0 also goes to radio; fine.
- low hp: "残血，先拉距离找维修" (11)
- zone outside: "缩圈了，回中心卡钢墙" (11)
- kill: "记一发折射" etc.
Throttle: only when `state.tick - (memory.lastSayTick||-999) > 180` (3s). Keep ≤24 chars.

Let's keep say minimal to avoid clutter; maybe 3-4 contextual lines.

**赛后发言**: 1-2 sentences public. Something like: "全图视野下，我把胜负押在提前量与折射弹道上；钢墙不是掩体，是我的第二炮管。各位总师，圈里见。" That's fine, no political content.

**复盘与思考** (first round, list assumptions):
- No prior data; assumptions: vision=0 full map so all bullets/enemies visible → dodging & lead-aim dominate; 8 hits to kill (100/14); bullet 360 vs tank 105 → 3.4x, dodge window at 200px ≈ 0.56s ≈ 58px lateral, enough; 0.82s cooldown ⇒ shot efficiency is key; bounces=1 + steel walls on map 0 ⇒ ricochet viable; shrinking zone at 6/s with 8 dmg/s ⇒ outside-zone time is costly, so center-ward bias.
- Unknowns: zone initial radius/center (read live), enemy controllers' skill, whether bullet reflection matches our step model, pickup spawn cadence (10s interval given), exact brick durability dynamics, whether chassis input maps linearly. No fabricated records.
- Alternatives abandoned: pure rush/ram (no collision damage mentioned), camping in corner (zone shrink kills), pure BFS pathfinding (16ms timeout; potential-field sampling cheaper and handles dynamic bullets), turretTurn vs aimAngle (aimAngle allows instant convergence target).
- Bet: candidate-direction scoring with bullet-path simulation + intercept aim + bounce search. Validation metrics: hits taken per match, hit rate (damage dealt / shots), survival time & placement, kills, zone damage taken, stuck frames.

**战术笔记**: update long-term memo: assumptions & parameters & things to verify next round: check whether dodging works (bullets-dodged), whether bounce shots land, whether oscillation/stuck occurs, record effective parameters (dodgeR, weights), note next round should compare notes/honors provided by judge. Since notes.md gets updated with this section content, keep it concise and useful for next round. Include concrete numbers so next round can verify.

Now let's write the code. I need to be careful about correctness and completeness, no external dependencies, no tools. Let me draft the full controller.

```javascript
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const r = state.rules || {}, c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel !== undefined ? T.steel : 1;
  const BR = T.brick !== undefined ? T.brick : 2;
  const MU = T.mud !== undefined ? T.mud : 3;
  const BO = T.boost !== undefined ? T.boost : 4;
  const dt = c.dt || 1/60;
  const cfg = ... derived (with version check)
  ...
}
```

I'll compute derived config in a way that satisfies "首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径。以当帧值为准":

```js
if (memory.__rv !== state.rulesVersion || !memory.cfg) {
  memory.__rv = state.rulesVersion;
  const mc = state.modeConfig || {};
  const bs = r.bulletSpeed || 360, bl = c.bulletLifeSec || 5;
  const tr = c.tankRadius || self.radius || 18;
  memory.cfg = {
    bs, bl, range: bs*bl,
    ts: r.tankSpeed||105,
    cd: r.cooldown||0.82,
    dmg: r.damage||14,
    hp: r.maxHp||100,
    maxB: r.bounces!=null?r.bounces:(c.bounces||1),
    br: c.bulletRadius||3,
    tr, step: c.bulletStep||4,
    turnC: c.chassisTurnRate||3.8,
    turnT: c.turretTurnRate||6.5,
    mud: mc.mudSpeedScale!=null?mc.mudSpeedScale:(c.mudSpeedScale||0.55),
    boost: 1.45,
    rapidScale: c.rapidCooldownScale||0.5,
    pickupR: c.pickupRadius||12,
    zoneDmg: mc.zoneDamagePerSec!=null?mc.zoneDamagePerSec:8,
    zoneShrink: mc.zoneShrinkRate!=null?mc.zoneShrinkRate:6,
    zoneMin: c.zoneMinRadius||55,
    hillR: mc.hillRadius||92,
    hillShift: mc.hillShiftSec||18,
    killHits: Math.ceil((r.maxHp||100)/(r.damage||14)),
    dodgeR: tr + (c.bulletRadius||3) + 11,
    pad: tr + 2,
    friendlyFire: !!r.friendlyFire,
    shrinking: !!r.shrinking,
    mode: state.mode || 'ffa'
  };
  memory.path = null;       // 清除过期路径
  memory.gridSig = null;
}
const cfg = memory.cfg;
```
Note: `boostSpeedScale` from arena.tiles (1.45) — use `T.boostSpeedScale || 1.45`.

Also "以当帧值为准" — I use cfg derived at version change; but also live values like zone radius from state each frame, cooldown from self, etc. Good.

Helper functions defined inside the module scope (outside think) — but we must deliver "完整控制器" as a single code block; functions at top level are fine as long as `think` is defined. Since the harness likely evals the code and calls `think`, top-level function declarations are fine. But to be safe against any scoping issues (e.g., they wrap code in a function), define helpers as top-level `function` declarations — still fine.

Let me write all helpers at top level:

```js
const TAU = Math.PI*2;
function norm(a){ while(a>Math.PI)a-=TAU; while(a<-Math.PI)a+=TAU; return a; }
function clamp(v,lo,hi){ return v<lo?lo:(v>hi?hi:v); }
```
Variables ST/BR/MU/BO are per-state; helpers need them. I'll pass a `G` object (grid context) to helpers: `{state, a, ts, rows, cols, grid, ST, BR, MU, BO, ...}`. Let's build `G = makeGrid(state, ...)` each frame (cheap).

```js
function makeGrid(state, ST, BR, MU, BO){
  const a=state.arena||{}, ts=a.tileSize||40;
  return {a, ts, cols:a.cols||Math.ceil((a.width||1120)/ts), rows:a.rows||Math.ceil((a.height||720)/ts), grid:a.grid||[], ST, BR, MU, BO, W:a.width||1120, H:a.height||720};
}
function tile(G,x,y){
  const col=Math.floor(x/G.ts), row=Math.floor(y/G.ts);
  if(row<0||row>=G.rows||col<0||col>=G.cols) return G.ST; // 边界按钢墙
  const gr=G.grid[row]; return gr? (gr[col]||0) : 0;
}
function solid(G,t){ return t===G.ST||t===G.BR; }
```
Wait: out-of-bounds returns ST (steel), so `solid()` true. For `stepBullet`, brick absorption checks `t===G.BR`; OOB → ST → reflect. Good. For `posFree`, OOB columns not in grid → tile returns ST → solid → circle-vs-AABB check uses cc*ts which is out of arena; that yields correct blocking at boundaries. Good.

```js
function freeAt(G,x,y,pad){
  const ts=G.ts, c0=Math.floor((x-pad)/ts), c1=Math.floor((x+pad)/ts);
  const r0=Math.floor((y-pad)/ts), r1=Math.floor((y+pad)/ts);
  for(let rr=r0;rr<=r1;rr++)for(let cc=c0;cc<=c1;cc++){
    const t=tile(G,cc*ts+ts/2,rr*ts+ts/2);
    if(!solid(G,t)) continue;
    const nx=clamp(x,cc*ts,cc*ts+ts), ny=clamp(y,rr*ts,rr*ts+ts);
    const dx=x-nx, dy=y-ny;
    if(dx*dx+dy*dy < pad*pad) return false;
  }
  return true;
}
```
Note tile() computed from center coords → col/row computed via floor, fine. But `tile(G, cc*ts+ts/2, rr*ts+ts/2)` for out-of-range cells returns ST, so works.

```js
function speedAt(G,cfg,x,y){
  const t=tile(G,x,y);
  if(t===G.MU) return cfg.ts*cfg.mud;
  if(t===G.BO) return cfg.ts*cfg.boost;
  return cfg.ts;
}
function los(G,x0,y0,x1,y1,step){
  const d=Math.hypot(x1-x0,y1-y0), n=Math.max(1,Math.ceil(d/(step||10)));
  for(let i=1;i<=n;i++){
    const q=i/n;
    const t=tile(G,x0+(x1-x0)*q,y0+(y1-y0)*q);
    if(solid(G,t)) return false;
  }
  return true;
}
```
`los` returns false if brick — brick absorbs so indeed no direct shot. Fine.

```js
function stepBullet(G,cfg,p,dt){
  const v=Math.hypot(p.vx,p.vy)||1;
  const total=v*dt;
  const sub=Math.max(2,cfg.step);
  const n=Math.max(1,Math.ceil(total/sub));
  const sx=p.vx*dt/n, sy=p.vy*dt/n;
  for(let i=0;i<n;i++){
    const nx=p.x+sx, ny=p.y+sy;
    const tn=tile(G,nx,ny);
    if(tn===G.BR){ p.alive=false; return; }
    if(tn===G.ST){
      const sh=tile(G,nx,p.y)===G.ST, sv=tile(G,p.x,ny)===G.ST;
      if(sh&&!sv) p.vx=-p.vx; else if(sv&&!sh) p.vy=-p.vy; else {p.vx=-p.vx;p.vy=-p.vy;}
      p.nb++;
      if(p.nb>p.maxB){ p.alive=false; return; }
      continue;
    }
    p.x=nx; p.y=ny;
  }
}
```
Potential infinite stall: if bullet is at position where nx,ny is steel but after flip nx goes away, next substep uses new sx computed once with old sign... wait: `sx` and `sy` are constants computed before the loop; when we flip `p.vx`, `sx` stays the same! Bug. Need to recompute sx,sy after reflection or use dynamic increments. Let me restructure: compute `sx = p.vx*dt/n` at each substep from current p.vx:

```js
for(let i=0;i<n;i++){
  const sx=p.vx*dt/n, sy=p.vy*dt/n;
  ...
}
```
Yes, recompute inside loop. Good catch.

Bullet path simulation:
```js
function bulletPaths(G,cfg,state,self,enemies,bullets,K,dt){
  const paths=[];
  for(const b of (bullets||[])){
    if(b.owner===self.id) continue;
    if(!cfg.friendlyFire && b.team===self.team) continue;
    const p={x:b.x,y:b.y,vx:b.vx||0,vy:b.vy||0,nb:b.bounces||0,maxB:b.maxBounces!=null?b.maxBounces:cfg.maxB,alive:true};
    const pts=new Array(K+1);
    for(let k=0;k<=K;k++){
      if(!p.alive){pts[k]=null;continue;}
      pts[k]={x:p.x,y:p.y};
      stepBullet(G,cfg,p,dt);
    }
    paths.push({pts,w:1,dmg:b.damage||cfg.dmg});
  }
  // 预判：即将开火的敌人
  for(const e of enemies){
    if(e.cooldown==null || e.cooldown>0.12) continue;
    const d=Math.hypot(e.x-self.x,e.y-self.y);
    if(d>760) continue;
    if(!los(G,e.x,e.y,self.x,self.y,10)) continue;
    const t=d/cfg.bs;
    const px=self.x+(self.vx||0)*t, py=self.y+(self.vy||0)*t;
    const ang=Math.atan2(py-e.y,px-e.x);
    const p={x:e.x+Math.cos(ang)*((e.radius||cfg.tr)+3),y:e.y+Math.sin(ang)*((e.radius||cfg.tr)+3),vx:Math.cos(ang)*cfg.bs,vy:Math.sin(ang)*cfg.bs,nb:0,maxB:cfg.maxB,alive:true};
    const pts=new Array(K+1);
    for(let k=0;k<=K;k++){ if(!p.alive){pts[k]=null;continue;} pts[k]={x:p.x,y:p.y}; stepBullet(G,cfg,p,dt); }
    paths.push({pts,w:0.5,dmg:cfg.dmg});
  }
  return paths;
}
```
Note `e.cooldown` might be undefined; skip virtual then. Fine. Note enemy bullets that are their own (owner===self.id) skip; good.

Intercept:
```js
function solveIntercept(self,e,cfg,guess){
  const bs=cfg.bs, off=cfg.tr+3;
  let ang=guess;
  let res=null;
  for(let it=0;it<2;it++){
    const mx=self.x+Math.cos(ang)*off, my=self.y+Math.sin(ang)*off;
    const vx=e.vx||0, vy=e.vy||0;
    let t=Math.hypot(e.x-mx,e.y-my)/bs;
    let px=e.x, py=e.y;
    for(let i=0;i<3;i++){
      px=e.x+vx*t; py=e.y+vy*t;
      const rx=px-mx, ry=py-my;
      const A=vx*vx+vy*vy-bs*bs, B=2*(rx*vx+ry*vy), C=rx*rx+ry*ry;
      let tt=t;
      if(Math.abs(A)>1e-6){ const D=B*B-4*A*C; if(D>=0){const s=Math.sqrt(D); const t1=(-B-s)/(2*A),t2=(-B+s)/(2*A); let best=Infinity; if(t1>0)best=t1; if(t2>0&&t2<best)best=t2; if(best<Infinity)tt=best;} }
      else if(Math.abs(B)>1e-6) tt=-C/B;
      t=clamp(tt,0,cfg.bl);
    }
    px=e.x+vx*t; py=e.y+vy*t;
    ang=Math.atan2(py-my,px-mx);
    res={t,px,py,angle:ang,dist:Math.hypot(px-mx,py-my),mx,my};
  }
  return res;
}
```

Trace with bounce:
```js
function traceShot(G,cfg,self,angle,tx,ty,maxDist){
  const off=cfg.tr+3;
  const p={x:self.x+Math.cos(angle)*off,y:self.y+Math.sin(angle)*off,vx:Math.cos(angle)*cfg.bs,vy:Math.sin(angle)*cfg.bs,nb:0,maxB:cfg.maxB,alive:true};
  const hitR=cfg.tr+cfg.br+2;
  const sub=Math.max(2,cfg.step);
  const iter=Math.ceil(maxDist/sub)*2+8;
  let travelled=0;
  for(let i=0;i<iter&&p.alive;i++){
    const bx=p.x,by=p.y;
    stepBullet(G,cfg,p,sub/cfg.bs);
    if(!p.alive) return null;
    travelled+=Math.hypot(p.x-bx,p.y-by);
    if(Math.hypot(p.x-tx,p.y-ty)<=hitR) return {dist:travelled,angle};
    if(travelled>maxDist) return null;
  }
  return null;
}
```
Note stepBullet with dt = sub/cfg.bs → movement per call = sub px (since v=bs), with n=1 substep. Good.

But careful: our `stepBullet` returns `p.alive=false` when brick hit or bounce limit. Brick durability: if brick has 1 HP left and our bullet destroys it, bullet absorbed anyway. Fine.

Bounce search:
```js
function findBounce(G,cfg,self,targets){
  if(cfg.maxB<1) return null;
  let best=null;
  const base=targets.length?Math.atan2(targets[0].py-self.y,targets[0].px-self.x):0;
  const N=24;
  for(let i=0;i<N;i++){
    const ang=base+i*TAU/N;
    for(const t of targets){
      const d=Math.hypot(t.px-self.x,t.py-self.y)+260;
      const hit=traceShot(G,cfg,self,ang,t.px,t.py,Math.min(cfg.range,d));
      if(hit && (!best || hit.dist<best.dist)) best={...hit,target:t};
    }
  }
  return best;
}
```
24 angles × up to 3 targets × ~200 substeps = 14,400 stepBullet calls, each 1 substep with ~3 tile() calls → ~43k lookups. That's maybe 2-5ms in JS. Within 16ms but combined with candidate scoring etc., might be tight on slower machines. Let's throttle: only run bounce search when no direct shot AND (cooldown <= 0.2 or every 4th frame), and cache result in memory for a few frames. Better: run bounce search only when `self.cooldown <= 0.25` (i.e., about to shoot) and no direct hit. And cache `memory.bounce = {angle, target, tick}` valid for ~10 frames if geometry unchanged. Also reduce angles to 18 and check only the best target (or top 2). Let's do 18 angles × 2 targets ≈ 36 traces × ~150 substeps = 5400 calls → fine.

Actually, careful: target predicted positions move; caching stale bounce angle is risky. Cache 6 frames only, and re-verify with traceShot before firing (cheap single trace).

Let me structure the firing pipeline:
```js
const enemies=(state.enemies||[]).filter(e=>e.hp>0);
const bullets=state.bullets||[];
const pickups=state.pickups||[];
const zone=state.zone;
const tur = self.turretAngle!=null?self.turretAngle:(self.angle||0);
const targets = enemies.map(e=>{
  const guess=Math.atan2(e.y-self.y,e.x-self.x);
  const s=solveIntercept(self,e,cfg,guess);
  return {...s,e};
});
```
Wait `solveIntercept` uses `res` with mx,my computed from guess; fine.

Direct shot evaluation:
```js
let best=null,bestScore=-Infinity;
for(const t of targets){
  const d=Math.hypot(t.px-t.mx,t.py-t.my);
  const hit=traceShot(G,cfg,self,t.angle,t.px,t.py,Math.min(cfg.range,d+40));
  let sc = (hit?30:0) + 8*(1-(t.e.hp||0)/(t.e.maxHp||cfg.hp)) + 6*(1-clamp(d/800,0,1)) + 3*(1-clamp(Math.abs(norm(t.angle-tur))/Math.PI,0,1)) + 3*(1-clamp(t.t/1.5,0,1));
  if(!hit) sc -= 100; // only fire at confirmed hits
  if(sc>bestScore){bestScore=sc;best={t,hit,sc};}
}
```
Then aim choice:
```js
let aimAngle, canFire=false;
if(best && best.hit) { aimAngle=best.t.angle; canFire=true; }
else {
  // bounce search throttled
  ...
  if(bounce) { aimAngle=bounce.angle; canFire=true; }
  else aimAngle = best? best.t.angle : tur;
}
```
But careful: if turret hasn't converged, `traceShot` uses `self` center and angle — independent of turret, so fine. Firing condition: `Math.abs(norm(aimAngle-tur)) < Math.max(0.045, cfg.turnT*dt*1.1)` and `self.cooldown<=dt*1.05` (or `<=0`). Let's use `<= 0.02` to be safe, and also fire if engine gates anyway.

Note: `self.cooldown` semantics may be "remaining cooldown seconds" or "cooldown setting". Given field name `cooldown` on tank alongside `rapid`, likely remaining. I'll use `(self.cooldown==null || self.cooldown<=0.02)`.

Hmm if cooldown is actually the current cooldown duration (0.82 static), we'd never fire. Risky. Let's look at the field list: `cooldown` for tank. In bullets: `damage(当前伤害)`. For tank: `rapid,cooldown,hillScore,kills,flash,hit,recoil`. I think `cooldown` = remaining seconds until next shot, and `rapid` = remaining rapid duration. Given `shieldRegen(再生倒计时)` explicitly described as countdown, `cooldown` likely also a countdown. To hedge: fire whenever `canFire` and turret converged, letting the engine's cooldown gate handle it. Actually if engine doesn't gate and requires our boolean, firing every frame when converged is fine — engine will ignore if cooling. So just use `fire = canFire && converged` (with say). That hedges both interpretations. But we also want to avoid spamming bounce search; that's separate.

Actually if fire=true every frame, and engine gates by cooldown, fine. If engine doesn't gate (unlikely), rapid fire would be OP but that's engine's design. So `fire = canFire && aligned` is safe.

Let me add a small hysteresis to avoid firing into a wall due to trace mismatch: require `hit` confirmed with margin (already).

**Candidate scoring** code:

```js
const paths = bulletPaths(...);
const K = Math.min(72, Math.ceil(1.0/dt)); // 60 steps
...
let bestDir=null,bestVal=-Infinity;
const N=20;
const baseAng = self.angle||0;
const rot = (state.tick||0)%2 ? 0 : Math.PI/N; // 轻微抖动避免对称死锁? maybe unnecessary
for(let i=0;i<N;i++){
  const ang = i*TAU/N + (memory.jitter||0)*0.0;
  const dx=Math.cos(ang), dy=Math.sin(ang);
  let x=self.x,y=self.y, valid=true, score=0;
  const S=6, gap=6; // 每 6 帧采样一次 = 0.1s
  let maxZonePen=0;
  for(let j=1;j<=S;j++){
    for(let q=0;q<gap;q++){ const sp=speedAt(G,cfg,x,y); x+=dx*sp*dt; y+=dy*sp*dt; }
    if(j===1 || j===S || j===3){ if(!freeAt(G,x,y,cfg.pad)){valid=false;break;} }
    const k=Math.min(K,j*gap);
    // threat
    for(const p of paths){
      const pt=p.pts[k]; if(!pt) continue;
      const d=Math.hypot(x-pt.x,y-pt.y);
      const R=cfg.dodgeR;
      if(d<R) score -= p.w*46*(1-d/R)*(1.25-0.1*j)*(p.dmg/cfg.dmg);
      else if(d<2*R) score -= p.w*5*(1-d/(2*R));
    }
    // zone
    if(zone && zone.active){
      const dz=Math.hypot(x-zone.x,y-zone.y), rad=zone.radius||200;
      let pen=0;
      if(dz>rad-cfg.tr) pen=70+Math.min(60,(dz-rad)*0.8);
      else pen=10*Math.pow(dz/Math.max(1,rad),3);
      if(pen>maxZonePen) maxZonePen=pen;
    }
  }
  if(!valid) continue;
  score -= maxZonePen;
  // enemy spacing
  let dmin=Infinity, cross=0;
  for(const e of enemies){
    const d=Math.hypot(x-e.x,y-e.y);
    if(d<dmin)dmin=d;
    if(d<620 && los(G,e.x,e.y,x,y,14)) cross++;
  }
  if(dmin<Infinity){
    score += 6*(1-clamp(Math.abs(dmin-320)/320,0,1));
    if(dmin<120) score -= 22*(120-dmin)/120;
    score -= 2.5*Math.max(0,cross-1);
  }
  // 目标射线
  if(best && best.t){ score += los(G,x,y,best.t.px,best.t.py,14)?4:-1.5; }
  // 道具
  if(bestPickup){
    const d=Math.hypot(x-bestPickup.x,y-bestPickup.y);
    score += bestPickup.w*10*(1-clamp(d/420,0,1));
  }
  // 掩体（贴钢墙）
  ...
  // 平滑
  score += 3*Math.cos(ang-baseAng) + 2*Math.cos(ang-(memory.lastDir!=null?memory.lastDir:baseAng));
  score += 3*(speedAt(G,cfg,self.x+dx*30,self.y+dy*30)/cfg.ts - 1);
  if(score>bestVal){bestVal=score;bestDir=ang;}
}
```
Wait, the "掩体" bonus: check tile around candidate within ~50px for steel:
```js
let cover=0;
for(const [ox,oy] of [[50,0],[-50,0],[0,50],[0,-50]]) if(tile(G,x+ox,y+oy)===G.ST) cover++;
score += 1.2*cover;
```
That's 4 tile lookups per direction — fine. But steel reflects enemy bullets; proximity to steel could be good or bad. Keep small.

Best pickup:
```js
let bestPickup=null, bpScore=0;
for(const p of pickups){
  let w=0;
  if(p.type==='heal') w = self.hp < cfg.hp*0.65 ? 1.5 : (self.hp<cfg.hp?0.7:0.15);
  else if(p.type==='shield') w = (self.shield>0 || self.shield>=cfg.shieldBlocks)?0.25:1.3;
  else if(p.type==='rapid') w = (self.rapid>0)?0.3:1.1;
  else w=0.6;
  const d=Math.hypot(p.x-self.x,p.y-self.y);
  if(zone&&zone.active&&Math.hypot(p.x-zone.x,p.y-zone.y)>zone.radius-20) w*=0.25;
  const s=w/(1+d/260);
  if(s>bpScore){bpScore=s;bestPickup={x:p.x,y:p.y,w};}
}
```
Only consider pickups within ~450 px for movement attraction; `w/(1+d/260)` naturally decays.

If no valid direction: fallback escape:
```js
if(bestDir==null){
  // 尝试更短视界
  for(let i=0;i<N;i++){ const ang=i*TAU/N; if(freeAt(G,self.x+Math.cos(ang)*30,self.y+Math.sin(ang)*30,cfg.pad)) { score=...; } }
}
```
Let me implement a simpler fallback: choose direction maximizing clearance distance via `freeAt` at 25/50/75 px with bonus for being different from current heading. And add jitter so we don't repeat.

Stuck handling:
```js
if(memory.lx!=null){
  const mv=Math.hypot(self.x-memory.lx,self.y-memory.ly);
  memory.stuck = mv<0.4 ? (memory.stuck||0)+1 : 0;
}
memory.lx=self.x; memory.ly=self.y;
```
If `memory.stuck>20`, add penalty `score -= 4*Math.cos(ang-baseAng)` (prefer turning) and prefer short-horizon validity. Also set `memory.jitter` random-ish from tick to break symmetry: `const jitter = ((state.tick*2654435761)%97)/97*0.05;`.

Movement conversion:
```js
const diff=norm(bestDir-(self.angle||0));
let move = clamp(Math.cos(diff)*1.25 + 0.0, -1, 1);
let turn = clamp(diff/Math.max(0.12,cfg.turnC*dt*1.5), -1, 1);
// 当 diff 很大时，倒车更快
if(Math.abs(diff)>2.0){ move=-Math.cos(diff)>0? -1: ... }
```
Hmm with move=cos(diff)*1.25: diff=π → -1.25 → clamped -1 (reverse). turn = diff/(3.8*0.0167*1.5=0.095) → clamped 1, so chassis spins toward diff. If reversing while spinning, we still move. Fine. But `turn` sign: diff>0 means desired angle is clockwise from chassis; turning positive presumably clockwise (angle increases clockwise per spec: "0 朝右，顺时针为正"), so turn=+1 rotates chassis clockwise, correct.

Also `move` scaled by cos(diff) means at diff=π/2 we don't move, only turn — good.

Let me also gate move slightly when threat is extreme? Not needed; candidate scoring handles.

**Koth/hill handling**: mode is ffa this round, but requirement says recompute "占点时机" on version change, and controller should handle other modes gracefully (in case mutator or future rounds). I'll add a light hill attraction when `state.mode==='koth'` and `state.hill` exists: if hill active and we're not owner, add attraction to hill center in candidate scoring (weighted by scores/target). And boss mode: prioritize attacking boss. But focus on ffa; add minimal generic handling so it's not broken if mode changes. Actually the round says "当前模式 ffa" and 2 matches; mode won't change. But rulesVersion changes might occur in future rounds (mutator). I'll include small generic mode hooks: if mode==='koth' and hill active, add `+8*(1-dist/300)` toward hill; if mode==='boss' and self.role==='boss', prefer keeping distance from hunters; if hunters, aim boss. Keep it lightweight.

Also `zone` may be `null` or `active:false`; guard.

**say** generation:
```js
let say;
if((state.tick||0)-(memory.lastSay||-1000)>200){
  let msg=null;
  if((state.tick||0)<3) msg='全图视野，先算提前量再开炮';
  else if(zone&&zone.active&&Math.hypot(self.x-zone.x,self.y-zone.y)>zone.radius-60) msg='缩圈逼近，回中心借钢墙';
  else if(self.hp<35) msg='残血，拉距离找维修';
  else if(memory.stuck>20) msg='卡位了，切向脱困';
  if(msg && msg.length<=24){ say=msg; memory.lastSay=state.tick||0; }
}
```
Chinese chars count as 1 char each; all under 24.

Return `{move,turn,aimAngle,fire,say}`. Ensure `aimAngle` always defined and `say` optional (undefined fine).

Let me double-check performance of the whole think:
- makeGrid: O(1)
- targets: ≤3 × solveIntercept (2×3 iterations) ~ trivial
- direct traces: ≤3 × ~200 substeps = 600 stepBullet calls (each ~3 tile lookups) = 1800
- bounce search (only when no direct & cooldown small): 18 angles × 1-2 targets × ~150 = ~5400 stepBullet → ~16k tile lookups. Might be ~1-3 ms. Acceptable, and throttled.
- bulletPaths: (≤15 bullets + 3 virtual) × 60 = ~1080 stepBullet → ~3k lookups
- candidate scoring: 20 dirs × (6 samples × 6 substeps movement = 36 speedAt lookups + 3 freeAt (each ≤4 tile) + 6 × ≤18 path distance checks ≈ 108) → 20×(36+12+108+~20) ≈ 3500 ops. Fine.
Total well under 16ms in typical JS.

One concern: `traceShot` with `stepBullet(G,cfg,p,sub/cfg.bs)` — inside stepBullet, `n=Math.max(1,Math.ceil(total/sub))` where `total = v*dt = bs*(sub/bs)=sub`, so n=1. Each call advances 1 substep of `sub` px (well, sx = p.vx*dt/n = bs*(sub/bs)=sub px). Good. On reflection, `continue` → no movement, but loop continues to next i; iteration cap handles.

Another concern: our bullet simulation for existing bullets uses `dt` (frame) with n=ceil(6/4)=2 substeps of 3px each — matches engine bulletStep=4 reasonably.

Potential issue: `tile(G,x,y)` uses `G.grid[row][col]`. grid may be array of arrays of numbers; `gr[col]||0` fine. Note grid values might be strings? Assume numbers.

`durability` for bricks: we ignore; fine.

Now: does the engine use `aimAngle` as absolute world angle (yes: "aimAngle 是炮塔世界角"). Good. And `fire` boolean.

One more: `move` and `turn` in [-1,1]; we clamp.

Let me also consider `self.turretAngle` might be relative to chassis? It says "angle(底盘),turretAngle" — likely world angle for turret. Accept.

What about `memory` being shared? It's per-vehicle, reset each match. We store cfg, lx, ly, stuck, lastDir, lastSay, bounce cache. Fine.

Let me write the final code cleanly, with Chinese comments minimal (code comments where logic isn't self-evident). Keep it complete.

Let me now write out the final answer sections.

复盘与思考 must be "简明、可核验的战术判断" with data indicating root cause, admit last round's misjudgment (first round — no last round, so state unknown/no prior), summarize abandoned alternatives and tradeoffs, state this round's bet and validation metrics. First round list assumptions. No fabricated records.

Draft:

## 复盘与思考
首轮，无实战数据，先列假设（可核验）：
- vision=0 全图视野 → 敌人与炮弹全可见，胜负取决于「提前量命中率」与「躲弹率」，而非视野博弈。
- 100/14=7.14 → 8 发击毁；cooldown 0.82s，rapidPickup 后 0.41s，理论最短击杀约 5.7s，故每一发都不能浪费在砖墙（brickMaxHp=3，吸收炮弹）上。
- 360/105≈3.43：200px 外的弹约 0.56s 到达，我方可横移约 58px > 碰撞半径 18+3=21，说明横向规避窗口充足；躲弹应做成「按帧对齐的弹道采样 + 候选方向打分」，不是无脑后退。
- bounces=1 + 十字要塞钢墙 → 单次折射有实战价值；bulletLifeSec=5 → 射程 1800px 覆盖全图，无需为射程前压。
- shrinking=true, zoneShrinkRate=6, zoneDamagePerSec=8：出圈 10s 即掉 80 血，圈心方向必须作为硬约束。
未知（不编造）：zone 初始半径与圆心、敌方控制器风格、炮弹反弹是否与我的 4px 子步模型一致、pickup 实际刷新位置、chassisTurnRate 与输入是否线性。上轮误判：无上轮，不虚构战绩。
放弃的备选：① 冲锋贴脸（题面无碰撞伤害，且贴脸把 0.56s 规避窗口压到 0.1s 内）；② 角点蹲守（缩圈 + 8 血/s 直接判死）；③ 每帧全图 BFS（504 格 × 动态子弹，16ms 超时下不如 20 方向采样打分划算）；④ turretTurn 手动积分（aimAngle 直接给目标角，6.5rad/s 比 3.8rad/s 底盘更快）。取舍：用采样近似换实时性，用「只打已验证弹道」换命中率。
本轮押注：拦截解算 + 弹道追踪（含一次折射）+ 20 方向势场打分 + 圈心硬约束。验证指标：中弹数/伤血、发射数与实际命中、折射命中数、出圈帧数、卡墙帧数、最终名次与击杀数。

That's a bit long but "简明" relative to detail. Maybe trim slightly. It's fine — thorough but data-driven.

## 战术笔记
Write concise memo content (this updates notes.md):
- 参数快照 rulesVersion 1...
- 待验证问题 list...
- 权重与阈值记录 so next round can tune.

## 赛后发言
1-2 sentences.

Then full ```javascript block.

Let me finalize the code with all pieces. I'll write it carefully now.

```javascript
/* HY-4 · 独立控制器：拦截解算 + 弹道追踪 + 势场规避 */
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hypot(x, y) { return Math.sqrt(x*x + y*y); }

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts, cols: a.cols || 28, rows: a.rows || 18, grid: a.grid || [],
           ST, BR, MU, BO, step: ts };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) {
  const ts = G.ts;
  const c0 = Math.floor((x - pad) / ts), c1 = Math.floor((x + pad) / ts);
  const r0 = Math.floor((y - pad) / ts), r1 = Math.floor((y + pad) / ts);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    const t = tile(G, cc * ts + ts / 2, rr * ts + ts / 2);
    if (!solid(G, t)) continue;
    const nx = clamp(x, cc * ts, cc * ts + ts), ny = clamp(y, rr * ts, rr * ts + ts);
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < pad * pad) return false;
  }
  return true;
}
function speedAt(G, cfg, x, y) {
  const t = tile(G, x, y);
  if (t === G.MU) return cfg.ts * cfg.mud;
  if (t === G.BO) return cfg.ts * cfg.boost;
  return cfg.ts;
}
function los(G, x0, y0, x1, y1, step) {
  const d = hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (step || 10)));
  for (let i = 1; i <= n; i++) {
    const q = i / n;
    if (solid(G, tile(G, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q))) return false;
  }
  return true;
}
// 单帧推进一发炮弹（含钢墙/边界反弹、砖墙吸收）
function stepBullet(G, cfg, p, dt) {
  const v = hypot(p.vx, p.vy) || 1;
  const n = Math.max(1, Math.ceil(v * dt / Math.max(2, cfg.step)));
  for (let i = 0; i < n; i++) {
    const sx = p.vx * dt / n, sy = p.vy * dt / n;
    const nx = p.x + sx, ny = p.y + sy;
    const tn = tile(G, nx, ny);
    if (tn === G.BR) { p.alive = false; return; }
    if (tn === G.ST) {
      const sh = tile(G, nx, p.y) === G.ST, sv = tile(G, p.x, ny) === G.ST;
      if (sh && !sv) p.vx = -p.vx;
      else if (sv && !sh) p.vy = -p.vy;
      else { p.vx = -p.vx; p.vy = -p.vy; }
      p.nb++;
      if (p.nb > p.maxB) { p.alive = false; return; }
      continue;
    }
    p.x = nx; p.y = ny;
  }
}
...
```

Wait, `cfg.step` = bulletStep (4). In `stepBullet`, `n = ceil(v*dt/4)`. For threat sim v=360, dt=1/60 → 6px → n=2, sx=3,sy=... 3px per substep — slightly finer than engine's 4px. Fine.

Then bulletPaths, solveIntercept, traceShot, findBounce, derive.

Let me write derive as function `derive(state, self)`:
```js
function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, mc = state.modeConfig || {}, T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || c.bulletSpeed || 360;
  const tr = c.tankRadius || self.radius || 18;
  return {
    ts: r.tankSpeed || 105, bs,
    bl: c.bulletLifeSec || 5, range: bs * (c.bulletLifeSec || 5),
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: c.bulletRadius || 3, tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: mc.mudSpeedScale != null ? mc.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    rapidScale: c.rapidCooldownScale || 0.5,
    pickupR: c.pickupRadius || 12,
    zoneDmg: mc.zoneDamagePerSec != null ? mc.zoneDamagePerSec : 8,
    zoneShrink: mc.zoneShrinkRate != null ? mc.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: mc.hillRadius || 92, hillShift: mc.hillShiftSec || 18,
    hillTarget: mc.targetScore || 100, hillPps: mc.kothPointsPerSec || 10,
    killHits: Math.ceil((r.maxHp || 100) / (r.damage || 14)),
    dodgeR: tr + (c.bulletRadius || 3) + 11,
    pad: tr + 2,
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}
```
Note "重新计算射程、提前量、避险和占点时机": include derived `leadCap` (max lead time using range), `dodgeR`, `zoneMargin`, `hillWindow` etc. I'll add fields: `range`, `leadCap = bl`, `dodgeR`, `zoneMargin`, `hillWindow = hillShift` etc. Let me add:
```
leadCap: c.bulletLifeSec||5,   // 提前量上限
dodgeWin: (tr+ (c.bulletRadius||3) + 11)/ (r.tankSpeed||105), // 横移规避所需秒数
hillWindow: mc.hillShiftSec||18
```
Ok.

Now main think. Let me write it fully in final answer. Careful about `state.rulesVersion` possibly undefined → memory.__rv undefined both → `!memory.cfg` triggers first frame. Fine: condition `if (memory.__rv !== state.rulesVersion || !memory.cfg)`.

Also require "清除过期路径" — we set `memory.path = null` and `memory.bounce = null`, `memory.gridSig = null`.

Let me write the final code:

```javascript
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const r = state.rules || {}, c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60;
  const tick = state.tick || 0;

  // 首帧/规则版本变化：按当帧值重算射程、提前量、避险、占点时机，并清除过期路径
  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.path = null; memory.bounce = null; memory.gridSig = null;
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(e => e.hp > 0);
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;

  // 卡墙检测
  if (memory.lx != null) {
    const mv = hypot(self.x - memory.lx, self.y - memory.ly);
    memory.stuck = mv < 0.4 ? (memory.stuck || 0) + 1 : 0;
  }
  memory.lx = self.x; memory.ly = self.y;

  // 目标拦截解算
  const targets = enemies.map(e => {
    const g = Math.atan2(e.y - self.y, e.x - self.x);
    const s = solveIntercept(self, e, cfg, g);
    return { e, ...s };   // object spread OK in modern JS
  });
  ...
}
```
Object spread is fine in modern JS (Node). But to be maximally safe (unknown engine version), avoid spread and assign fields manually. I'll avoid spread syntax on objects returned by functions — actually Node 12+ supports it. But let's minimize risk: write `const t = solveIntercept(...); t.e = e; return t;`.

Bounce cache: 
```js
let bounce = null;
if (cfg.maxB >= 1 && (!best || !best.hit) && (self.cooldown == null || self.cooldown <= 0.3) && (tick - (memory.bounceTick||-99) >= 6)) {
  const order = targets.slice().sort((p,q)=>p.dist-q.dist).slice(0,2);
  const b = findBounce(G, cfg, self, order);
  memory.bounceTick = tick;
  memory.bounce = b && b.angle != null ? { angle: b.angle, t: {px:b.px,py:b.py}, tick } : null;
}
if (memory.bounce && tick - memory.bounce.tick <= 8) {
  const b = memory.bounce;
  const hit = traceShot(G, cfg, self, b.angle, b.t.px, b.t.py, cfg.range);
  if (hit) bounce = { angle: b.angle };
}
```
Hmm findBounce should return {angle, dist, px, py}. Let me define accordingly.

Simplify: run findBounce when no direct hit and cooldown nearly ready, cache `memory.bounce` for 8 ticks with re-verification each frame.

Actually re-verification each frame is 1 trace (~200 substeps) — cheap.

Let's finalize fire:
```js
const aligned = Math.abs(norm(aimAngle - tur)) < Math.max(0.05, cfg.turnT * dt * 1.15);
const fire = !!(shotOK && aligned);
```
where `shotOK` = direct hit or verified bounce.

Candidate scoring uses `best` target (may be null if no direct hit) for LOS bonus; also incorporate `aimAngle` for "keep turret free"? Not needed.

Let me also add hill/boss generic hooks in candidate scoring:
```js
if (cfg.mode === 'koth' && state.hill && state.hill.active) {
  const dh = hypot(x - state.hill.x, y - state.hill.y);
  score += 9 * (1 - clamp(dh / 320, 0, 1));
  if (dh < cfg.hillR) score += 6;
}
```
And for boss mode when we're hunter, target selection already includes boss in enemies (team=boss). Fine.

Also note `zone` outside damage: `cfg.zoneDmg` used to weight zone penalty: `pen = 70 + min(60, (dz-rad)*0.8)` — scale with zoneDmg/8 to respect rules version changes: `pen *= cfg.zoneDmg/8`. Good touch (version-aware).

Similarly threat penalty scales with `p.dmg/cfg.dmg` already.

Now `findBounce`:
```js
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 18, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    for (const t of targets) {
      const maxD = Math.min(cfg.range, hypot(t.px - self.x, t.py - self.y) + 320);
      const h = traceShot(G, cfg, self, ang, t.px, t.py, maxD);
      if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist, px: t.px, py: t.py };
    }
  }
  return best;
}
```

`traceShot` maxDist cap: `Math.min(cfg.range, d+320)` where d is direct distance to predicted target. A bounce path can be longer than direct, so +320 may be too small for wide bounces; use `Math.min(cfg.range, d + 500)`. Fine.

Note: traceShot checks hit at target's predicted position (static point) — but target moves during bullet flight, so for bounce shots with longer flight, the predicted point should be advanced by the bounce shot's flight time. Our check uses `t.px,t.py` computed for direct flight time — approximate. To improve, compute `hit` check against target position at time = travelled/bs: `ex = t.e.x + (t.e.vx||0)*(travelled/bs)`. Let's pass target `e` and compute expected position dynamically in trace. Modify traceShot signature to accept `target` object with `{e, ...}` or `(tx,ty,ex,ey)`? Simpler: pass `t` object (with e) and compute:
```js
function traceShot(G,cfg,self,angle,t,maxDist){
  const flight = travelled / cfg.bs;
  const ex = t.e ? t.e.x + (t.e.vx||0)*flight : t.px;
  const ey = t.e ? t.e.y + (t.e.vy||0)*flight : t.py;
  if (hypot(p.x-ex,p.y-ey) <= hitR) return {dist:travelled,angle};
}
```
That improves both direct and bounce accuracy (target moving along its velocity). Note for direct shots, `t.px,t.py` were computed with intercept solution that accounts for target velocity; tracing with dynamic ex,ey along the same line should still hit roughly (bullet and target positions align). Good — more accurate.

But careful: our intercept solution assumed bullet travels straight from muzzle at angle; traceShot starts at muzzle offset along `angle` (off=tr+3), consistent with solveIntercept's `off=cfg.tr+3`. Good.

Hit radius: `cfg.tr + cfg.br + 2` = 18+3+2=23; plus target radius maybe different (boss radius 24) — use `cfg.tr + cfg.br + 2` fine, maybe `+ (t.e.radius-cfg.tr)` if bigger. Add: `const hitR = (t.e&&t.e.radius?t.e.radius:cfg.tr) + cfg.br + 2;`.

Now the "aligned" gate: if engine rotates turret toward aimAngle at turnT, with dt=1/60 → 0.108 rad/frame; threshold `max(0.05, 6.5*0.0167*1.15=0.125)`. So we fire when within 0.125 rad (~7°). At 400px, 7° ≈ 49px lateral — could miss! Need tighter: at distance 400, tolerance for 21px hit radius is ~3° (0.052 rad). Since we set aimAngle each frame, the turret will converge to within one frame's rotation (0.108 rad) — engine may fire at that residual error. Hmm, this is a real issue: turretTurnRate 6.5 rad/s means max angular speed 0.108 rad/frame; if we demand |error| ≤ 0.108, the shot could be off by up to 0.108 rad → 43px at 400px → miss (tank radius 18). But engine likely sets turret angle exactly to aimAngle if reachable? No — it rotates by turnT*dt toward aimAngle. So residual error can be up to 0.108 rad when we fire.

Better approach: use `turretTurn` control to align precisely? Or compensate: compute the angle the turret will actually have after this frame's rotation (clamped toward aimAngle), and only fire if that angle's ray hits the target (traceShot from that angle). That's robust! Let's do:

```js
const maxTurn = cfg.turnT * dt;
const actualAim = tur + clamp(norm(aimAngle - tur), -maxTurn, maxTurn);
```
Then verify `traceShot(G,cfg,self,actualAim,t,...)` hits; fire only if it does. And set `aimAngle` to desired (engine will rotate toward it). This way we never fire a misaligned shot. Nice — this is "预判弹道" including turret slew.

Also for direct target selection, we should compute intercept using `guess = actualAim`-ish (turret angle) rather than enemy direction for better muzzle consistency; minor.

So fire:
```js
let fire=false;
if (shotOK && (self.cooldown==null || self.cooldown<=0.02)) {
  const maxTurn = cfg.turnT*dt + 1e-6;
  const actual = tur + clamp(norm(aimAngle - tur), -maxTurn, maxTurn);
  const t = shotTarget;  // the target object we intend to hit
  const maxD = Math.min(cfg.range, hypot(t.px-self.x,t.py-self.y)+520);
  if (traceShot(G,cfg,self,actual,t,maxD)) fire=true;
}
```
Need `shotTarget` set for direct hit or bounce: bounce's target `t` from findBounce. For bounce, findBounce returns px,py but we need `t` with `e`. Let's return `t` reference in bounce result and store only `angle` plus we can recompute current best target by re-running? Simpler: memory.bounce stores `{angle, tick}` and each frame we verify by tracing against ALL current target objects with that angle; if any hits → fire with that angle. Then no need to store target object (memory persists across frames but state objects don't — though memory can hold references, they'd be stale snapshots; avoid).

Define `verifyAim(G,cfg,self,angle,targets)`:
```js
function verifyAim(G, cfg, self, angle, targets){
  for(const t of targets){
    const maxD=Math.min(cfg.range, hypot(t.px-self.x,t.py-self.y)+520);
    if(traceShot(G,cfg,self,angle,t,maxD)) return true;
  }
  return false;
}
```
Then:
```js
let fire=false;
const maxTurn=cfg.turnT*dt+1e-6;
const actual=tur+clamp(norm(aimAngle-tur),-maxTurn,maxTurn);
if(shotOK && (self.cooldown==null||self.cooldown<=0.02)) fire=verifyAim(G,cfg,self,actual,targets);
```
But for bounce shots, `verifyAim` traces from `actual` angle — if turret hasn't converged to the bounce angle, `actual` differs from `bounce.angle`, so verification fails until converged. That's correct: we wait until turret can actually fire along a hitting angle.

But `shotOK` for direct case: we determined `best.hit` with traceShot at `t.angle`; if turret can't reach t.angle this frame, `actual` differs and verifyAim may still find a hit for another target — fine.

So simplify: `shotOK = !!(best && best.hit) || !!bounce`. And aimAngle set accordingly. Then final verification with actual angle. If verifyAim fails, no fire this frame, but aimAngle still steers turret toward the right angle. 

Also if `bounce` uses memory-cached angle from up to 8 frames ago, verifyAim re-traces with current target positions → robust.

Let me set `aimAngle`:
- if best.hit → best.t.angle
- else if bounce → bounce.angle
- else if best → best.t.angle (aim prepares)
- else → tur (or slowly rotate to scan? keep tur)

Now the LOS bonus in candidate scoring uses `best` target's predicted pos; fine.

One more consideration: `fire` every frame when conditions hold, engine gates by cooldown. OK.

Now let's assemble final answer with code. Let me write the complete code carefully, checking syntax.

I'll produce the final code now mentally compiling:

```javascript
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, m = state.modeConfig || {};
  const T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || 360, tr = c.tankRadius || self.radius || 18;
  const br = c.bulletRadius || 3;
  return {
    ts: r.tankSpeed || 105, bs: bs, bl: c.bulletLifeSec || 5,
    range: bs * (c.bulletLifeSec || 5),
    leadCap: c.bulletLifeSec || 5,
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: br, tr: tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: m.mudSpeedScale != null ? m.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    rapidScale: c.rapidCooldownScale || 0.5,
    pickupR: c.pickupRadius || 12,
    zoneDmg: m.zoneDamagePerSec != null ? m.zoneDamagePerSec : 8,
    zoneShrink: m.zoneShrinkRate != null ? m.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: m.hillRadius || 92, hillWindow: m.hillShiftSec || 18,
    hillTarget: m.targetScore || 100, hillPps: m.kothPointsPerSec || 10,
    killHits: Math.ceil((r.maxHp || 100) / (r.damage || 14)),
    dodgeR: tr + br + 11, pad: tr + 2,
    dodgeWin: (tr + br + 11) / (r.tankSpeed || 105),
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts: ts, cols: a.cols || 28, rows: a.rows || 18,
           grid: a.grid || [], ST: ST, BR: BR, MU: MU, BO: BO };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) { ... }
function speedAt(G, cfg, x, y) { ... }
function los(G, x0, y0, x1, y1, step) { ... }
function stepBullet(G, cfg, p, dt) { ... }
function bulletPaths(G, cfg, self, enemies, bullets, K, dt) { ... }
function solveIntercept(self, e, cfg, guess) { ... }
function traceShot(G, cfg, self, angle, t, maxDist) { ... }
function findBounce(G, cfg, self, targets) { ... }
function verifyAim(G, cfg, self, angle, targets) { ... }

function think(state, memory) { ... }
```

Check `solveIntercept` return object has `e` attached? We'll attach `t.e = e` in main.

`traceShot(G,cfg,self,angle,t,maxDist)`: uses `t.e` for velocity and radius, `t.px,t.py` fallback.

Write it:
```js
function traceShot(G, cfg, self, angle, t, maxDist) {
  const off = cfg.tr + 3;
  const p = { x: self.x + Math.cos(angle) * off, y: self.y + Math.sin(angle) * off,
              vx: Math.cos(angle) * cfg.bs, vy: Math.sin(angle) * cfg.bs,
              nb: 0, maxB: cfg.maxB, alive: true };
  const hitR = (t.e && t.e.radius ? t.e.radius : cfg.tr) + cfg.br + 2;
  const sub = Math.max(2, cfg.step);
  const iter = Math.ceil(maxDist / sub) * 2 + 8;
  let travelled = 0;
  for (let i = 0; i < iter && p.alive; i++) {
    const bx = p.x, by = p.y;
    stepBullet(G, cfg, p, sub / cfg.bs);
    if (!p.alive) return null;
    travelled += hyp(p.x - bx, p.y - by);
    const flight = travelled / cfg.bs;
    const ex = t.e ? t.e.x + (t.e.vx || 0) * flight : t.px;
    const ey = t.e ? t.e.y + (t.e.vy || 0) * flight : t.py;
    if (hyp(p.x - ex, p.y - ey) <= hitR) return { dist: travelled, angle: angle };
    if (travelled > maxDist) return null;
  }
  return null;
}
```
Good.

`solveIntercept` — note muzzle offset uses `off=cfg.tr+3` consistent.

`bulletPaths` returns array of {pts,w,dmg}.

Main candidate loop, careful with variable names not clashing (best used for target; use `bestDirVal`, `bestDir`).

Let me write main in full:

```js
function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const r = state.rules || {}, c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60, tick = state.tick || 0;

  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.path = null; memory.bounce = null; memory.gridSig = null;
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(function (e) { return e.hp > 0; });
  const bullets = state.bullets || [], pickups = state.pickups || [], zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;

  if (memory.lx != null) {
    const mv = hyp(self.x - memory.lx, self.y - memory.ly);
    memory.stuck = mv < 0.4 ? (memory.stuck || 0) + 1 : 0;
  }
  memory.lx = self.x; memory.ly = self.y;

  const targets = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const t = solveIntercept(self, e, cfg, Math.atan2(e.y - self.y, e.x - self.x));
    t.e = e;
    targets.push(t);
  }

  // 选主目标：只承认已验证的直射弹道
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = hyp(t.px - t.mx, t.py - t.my);
    const hit = traceShot(G, cfg, self, t.angle, t, Math.min(cfg.range, d + 40));
    const sc = (hit ? 30 : 0)
      + 8 * (1 - clamp((t.e.hp || 0) / (t.e.maxHp || cfg.hp), 0, 1))
      + 6 * (1 - clamp(d / 800, 0, 1))
      + 3 * (1 - clamp(Math.abs(norm(t.angle - tur)) / Math.PI, 0, 1))
      + 3 * (1 - clamp(t.t / cfg.leadCap, 0, 1));
    if (sc > bestScore) { bestScore = sc; best = { t: t, hit: hit }; }
  }

  // 无直射时搜索一次折射（限流 + 缓存）
  let bounce = null;
  if (cfg.maxB >= 1) {
    const ready = (self.cooldown == null || self.cooldown <= 0.3);
    if ((!best || !best.hit) && ready && tick - (memory.bounceTick || -99) >= 6) {
      const order = targets.slice().sort(function (p, q) { return p.dist - q.dist; }).slice(0, 2);
      const b = findBounce(G, cfg, self, order);
      memory.bounceTick = tick;
      memory.bounce = b ? { angle: b.angle, tick: tick } : null;
    }
    if (memory.bounce && tick - memory.bounce.tick <= 8) {
      const ang = memory.bounce.angle;
      if (verifyAim(G, cfg, self, ang, targets)) bounce = { angle: ang };
    }
  }

  let aimAngle = best ? best.t.angle : tur;
  if (!best || !best.hit) { if (bounce) aimAngle = bounce.angle; }
  const shotOK = !!((best && best.hit) || bounce);

  // 炮塔本帧实际能到达的角度，用它复核后才开火
  let fire = false;
  if (shotOK && (self.cooldown == null || self.cooldown <= 0.02)) {
    const mt = cfg.turnT * dt + 1e-6;
    const actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
    fire = verifyAim(G, cfg, self, actual, targets);
  }

  // 威胁弹道（含即将开火的敌人虚拟弹）
  const K = Math.min(72, Math.ceil(1.0 / dt));
  const paths = bulletPaths(G, cfg, self, enemies, bullets, K, dt);

  // 道具权重
  let bp = null, bpScore = 0;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    let w = 0;
    if (p.type === 'heal') w = self.hp < cfg.hp * 0.65 ? 1.5 : (self.hp < cfg.hp ? 0.7 : 0.15);
    else if (p.type === 'shield') w = self.shield > 0 ? 0.25 : 1.3;
    else if (p.type === 'rapid') w = self.rapid > 0 ? 0.3 : 1.1;
    else w = 0.6;
    const d = hyp(p.x - self.x, p.y - self.y);
    if (d > 520) w *= 0.3;
    if (zone && zone.active && hyp(p.x - zone.x, p.y - zone.y) > zone.radius - 20) w *= 0.25;
    const s = w / (1 + d / 260);
    if (s > bpScore) { bpScore = s; bp = { x: p.x, y: p.y, w: w }; }
  }

  // 20 方向势场打分
  const N = 20, S = 6, GAP = 6;
  let bestDir = null, bestVal = -Infinity;
  const jitter = ((tick * 37) % 13) * 0.004;
  for (let i = 0; i < N; i++) {
    const ang = i * TAU / N + jitter;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let x = self.x, y = self.y, valid = true, score = 0, zonePen = 0;
    for (let j = 1; j <= S; j++) {
      for (let q = 0; q < GAP; q++) {
        const sp = speedAt(G, cfg, x, y);
        x += dx * sp * dt; y += dy * sp * dt;
      }
      if (!freeAt(G, x, y, cfg.pad)) { valid = false; break; }
      const k = Math.min(K, j * GAP);
      for (let m = 0; m < paths.length; m++) {
        const p = paths[m], pt = p.pts[k];
        if (!pt) continue;
        const d = hyp(x - pt.x, y - pt.y), R = cfg.dodgeR;
        if (d < R) score -= p.w * 46 * (1 - d / R) * (1.25 - 0.1 * j) * (p.dmg / cfg.dmg);
        else if (d < 2 * R) score -= p.w * 5 * (1 - d / (2 * R));
      }
      if (zone && zone.active) {
        const dz = hyp(x - zone.x, y - zone.y), rad = Math.max(cfg.zoneMin, zone.radius || 200);
        let pen = dz > rad - cfg.tr ? 70 + Math.min(60, (dz - rad) * 0.8) : 10 * Math.pow(dz / rad, 3);
        pen *= cfg.zoneDmg / 8;
        if (pen > zonePen) zonePen = pen;
      }
    }
    if (!valid) continue;
    score -= zonePen;
    let dmin = Infinity, cross = 0;
    for (let m = 0; m < enemies.length; m++) {
      const e = enemies[m], d = hyp(x - e.x, y - e.y);
      if (d < dmin) dmin = d;
      if (d < 620 && los(G, e.x, e.y, x, y, 14)) cross++;
    }
    if (dmin < Infinity) {
      score += 6 * (1 - clamp(Math.abs(dmin - 320) / 320, 0, 1));
      if (dmin < 120) score -= 22 * (120 - dmin) / 120;
      score -= 2.5 * Math.max(0, cross - 1);
    }
    if (best && best.t) score += los(G, x, y, best.t.px, best.t.py, 14) ? 4 : -1.5;
    if (bp) score += bp.w * 10 * (1 - clamp(hyp(x - bp.x, y - bp.y) / 420, 0, 1));
    if (cfg.mode === 'koth' && state.hill && state.hill.active) {
      const dh = hyp(x - state.hill.x, y - state.hill.y);
      score += 9 * (1 - clamp(dh / 320, 0, 1)) + (dh < cfg.hillR ? 6 : 0);
    }
    let cover = 0;
    if (tile(G, x + 50, y) === G.ST) cover++;
    if (tile(G, x - 50, y) === G.ST) cover++;
    if (tile(G, x, y + 50) === G.ST) cover++;
    if (tile(G, x, y - 50) === G.ST) cover++;
    score += 1.2 * cover;
    score += 3 * Math.cos(ang - ca) + 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
    score += 3 * (speedAt(G, cfg, self.x + dx * 30, self.y + dy * 30) / cfg.ts - 1);
    if (memory.stuck > 20) score -= 4 * Math.cos(ang - ca);
    if (score > bestVal) { bestVal = score; bestDir = ang; }
  }

  // 脱困：全方向被挡时缩短视界找缝
  if (bestDir == null) {
    let bv = -Infinity;
    for (let i = 0; i < N; i++) {
      const ang = i * TAU / N + jitter;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let sc = 0;
      for (const dd of [22, 44, 66]) {
        if (freeAt(G, self.x + dx * dd, self.y + dy * dd, cfg.pad)) sc += dd / 22;
        else break;
      }
      sc += 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
      if (sc > bv) { bv = sc; bestDir = ang; }
    }
  }
  if (bestDir == null) bestDir = ca;
  memory.lastDir = bestDir;

  const diff = norm(bestDir - ca);
  const move = clamp(Math.cos(diff) * 1.25, -1, 1);
  const turn = clamp(diff / Math.max(0.12, cfg.turnC * dt * 1.5), -1, 1);

  let say;
  if (tick - (memory.lastSay == null ? -1000 : memory.lastSay) > 200) {
    let msg = null;
    if (tick < 3) msg = '全图视野，先算提前量再开炮';
    else if (zone && zone.active && hyp(self.x - zone.x, self.y - zone.y) > zone.radius - 60) msg = '缩圈逼近，回中心借钢墙';
    else if (self.hp < 35) msg = '残血，拉距离找维修';
    else if (memory.stuck > 20) msg = '卡位了，切向脱困';
    if (msg) { say = msg; memory.lastSay = tick; }
  }
  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```

`for (const dd of [22,44,66])` — const in for-of fine.

Check `verifyAim` for bounce: if `actual` differs from bounce angle during convergence, verifyAim fails → no fire until converged. Fine. But `shotOK` includes bounce whose angle might not have a verified hit from `actual`; we handle with verifyAim. Good.

One issue: `best` chosen by `sc` includes `hit?30:0` but if `best` is a target with no direct hit (all blocked), `shotOK` false unless bounce; aimAngle = best.t.angle. Fine.

Another: `traceShot` for direct selection uses `maxD = min(range, d+40)` where d = distance from muzzle to predicted point. If target moves slightly during flight, needed travel might exceed d+40 slightly; add +80 instead. Let's use `d + 90`. And hitR ~23 gives slack.

Also note `solveIntercept` computes `t.dist = hypot(px-mx,py-my)` — used for bounce ordering. Good.

Double-check `bulletPaths` virtual bullets: `if (!cfg.friendlyFire && b.team === self.team) continue;` — in FFA teams are distinct presumably; if all tanks have same team (e.g., team=0 for ffa?), then we'd skip all enemy bullets — dangerous! Hmm. In ffa "各自为战" — likely each tank has its own team id. But to be safe, only skip if `b.team === self.team && b.botId !== self.botId`? No — if friendlyFire false, same-team bullets can't hurt us, so skipping is correct regardless, provided teams reflect actual damage rules. But if engine gives all ffa tanks the same `team` (e.g., 0) and friendlyFire=false means no damage between any... that would make ffa unplayable (no one can damage anyone). So ffa teams must differ. Actually friendlyFire false might mean "same model friendly fire" handled differently. I'll additionally skip only `b.owner === self.id` and rely on `team` check with condition `b.team === self.team && b.owner !== self.id` — if the engine assigns same team to all in ffa but still allows damage (friendlyFire false meaning no friendly fire *within same bot's tanks*), our skip would cause us to ignore all bullets → bad. Safer: don't skip by team at all; bullets from others can't be friendly-fire-damaging if friendlyFire false by definition, but if they can't damage us, dodging them is harmless (just slightly suboptimal). So remove team skip entirely. Yes — safer to dodge all visible bullets (except own). Let's do that.

But note bullets might include allies' bullets in team modes — dodging them is harmless. Good.

Also virtual bullets for enemies: `enemies` are all visible enemies (in ffa all others). Good.

`los` for crossfire uses 14px steps — might miss thin walls, fine.

Potential problem: `zone.radius` could be undefined; guard with `zone.radius || 200`. In candidate scoring I used `Math.max(cfg.zoneMin, zone.radius || 200)` for rad; and `dz > rad - cfg.tr`. Fine. In say condition `zone.radius - 60` → if undefined → NaN, comparison false, harmless.

Also `state.hill` scoring only in koth mode — fine.

Let me double check `stepBullet` reflection when `tn===G.ST` and `p.nb > p.maxB`: with maxB=1, first bounce nb=1 (allowed), second wall hit nb=2 > 1 → dead. Good.

Edge case: bullet that spawns inside a steel tile? Not possible.

`freeAt` uses `tile(G, cc*ts+ts/2, rr*ts+ts/2)` where cc or rr out of range → returns ST (OOB) → solid → AABB clamp to that cell's coordinates (which are outside arena) → circle check with x,y inside arena → distance ≥ pad typically → returns false only if near boundary. Good, prevents driving into boundary.

I think the code is solid. Let me verify no syntax errors like missing braces — I'll write the final answer carefully.

One more: `derive` uses `self.radius` — self exists. Fine.

`solveIntercept` detailed:
```js
function solveIntercept(self, e, cfg, guess) {
  const bs = cfg.bs, off = cfg.tr + 3, vx = e.vx || 0, vy = e.vy || 0;
  let ang = guess, res = null;
  for (let it = 0; it < 2; it++) {
    const mx = self.x + Math.cos(ang) * off, my = self.y + Math.sin(ang) * off;
    let t = hyp(e.x - mx, e.y - my) / bs, px = e.x, py = e.y;
    for (let i = 0; i < 3; i++) {
      px = e.x + vx * t; py = e.y + vy * t;
      const rx = px - mx, ry = py - my;
      const A = vx * vx + vy * vy - bs * bs, B = 2 * (rx * vx + ry * vy), C = rx * rx + ry * ry;
      let tt = t;
      if (Math.abs(A) > 1e-6) {
        const D = B * B - 4 * A * C;
        if (D >= 0) {
          const s = Math.sqrt(D), t1 = (-B - s) / (2 * A), t2 = (-B + s) / (2 * A);
          let bb = Infinity;
          if (t1 > 0) bb = t1;
          if (t2 > 0 && t2 < bb) bb = t2;
          if (bb < Infinity) tt = bb;
        }
      } else if (Math.abs(B) > 1e-6) tt = -C / B;
      t = clamp(tt, 0.001, cfg.leadCap);
    }
    px = e.x + vx * t; py = e.y + vy * t;
    ang = Math.atan2(py - my, px - mx);
    res = { t: t, px: px, py: py, angle: ang, mx: mx, my: my,
            dist: hyp(px - mx, py - my) };
  }
  return res;
}
```
Note: since A is negative (v < bs), t1 = (-B - s)/(2A) with 2A negative → positive root is (-B - s)/(2A) if... let's just take min of positive roots — our code does that. Good.

Alright, finalize. Also ensure `findBounce` uses `traceShot` which needs `t` object with `e`; targets have `e`. Good.

`verifyAim`:
```js
function verifyAim(G, cfg, self, angle, targets) {
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 520);
    if (traceShot(G, cfg, self, angle, t, d)) return true;
  }
  return false;
}
```

`findBounce`:
```js
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 18, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 500);
      const h = traceShot(G, cfg, self, ang, t, d);
      if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist };
    }
  }
  return best;
}
```

Bullet paths virtual bullet: `e.cooldown` check `<= 0.12`. If `cooldown` is actually total cooldown (0.82) not remaining, virtual bullets never added — harmless. Fine.

Now writing final response. Keep sections concise. Code block must be complete and standalone.

Let me double-check the say strings length ≤24:
- '全图视野，先算提前量再开炮' → 14 chars. OK.
- '缩圈逼近，回中心借钢墙' → 11. OK.
- '残血，拉距离找维修' → 9. OK.
- '卡位了，切向脱困' → 8. OK.

赛后发言: "全图视野省了侦查，我把胜负押在提前量与一次折射上：钢墙既是掩体，也是我的第二根炮管。各位总师，圈里见。" Fine, 1-2 sentences-ish (2 sentences).

战术笔记 content: concise memo with parameters, weights, verification questions.

Let me write the final answer.

## 完整回复

## 复盘与思考

首轮无实战数据，先列可核验假设：

- `vision=0` 全图视野，敌车与炮弹全可见 → 胜负由「提前量命中率」与「躲弹率」决定，而非视野博弈。
- `100/14=7.14` → 8 发击毁；`cooldown=0.82s`（rapid 后约 0.41s），理论最短击杀约 5.7s，故每发都不能浪费在砖墙（`brickMaxHp=3`，吸收炮弹）上。
- `360/105≈3.43`：200px 外的弹约 0.56s 到达，我方可横移约 58px，远大于碰撞半径 `18+3=21` → 横向规避窗口充足，躲弹应做成「按帧对齐的弹道采样 + 候选方向打分」，不是无脑后退。
- `bounces=1` + 十字要塞钢墙 → 单次折射有实战价值；`bulletLifeSec=5` → 射程 1800px 覆盖全图，无需为射程前压。
- `shrinking=true, zoneShrinkRate=6, zoneDamagePerSec=8`：出圈 10s 掉 80 血，圈心方向必须作硬约束。

未知（不编造）：zone 初始半径/圆心、敌方控制器风格、炮弹反弹是否与我 4px 子步模型一致、pickup 实际刷新位、底盘输入是否线性。上轮误判：无上轮，不虚构战绩。

放弃的备选与取舍：① 冲锋贴脸（题面无碰撞伤害，且把 0.56s 规避窗口压到 0.1s 内）；② 角点蹲守（缩圈 + 8 血/s 直接判死）；③ 每帧全图 BFS（504 格 × 动态子弹，16ms 超时下不划算）；④ `turretTurn` 手动积分（`aimAngle` 直接给目标角，6.5rad/s 快于 3.8rad/s 底盘）。用采样近似换实时性，用「只打已验证弹道」换命中率。

本轮押注：拦截解算 + 弹道追踪（含一次折射）+ 20 方向势场 + 圈心硬约束。验证指标：中弹数/伤血、发射数与实际命中、折射命中数、出圈帧数、卡墙帧数、名次与击杀。

## 战术笔记

```
R0 基线（rulesVersion 1, ffa, 2 局 4500 帧, 地图0 十字要塞 / 1 砖墙迷宫）
参数：bs360 ts105 cd0.82 dmg14 hp100 bounce1 tr18 br3 dt1/60
      turnC3.8 turnT6.5 bulletStep4 bulletLife5 mud0.55 boost1.45
      zoneShrink6 zoneDmg8 zoneMin55
自算：range1800 / 8发击毁 / dodgeR=32 / pad=20 / dodgeWin=0.30s
关键实现：拦截二次方程(3次迭代+2次炮口迭代)；stepBullet 含钢墙反弹与砖墙吸收；
      20方向×6采样(0.1s)势场，弹道按帧索引对齐；命中前用「炮塔本帧可达角」复核。
权重：弹道威胁46、出圈70+、贴脸(<120)22、目标LOS 4、道具10、平滑3+2、掩体1.2
下轮必验：① 实际中弹数 vs 预测（dodgeR 32 是否偏小/偏大）
       ② 折射弹是否真能命中（追踪模型与引擎反弹一致性）
       ③ 是否出现方向振荡或卡墙帧（stuck>20）
       ④ 出圈帧数、每局名次/击杀/剩余血量
       ⑤ rulesDelta 变化时 derive 与清路径是否生效
教训：不迷信直射；无直射时每6帧搜18角度一次折射并缓存8帧复核。
```

## 赛后发言

全图视野省了侦查，我把胜负押在提前量与一次折射上：钢墙既是掩体，也是我的第二根炮管。各位总师，圈里见。

```javascript
/* HY-4 独立控制器：拦截解算 + 弹道追踪(含折射) + 势场规避 */
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function norm(a) { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

/* 首帧/版本变化时按当帧实际值重算射程、提前量、避险与占点时机 */
function derive(state, self) {
  const r = state.rules || {}, c = state.constants || {}, m = state.modeConfig || {};
  const T = (state.arena && state.arena.tiles) || {};
  const bs = r.bulletSpeed || 360, tr = c.tankRadius || self.radius || 18;
  const br = c.bulletRadius || 3;
  return {
    ts: r.tankSpeed || 105, bs: bs, bl: c.bulletLifeSec || 5,
    range: bs * (c.bulletLifeSec || 5), leadCap: c.bulletLifeSec || 5,
    cd: r.cooldown || 0.82, dmg: r.damage || 14, hp: r.maxHp || 100,
    maxB: r.bounces != null ? r.bounces : 1,
    br: br, tr: tr, step: c.bulletStep || 4,
    turnC: c.chassisTurnRate || 3.8, turnT: c.turretTurnRate || 6.5,
    mud: m.mudSpeedScale != null ? m.mudSpeedScale : (c.mudSpeedScale || 0.55),
    boost: T.boostSpeedScale || 1.45,
    rapidScale: c.rapidCooldownScale || 0.5,
    pickupR: c.pickupRadius || 12,
    zoneDmg: m.zoneDamagePerSec != null ? m.zoneDamagePerSec : 8,
    zoneShrink: m.zoneShrinkRate != null ? m.zoneShrinkRate : 6,
    zoneMin: c.zoneMinRadius || 55,
    hillR: m.hillRadius || 92, hillWindow: m.hillShiftSec || 18,
    hillTarget: m.targetScore || 100, hillPps: m.kothPointsPerSec || 10,
    killHits: Math.ceil((r.maxHp || 100) / (r.damage || 14)),
    dodgeR: tr + br + 11, pad: tr + 2,
    dodgeWin: (tr + br + 11) / (r.tankSpeed || 105),
    ff: !!r.friendlyFire, shrinking: !!r.shrinking, mode: state.mode || 'ffa'
  };
}

function makeGrid(state, ST, BR, MU, BO) {
  const a = state.arena || {}, ts = a.tileSize || 40;
  return { ts: ts, cols: a.cols || 28, rows: a.rows || 18,
           grid: a.grid || [], ST: ST, BR: BR, MU: MU, BO: BO };
}
function tile(G, x, y) {
  const col = Math.floor(x / G.ts), row = Math.floor(y / G.ts);
  if (row < 0 || row >= G.rows || col < 0 || col >= G.cols) return G.ST;
  const gr = G.grid[row];
  return gr ? (gr[col] || 0) : 0;
}
function solid(G, t) { return t === G.ST || t === G.BR; }
function freeAt(G, x, y, pad) {
  const ts = G.ts;
  const c0 = Math.floor((x - pad) / ts), c1 = Math.floor((x + pad) / ts);
  const r0 = Math.floor((y - pad) / ts), r1 = Math.floor((y + pad) / ts);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    const t = tile(G, cc * ts + ts / 2, rr * ts + ts / 2);
    if (!solid(G, t)) continue;
    const nx = clamp(x, cc * ts, cc * ts + ts), ny = clamp(y, rr * ts, rr * ts + ts);
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < pad * pad) return false;
  }
  return true;
}
function speedAt(G, cfg, x, y) {
  const t = tile(G, x, y);
  if (t === G.MU) return cfg.ts * cfg.mud;
  if (t === G.BO) return cfg.ts * cfg.boost;
  return cfg.ts;
}
function los(G, x0, y0, x1, y1, step) {
  const d = hyp(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (step || 10)));
  for (let i = 1; i <= n; i++) {
    const q = i / n;
    if (solid(G, tile(G, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q))) return false;
  }
  return true;
}
/* 单帧推进一发炮弹：钢墙/边界反弹，砖墙吸收 */
function stepBullet(G, cfg, p, dt) {
  const v = hyp(p.vx, p.vy) || 1;
  const n = Math.max(1, Math.ceil(v * dt / Math.max(2, cfg.step)));
  for (let i = 0; i < n; i++) {
    const sx = p.vx * dt / n, sy = p.vy * dt / n;
    const nx = p.x + sx, ny = p.y + sy;
    const tn = tile(G, nx, ny);
    if (tn === G.BR) { p.alive = false; return; }
    if (tn === G.ST) {
      const sh = tile(G, nx, p.y) === G.ST, sv = tile(G, p.x, ny) === G.ST;
      if (sh && !sv) p.vx = -p.vx;
      else if (sv && !sh) p.vy = -p.vy;
      else { p.vx = -p.vx; p.vy = -p.vy; }
      p.nb++;
      if (p.nb > p.maxB) { p.alive = false; return; }
      continue;
    }
    p.x = nx; p.y = ny;
  }
}
/* 威胁弹道：按帧索引采样，含冷却完毕敌人的虚拟弹 */
function bulletPaths(G, cfg, self, enemies, bullets, K, dt) {
  const paths = [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const p = { x: b.x, y: b.y, vx: b.vx || 0, vy: b.vy || 0,
                nb: b.bounces || 0,
                maxB: b.maxBounces != null ? b.maxBounces : cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 1, dmg: b.damage || cfg.dmg });
  }
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.cooldown == null || e.cooldown > 0.12) continue;
    const d = hyp(e.x - self.x, e.y - self.y);
    if (d > 760 || !los(G, e.x, e.y, self.x, self.y, 10)) continue;
    const t = d / cfg.bs;
    const ang = Math.atan2(self.y + (self.vy || 0) * t - e.y,
                           self.x + (self.vx || 0) * t - e.x);
    const off = (e.radius || cfg.tr) + 3;
    const p = { x: e.x + Math.cos(ang) * off, y: e.y + Math.sin(ang) * off,
                vx: Math.cos(ang) * cfg.bs, vy: Math.sin(ang) * cfg.bs,
                nb: 0, maxB: cfg.maxB, alive: true };
    const pts = new Array(K + 1);
    for (let k = 0; k <= K; k++) {
      if (!p.alive) { pts[k] = null; continue; }
      pts[k] = { x: p.x, y: p.y };
      stepBullet(G, cfg, p, dt);
    }
    paths.push({ pts: pts, w: 0.5, dmg: cfg.dmg });
  }
  return paths;
}
/* 匀速目标拦截解算 */
function solveIntercept(self, e, cfg, guess) {
  const bs = cfg.bs, off = cfg.tr + 3, vx = e.vx || 0, vy = e.vy || 0;
  let ang = guess, res = null;
  for (let it = 0; it < 2; it++) {
    const mx = self.x + Math.cos(ang) * off, my = self.y + Math.sin(ang) * off;
    let t = hyp(e.x - mx, e.y - my) / bs, px = e.x, py = e.y;
    for (let i = 0; i < 3; i++) {
      px = e.x + vx * t; py = e.y + vy * t;
      const rx = px - mx, ry = py - my;
      const A = vx * vx + vy * vy - bs * bs, B = 2 * (rx * vx + ry * vy), C = rx * rx + ry * ry;
      let tt = t;
      if (Math.abs(A) > 1e-6) {
        const D = B * B - 4 * A * C;
        if (D >= 0) {
          const s = Math.sqrt(D), t1 = (-B - s) / (2 * A), t2 = (-B + s) / (2 * A);
          let bq = Infinity;
          if (t1 > 0) bq = t1;
          if (t2 > 0 && t2 < bq) bq = t2;
          if (bq < Infinity) tt = bq;
        }
      } else if (Math.abs(B) > 1e-6) tt = -C / B;
      t = clamp(tt, 0.001, cfg.leadCap);
    }
    px = e.x + vx * t; py = e.y + vy * t;
    ang = Math.atan2(py - my, px - mx);
    res = { t: t, px: px, py: py, angle: ang, mx: mx, my: my,
            dist: hyp(px - mx, py - my) };
  }
  return res;
}
/* 追踪一条射击弹道，允许折射；目标按飞行时间前推 */
function traceShot(G, cfg, self, angle, t, maxDist) {
  const off = cfg.tr + 3;
  const p = { x: self.x + Math.cos(angle) * off, y: self.y + Math.sin(angle) * off,
              vx: Math.cos(angle) * cfg.bs, vy: Math.sin(angle) * cfg.bs,
              nb: 0, maxB: cfg.maxB, alive: true };
  const hitR = (t.e && t.e.radius ? t.e.radius : cfg.tr) + cfg.br + 2;
  const sub = Math.max(2, cfg.step);
  const iter = Math.ceil(maxDist / sub) * 2 + 8;
  let travelled = 0;
  for (let i = 0; i < iter && p.alive; i++) {
    const bx = p.x, by = p.y;
    stepBullet(G, cfg, p, sub / cfg.bs);
    if (!p.alive) return null;
    travelled += hyp(p.x - bx, p.y - by);
    const flight = travelled / cfg.bs;
    const ex = t.e ? t.e.x + (t.e.vx || 0) * flight : t.px;
    const ey = t.e ? t.e.y + (t.e.vy || 0) * flight : t.py;
    if (hyp(p.x - ex, p.y - ey) <= hitR) return { dist: travelled, angle: angle };
    if (travelled > maxDist) return null;
  }
  return null;
}
function findBounce(G, cfg, self, targets) {
  if (!targets.length) return null;
  const N = 18, base = Math.atan2(targets[0].py - self.y, targets[0].px - self.x);
  let best = null;
  for (let i = 0; i < N; i++) {
    const ang = base + i * TAU / N;
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 500);
      const h = traceShot(G, cfg, self, ang, t, d);
      if (h && (!best || h.dist < best.dist)) best = { angle: ang, dist: h.dist };
    }
  }
  return best;
}
function verifyAim(G, cfg, self, angle, targets) {
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = Math.min(cfg.range, hyp(t.px - self.x, t.py - self.y) + 520);
    if (traceShot(G, cfg, self, angle, t, d)) return true;
  }
  return false;
}

function think(state, memory) {
  const self = state.self;
  if (!self) return { move: 0, turn: 0, fire: false };
  const c = state.constants || {}, a = state.arena || {};
  const T = a.tiles || {};
  const ST = T.steel != null ? T.steel : 1, BR = T.brick != null ? T.brick : 2;
  const MU = T.mud != null ? T.mud : 3, BO = T.boost != null ? T.boost : 4;
  const dt = c.dt || 1 / 60, tick = state.tick || 0;

  if (memory.__rv !== state.rulesVersion || !memory.cfg) {
    memory.__rv = state.rulesVersion;
    memory.cfg = derive(state, self);
    memory.path = null; memory.bounce = null; memory.gridSig = null;
  }
  const cfg = memory.cfg;
  const G = makeGrid(state, ST, BR, MU, BO);
  const enemies = (state.enemies || []).filter(function (e) { return e.hp > 0; });
  const bullets = state.bullets || [], pickups = state.pickups || [], zone = state.zone;
  const tur = self.turretAngle != null ? self.turretAngle : (self.angle || 0);
  const ca = self.angle || 0;

  if (memory.lx != null) {
    const mv = hyp(self.x - memory.lx, self.y - memory.ly);
    memory.stuck = mv < 0.4 ? (memory.stuck || 0) + 1 : 0;
  }
  memory.lx = self.x; memory.ly = self.y;

  const targets = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const t = solveIntercept(self, e, cfg, Math.atan2(e.y - self.y, e.x - self.x));
    t.e = e;
    targets.push(t);
  }

  /* 主目标：只承认已验证的直射弹道 */
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const d = hyp(t.px - t.mx, t.py - t.my);
    const hit = traceShot(G, cfg, self, t.angle, t, Math.min(cfg.range, d + 90));
    const sc = (hit ? 30 : 0)
      + 8 * (1 - clamp((t.e.hp || 0) / (t.e.maxHp || cfg.hp), 0, 1))
      + 6 * (1 - clamp(d / 800, 0, 1))
      + 3 * (1 - clamp(Math.abs(norm(t.angle - tur)) / Math.PI, 0, 1))
      + 3 * (1 - clamp(t.t / cfg.leadCap, 0, 1));
    if (sc > bestScore) { bestScore = sc; best = { t: t, hit: hit }; }
  }

  /* 无直射时搜索一次折射，限流并缓存 */
  let bounce = null;
  if (cfg.maxB >= 1) {
    const ready = (self.cooldown == null || self.cooldown <= 0.3);
    if ((!best || !best.hit) && ready && tick - (memory.bounceTick || -99) >= 6) {
      const order = targets.slice().sort(function (p, q) { return p.dist - q.dist; }).slice(0, 2);
      const b = findBounce(G, cfg, self, order);
      memory.bounceTick = tick;
      memory.bounce = b ? { angle: b.angle, tick: tick } : null;
    }
    if (memory.bounce && tick - memory.bounce.tick <= 8) {
      const ang = memory.bounce.angle;
      if (verifyAim(G, cfg, self, ang, targets)) bounce = { angle: ang };
    }
  }

  let aimAngle = best ? best.t.angle : tur;
  if ((!best || !best.hit) && bounce) aimAngle = bounce.angle;
  const shotOK = !!((best && best.hit) || bounce);

  /* 炮塔本帧实际可达角复核后才开火，避免转向残差打空 */
  let fire = false;
  if (shotOK && (self.cooldown == null || self.cooldown <= 0.02)) {
    const mt = cfg.turnT * dt + 1e-6;
    const actual = tur + clamp(norm(aimAngle - tur), -mt, mt);
    fire = verifyAim(G, cfg, self, actual, targets);
  }

  const K = Math.min(72, Math.ceil(1.0 / dt));
  const paths = bulletPaths(G, cfg, self, enemies, bullets, K, dt);

  let bp = null, bpScore = 0;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    let w = 0;
    if (p.type === 'heal') w = self.hp < cfg.hp * 0.65 ? 1.5 : (self.hp < cfg.hp ? 0.7 : 0.15);
    else if (p.type === 'shield') w = self.shield > 0 ? 0.25 : 1.3;
    else if (p.type === 'rapid') w = self.rapid > 0 ? 0.3 : 1.1;
    else w = 0.6;
    const d = hyp(p.x - self.x, p.y - self.y);
    if (d > 520) w *= 0.3;
    if (zone && zone.active && hyp(p.x - zone.x, p.y - zone.y) > zone.radius - 20) w *= 0.25;
    const s = w / (1 + d / 260);
    if (s > bpScore) { bpScore = s; bp = { x: p.x, y: p.y, w: w }; }
  }

  /* 20 方向势场打分 */
  const N = 20, S = 6, GAP = 6;
  let bestDir = null, bestVal = -Infinity;
  const jitter = ((tick * 37) % 13) * 0.004;
  for (let i = 0; i < N; i++) {
    const ang = i * TAU / N + jitter;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let x = self.x, y = self.y, valid = true, score = 0, zonePen = 0;
    for (let j = 1; j <= S; j++) {
      for (let q = 0; q < GAP; q++) {
        const sp = speedAt(G, cfg, x, y);
        x += dx * sp * dt; y += dy * sp * dt;
      }
      if (!freeAt(G, x, y, cfg.pad)) { valid = false; break; }
      const k = Math.min(K, j * GAP);
      for (let m = 0; m < paths.length; m++) {
        const p = paths[m], pt = p.pts[k];
        if (!pt) continue;
        const d = hyp(x - pt.x, y - pt.y), R = cfg.dodgeR;
        if (d < R) score -= p.w * 46 * (1 - d / R) * (1.25 - 0.1 * j) * (p.dmg / cfg.dmg);
        else if (d < 2 * R) score -= p.w * 5 * (1 - d / (2 * R));
      }
      if (zone && zone.active) {
        const dz = hyp(x - zone.x, y - zone.y), rad = Math.max(cfg.zoneMin, zone.radius || 200);
        let pen = dz > rad - cfg.tr ? 70 + Math.min(60, (dz - rad) * 0.8) : 10 * Math.pow(dz / rad, 3);
        pen *= cfg.zoneDmg / 8;
        if (pen > zonePen) zonePen = pen;
      }
    }
    if (!valid) continue;
    score -= zonePen;
    let dmin = Infinity, cross = 0;
    for (let m = 0; m < enemies.length; m++) {
      const e = enemies[m], d = hyp(x - e.x, y - e.y);
      if (d < dmin) dmin = d;
      if (d < 620 && los(G, e.x, e.y, x, y, 14)) cross++;
    }
    if (dmin < Infinity) {
      score += 6 * (1 - clamp(Math.abs(dmin - 320) / 320, 0, 1));
      if (dmin < 120) score -= 22 * (120 - dmin) / 120;
      score -= 2.5 * Math.max(0, cross - 1);
    }
    if (best && best.t) score += los(G, x, y, best.t.px, best.t.py, 14) ? 4 : -1.5;
    if (bp) score += bp.w * 10 * (1 - clamp(hyp(x - bp.x, y - bp.y) / 420, 0, 1));
    if (cfg.mode === 'koth' && state.hill && state.hill.active) {
      const dh = hyp(x - state.hill.x, y - state.hill.y);
      score += 9 * (1 - clamp(dh / 320, 0, 1)) + (dh < cfg.hillR ? 6 : 0);
    }
    let cover = 0;
    if (tile(G, x + 50, y) === G.ST) cover++;
    if (tile(G, x - 50, y) === G.ST) cover++;
    if (tile(G, x, y + 50) === G.ST) cover++;
    if (tile(G, x, y - 50) === G.ST) cover++;
    score += 1.2 * cover;
    score += 3 * Math.cos(ang - ca) + 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
    score += 3 * (speedAt(G, cfg, self.x + dx * 30, self.y + dy * 30) / cfg.ts - 1);
    if (memory.stuck > 20) score -= 4 * Math.cos(ang - ca);
    if (score > bestVal) { bestVal = score; bestDir = ang; }
  }

  /* 脱困：全方向被挡时缩短视界找缝 */
  if (bestDir == null) {
    let bv = -Infinity;
    const dd = [22, 44, 66];
    for (let i = 0; i < N; i++) {
      const ang = i * TAU / N + jitter;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      let sc = 0;
      for (let j = 0; j < dd.length; j++) {
        if (freeAt(G, self.x + dx * dd[j], self.y + dy * dd[j], cfg.pad)) sc += dd[j] / 22;
        else break;
      }
      sc += 2 * Math.cos(ang - (memory.lastDir != null ? memory.lastDir : ca));
      if (sc > bv) { bv = sc; bestDir = ang; }
    }
  }
  if (bestDir == null) bestDir = ca;
  memory.lastDir = bestDir;

  const diff = norm(bestDir - ca);
  const move = clamp(Math.cos(diff) * 1.25, -1, 1);
  const turn = clamp(diff / Math.max(0.12, cfg.turnC * dt * 1.5), -1, 1);

  let say;
  if (tick - (memory.lastSay == null ? -1000 : memory.lastSay) > 200) {
    let msg = null;
    if (tick < 3) msg = '全图视野，先算提前量再开炮';
    else if (zone && zone.active && hyp(self.x - zone.x, self.y - zone.y) > zone.radius - 60) msg = '缩圈逼近，回中心借钢墙';
    else if (self.hp < 35) msg = '残血，拉距离找维修';
    else if (memory.stuck > 20) msg = '卡位了，切向脱困';
    if (msg) { say = msg; memory.lastSay = tick; }
  }
  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```