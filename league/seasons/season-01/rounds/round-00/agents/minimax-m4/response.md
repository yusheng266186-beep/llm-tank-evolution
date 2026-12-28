## RAW COT 原始思考链

This is round 0 — no prior script, no battle data. I need to write a complete controller from scratch.

Let me design carefully but efficiently. Key facts:
- FFA, 13 tanks, 4 matches, maps: 十字要塞, 砖墙迷宫, 空旷狙击场, 四象限据点
- zone center (560,360), shrink 6px/s from frame 0, min 55px; radius starts 665.7, at 4500 frames (75s) radius = 665.7 - 450 = 215.7. So zone covers most of map initially. Arena 1120x720, corners at distance sqrt(560²+360²)=666 — so initial zone just covers corners.
- Zone damage 8/s outside.
- Tank speed 105 px/s, bullet 360 px/s, cooldown 0.82s, damage 14, 1 bounce.
- 3 pickups at frame 0: heal (560,360), shield (220,360), rapid (900,360). Then 1 every 7s random.
- Brick walls: hp 3, absorb bullets.
- Shield blocks one hit. Rapid halves cooldown for 8s.

Controller design:

Core components:
1. Navigation: grid-based A* on 28x18 tiles (40px). Tanks radius 18, tile 40 → tank needs clear path. Use tile centers with clearance check: a tile is passable if not steel/brick. Path through tile centers, 4- or 8-connected with corner cutting forbidden. Then steer toward next waypoint.

2. Zone awareness: stay inside zone radius with margin. Target radius = zone.radius - 40ish. Since zone shrinks to 215.7 at end, we need to keep moving inward.

3. Target selection: nearest/lowest HP enemy, prefer ones in line of fire.

4. Aiming: lead prediction. Bullet speed 360, enemy speed up to 105. Solve intercept: iterate.

5. Line of fire: raycast through grid from muzzle to predicted target point; check steel (blocks, but reflects — can use bounce shots, optional), brick (absorbs, damages wall — could shoot through brick to break it, 3 hits). Simplest: fire only if line clear of solid tiles (steel or brick), or if brick count along ray is small and target close. Let me implement: count bricks in path; if steel present → no direct fire (maybe try 1-bounce bank shot, keep it simple: skip, or implement a simple reflection attempt for steel walls). Ricochet bonus damage is 0 in this mode, so bounce shots give no bonus; only utility. Skip bounce shots to save time? Actually in 砖墙迷宫 with lots of brick, direct shots are easy. In 空旷狙击场 open → direct shots. Let me skip bounce shots for robustness, maybe add a simple one if time permits. I'll keep it out — 13 tanks, chaos, direct fire is enough.

6. Dodge: detect incoming bullets not owned by self, predict whether they'll pass within radius+margin of my position within ~0.6s; if so, add perpendicular dodge to movement. This is valuable: 14 dmg per hit, 13 tanks.

7. Movement strategy: FFA last-survivor wins. Being aggressive in 13-tank FFA is risky. But scoring: N-k points, kills +1. Best is survive long + get kills. Approach: mid-range kiting. Keep distance ~250-320 px from nearest enemy when possible, use zone center, grab pickups when safe, prefer shield and heal.

Actually a robust FFA strategy: "third-party" — shoot at enemies already engaged / low HP. Target scoring: score = (100-hp)*w - distance*w2 + inZone bonus + line-of-fire bonus. Fire at best.

Movement: stay near zone center region, orbit; approach pickups that are inside zone; retreat from zone edge; keep distance from the closest enemy (don't be closest to many).

Let me write concrete code.

```js
function think(state, memory) {
  const t0 = ... // no timing available; keep cheap
}
```

Grid handling: state.arena.grid[row][col]. Values: 0 empty, 1 steel, 2 brick, 3 mud, 4 boost. durability[row][col] for brick remaining hp. Bricks disappear when 0 → grid updates presumably (grid becomes 0). I'll treat grid as source of truth, use durability for whether brick will break.

Build helper each frame: passable(r,c) = grid[r][c] !== 1 && grid[r][c] !== 2. Mud passable with cost.

A*: 28*18 = 504 nodes, trivial. Do it every N frames (e.g., every 10 frames or when goal changes) to stay within 16ms. Actually 504 nodes A* each frame is fine, but let's throttle to every 6 frames and store path in memory.

Clearance: tank radius 18, tile 40. A tank centered in a tile with all 4 neighbors solid still fits (18 < 20). Diagonal movement between two diagonal tiles: path from center to center passes exactly through the corner point of the 4 tiles — with radius 18, we'd clip. So disallow diagonal moves unless both orthogonal neighbors passable. Standard.

Also avoid walls adjacency issues: moving along tile centers keeps 20px clearance from tile edges, tank radius 18 → 2px margin. Good.

If tank is off-center (e.g., pushed), steering toward waypoint may scrape walls. Add wall-avoid steering: sample short-range feelers. Keep simple: path following + stuck detection (if position barely changes over 20 frames while move!=0, then reverse for 15 frames and repath).

Line of sight / bullet raycast: step along ray with step 4px (bulletStep) up to range (bulletLife 5s * 360 = 1800px, but effective range say 700). Check tile at point: if solid (1 or 2) → blocked. Return {clear, brickCount, steelHit, dist}.

Better raycast with actual bullet radius 3? Bullet collision presumably uses bullet radius against tiles. Use a slightly conservative check: test the ray with two parallel offsets ±4px? Simpler: step 3px, check tile at point and also tile at point ± perpendicular*3. I'll do a single ray with 3px step plus a "fat" check for 2 parallel rays. Cheap enough.

Aim lead:
```
function solveIntercept(sx,sy,tx,ty,tvx,tvy,bs) {
  // iterative
  let t = dist/bs;
  for 5 iters: px = tx+tvx*t, py=ty+tvy*t; t = hypot(px-sx,py-sy)/bs;
  return {x:px,y:py,t};
}
```
Enemy velocity: vx, vy fields given. Good.

Turret: aimAngle direct set (world angle) — the engine presumably handles turret turn rate limit? The spec says aimAngle is turret world angle, or turretTurn. If aimAngle is set directly, engine likely clamps by turretTurnRate. I'll output aimAngle = desired. Also compute whether turret is aligned: use self.turretAngle vs desired; fire only if |diff| < 0.06 rad (and cooldown 0). Since I don't know if engine snaps, check with current turretAngle from state.

Fire decision:
- cooldown: self.cooldown <= 0.
- aligned.
- ray clear (no steel/brick before reaching target point + small margin).
- Target not shielded? Shield blocks one hit; still worth shooting sometimes, but prefer unshielded. Add penalty in scoring rather than blocking.
- Don't shoot through allies (friendlyFire false anyway; bullets presumably pass or get absorbed? friendlyFire false → bullet doesn't damage allies; might pass through). Ignore.
- Also: don't fire if a bullet would hit me? Can't (no self damage).
- Brick clearing: if ray to target has ≤2 bricks and target is close and target hp high... risky waste. Allow firing at bricks only when blocked and enemy is behind within 200px? Keep: if blocked only by bricks and total durability along ray ≤ 2 and target within 300px → fire (wall-breaking). Hmm, walls block LOS both ways. Modest benefit; include with strict conditions.

Target selection score:
```
for each enemy e:
  d = dist
  los = clearLine(self, e pos predicted)
  s = -d*0.6 + (100-e.hp)*1.2 + (los?200:0) - (e.shield>0?60:0) + (e in zone? 40:0) - (targeting me? 30:0)
  also low hp bonus: if e.hp <= 28 (2 hits) +120
```
Pick max. Keep hysteresis: memory.targetId, bonus +40 for current target to avoid flip-flopping.

Movement goal selection:
Priority:
1. If outside safe radius (dist to zone center > zone.radius - margin(=35 + radius)) → goal = point toward center (a point inside zone at radius*0.6 along the line to center, snapped to a passable tile).
2. Else if a pickup exists inside zone (dist from zone center < zone.radius - 20) and reasonably close and not much closer to an enemy than to me → goal = pickup. Prioritize shield > heal (if hp<70) > rapid.
3. Else combat position: pick a tile (from a candidate ring around zone center) maximizing: inside zone comfortably, distance from nearest enemy near preferred range (260), has LOS to target, near cover? Let's simplify: evaluate a set of candidate points (tile centers within zone radius - 40, sampled every other tile, limit count), score:
   score = -|dist to nearest enemy - prefRange|*1.0 - dist from me*0.35 + (has LOS to target ? 60 : 0) - (number of enemies within 200)*40 - mudPenalty
   Choose best, hysteresis bonus for current goal.

prefRange: adapt. In open map (狙击场) prefer 300; in maze, close fights inevitable. Use 260 default. Maybe if my hp low → prefer farther (340) and avoid LOS. If hp high and target low → close in to 180.

Also strafing: constant movement makes me harder to hit. Even while holding position, add small orbit: rather than stopping at goal, once within 30px of goal, pick a new nearby goal (re-evaluate every ~0.5s) — juking. Dodging bullets overrides.

Dodge: for each bullet not mine:
- relative: bullet velocity b, my pos p. Compute time of closest approach: t = -( (p - bpos)·bv ) / |bv|². If t<0 or t>0.8 → skip. closest point distance d. If d < radius + bulletRadius + 10 → threat. Compute perpendicular direction away from the bullet line (side = sign of cross), add dodge vector weight strong.
- Combine: desired move direction = normalize(goalDir*1.0 + dodge*1.5). If goal is near (dist<40) and no dodge, keep moving along tangent/orbit.

Chassis control: The tank moves along its heading (angle) — move is forward/backward, turn rotates chassis. So to move in direction D: compute angle diff between heading and D; if |diff| < ~1.2 rad (≈70°) go forward with turn proportional; else reverse (move negative, aim at D+π). Turn = clamp(diff*2.5, -1, 1).

Wall safety for direct steering: if moving straight toward a waypoint within a tile corridor, fine. For dodge vectors into walls, could get stuck — path following with A* handles goal; dodge just perturbs.

Better: instead of raw direction blending, compute path to goal via A*, follow waypoints. If dodging and threat is serious, we can re-evaluate goal candidates that move away from the bullet. Simpler: blend direction; stuck detection handles failure.

Stuck detection: track position every 30 frames; if moved < 12px and we were trying to move (|move|>0.3) → stuck counter; on stuck, set memory.escapeUntil = tick + 25, escape mode: reverse with random-ish turn, and force repath to a random passable neighbor tile.

Zone: shrink 6px/s. Keep goal inside radius - 50. Also hard override: if my dist from center > zone.radius - 25 → goal center-ish. Being outside costs 8/s, vs a bullet hit 14 — worth avoiding.

Also late game: zone radius 215 at end, 13 tanks → forced brawl. Fine.

Pickup spawn every 7s at random location — presumably within arena; may be outside zone later. Only chase if inside safe radius.

Fire also when target is behind brick with low total durability. Let's implement raycast returning list of solid tiles hit (up to first steel). Condition: no steel hit before reaching target distance + 10; bricks count ≤ 2 and sum durability ≤ 3 and dist < 260 → allowed (breaking).

Also consider: enemies' shields: 1 block. Fine.

Don't fire at enemies out of range: bullet life 5s*360 = 1800px, but effective: only fire if dist < 620 (lead error grows). Also prefer not wasting when target is far and moving fast? Keep 600.

Additionally: "rapid" pickup halves cooldown — good. "heal" 40% max hp.

Hysteresis on fire: require aim alignment < 0.05 rad.

Enemy bullets from enemies targeting others may still hit me — dodge covers.

Also consider moving to break LOS when hp low? Skip.

Let me also add: prefer targets that are outside zone (they're taking damage) — bonus.

Let me write the A* implementation compactly.

```js
function passable(grid, r, c, rows, cols) { if (r<0||c<0||r>=rows||c>=cols) return false; const v = grid[r][c]; return v!==1 && v!==2; }
```

A* with 8-neighbors, no corner cutting. Cost: 1 or 1.414, plus mud cost ×1.6 (mud slows 0.55), boost cost ×0.8. Heuristic octile.

Path smoothing: skip waypoints while direct walkable line (fat raycast at chassis radius) — implement `walkable(x0,y0,x1,y1)` sampling along the segment checking that a circle of radius 17 at sample points doesn't overlap solid tiles. Then follow: from current position, find the furthest path node (up to index+4) that is walkable directly, steer to it. This gives smooth motion.

circleFree(x,y,rad): check the tiles overlapped by the circle's bounding box corners: for each tile in [floor((x-rad)/40)..floor((x+rad)/40)] etc, if solid → check distance from point to tile rect < rad → blocked.

Implement:
```js
function circleFree(arena, x, y, rad) {
  const ts = arena.tileSize;
  const c0 = Math.floor((x-rad)/ts), c1 = Math.floor((x+rad)/ts);
  const r0 = Math.floor((y-rad)/ts), r1 = Math.floor((y+rad)/ts);
  for (r...) for (c...) { if solid(r,c) { nearest point on rect: nx = clamp(x, c*ts, c*ts+ts), ny = clamp(y, r*ts, r*ts+ts); dx=x-nx, dy=y-ny; if (dx*dx+dy*dy < rad*rad) return false; } }
  return true;
}
```
Also arena bounds: treat outside as solid (c<0 etc.) — include bounds check by clamping indices and treating out-of-range as solid via rect with negative coords. Simplest: iterate range and treat r/c out of bounds as solid.

walkable(x0,y0,x1,y1): step 8px, circleFree(…, 17.5).

Unstick: if my current position is not circleFree with 17.5 (e.g., pushed against wall), path following may fail; then steer toward nearest passable tile center.

Now let me define the goal-to-tile mapping: goal point → tile (clamped), if not passable, find nearest passable tile via BFS ring search.

Path cache: memory.path = array of {x,y}, memory.pathGoal = {tx,ty}, memory.pathTick. Recompute if goal tile changed or tick - pathTick > 20.

Time budget 16ms: A* on 504 nodes with arrays — fine. Candidate evaluation for combat position: let's limit to ~40 candidates with LOS checks only for top few. Raycast cost: ~600px/3 = 200 samples × few → fine.

Let me limit candidate evaluation frequency: every 12 frames (0.2s), store goal.

Candidate generation: sample tile centers within zone safe radius, step 2 in tile indices (so ≤ ~14*9=126 candidates... 28/2=14, 18/2=9 → 126). For each compute score cheaply (distance to nearest enemy requires enemy loop 12 → 1512 ops, fine). LOS check only for the best 3.

Score components for candidate p:
- zone: dz = dist(p, zone center). If dz > zone.radius - 45 → skip (invalid).
- nearest enemy distance de (min over enemies of dist(p,e)); if de < 150 → penalty (de-150)*1.5.
- prefRange term: -|de - pref|*0.8
- crowd: sum over enemies of max(0, 260 - dist)*0.3 → avoid clusters.
- travel: -dist(self,p)*0.3
- LOS to target: +50 if clear (computed later for top candidates)
- mud penalty: -25 if tile is mud
- if hp < 45: prefer candidates without LOS to target (cover): -50 if LOS.
- keep current goal bonus +25.

Also avoid standing still in open: fine.

Pickups: score-based; if pickup within zone safe and dist(self,pickup) < 400 and no enemy closer than me by 60px → go. Priority: shield (if shield==0), heal (if hp<=65), rapid.

Also: consider fighting while moving — turret independent. Good.

Now firing while bricks between: also allow shooting brick to open path? No.

Bank shots: skip. Mention in notes as a possible improvement.

Additional: aim at predicted position; also verify ray clear to predicted point; if not clear but clear to current pos, fire at current pos? Use: try predicted; if blocked, try current position; if that's clear and target is slow/close, fire.

Say: occasional taunt, max 24 chars, only at match start maybe. Keep a couple of messages: at tick 0 say something. e.g. "M4 出场，先清场再缩圈" — 24 char limit. Let's use short: "M4上线，先抢护盾" . Keep it minimal: say at start of each match and maybe on kill. Keep simple: on match start and on kill.

Now zone danger for dodge vs zone: if dodging would push me out of zone, prefer... ignore; zone handled by goal.

Let me also handle "allies" — FFA, ignore allies except not shooting them (friendlyFire false anyway).

Write code.

```js
const C = { ... } // use state.constants / rules at runtime
```

Code structure:

```js
function think(state, memory) {
  const A = state.arena, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants;
  const tick = state.tick;
  ...
  return { move, turn, aimAngle, fire, say };
}
```

Memory init: if (!memory.init || memory.matchIndex !== state.scenario.matchIndex) reset. Also on rulesVersion change: clear path/goal. Note memory resets each match per spec ("memory 每辆车独享，每局重置") — but handle defensively.

Let me write helper functions inside think (closure over state) for speed and simplicity — no external deps needed, all in one function. That's fine.

Details:

```js
const solid = (r,c) => { if (r<0||c<0||r>=rows||c>=cols) return true; const v=grid[r][c]; return v===1||v===2; };
const tileAt = (x,y) => { const c=Math.floor(x/ts), r=Math.floor(y/ts); if (r<0||c<0||r>=rows||c>=cols) return 1; return grid[r][c]; };
```

Ray for bullets:
```js
function raySolid(x0,y0,ang,maxD) {
  // returns {hit:bool, d, kind, bricks:[{r,c}], steelD}
  const dx=Math.cos(ang), dy=Math.sin(ang);
  let bricks=[], steelD=-1;
  const step=4;
  for (let d=6; d<=maxD; d+=step) {
    const x=x0+dx*d, y=y0+dy*d;
    const c=Math.floor(x/ts), r=Math.floor(y/ts);
    if (r<0||c<0||r>=rows||c>=cols) return {steel:true,d, bricks, steelD:d};
    const v=grid[r][c];
    if (v===1) return {steel:true,d,bricks,steelD:d};
    if (v===2) { if(!bricks.some(b=>b.r===r&&b.c===c)) bricks.push({r,c}); }
  }
  return {steel:false,d:maxD,bricks,steelD:-1};
}
```
Use fat check? Add second parallel ray offset by ±3.5 perpendicular to approximate bullet radius; if either hits steel before target → blocked. I'll do a function `fireClear(x0,y0,ang,dist)` that checks 3 rays (center, ±3.5) for steel before dist and collects bricks from center ray. Cost 3×.

Note: bullets originate at turret muzzle; muzzle position = center + dir*(radius + muzzleInset)? Use center + dir*19.

Actually the ray should start from the tank center to avoid tunneling through an adjacent wall if the turret pokes into a wall. Start from center with d from 0. But if I'm hugging a wall and aim through it... starting at center is correct (bullet spawns at center+radius? unclear). Use center start, d from 10.

Enemy body blocks: a bullet may hit another enemy first — fine.

A*:

```js
const N = rows*cols;
const g = new Float32Array(N), f = ..., came = new Int16Array(N), closed = new Uint8Array(N);
function astar(sr,sc,gr,gc) { ... }
```
Reuse arrays stored in memory to avoid alloc: allocate once in memory.

Neighbors: dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],...]; diagonal allowed only if both orthogonal passable.

Tile cost multiplier: mud 1.7, boost 0.75, else 1.

If start tile solid (shouldn't be, tank inside wall? impossible) → treat as passable for start.

If goal tile not passable → nearest passable search.

Now, waypoint following:

```js
function steerTo(tx,ty) → returns {dx,dy} direction
```
Path following: path = list of tile centers from start to goal. Skip first node (current tile). Then find furthest index i in [1, min(len-1, 6)] with walkable(me → node i) and steer to that. If none walkable (even node 1), steer to node 1 anyway.

Direction blending with dodge:
```
let vx = dirx, vy = diry;
add dodge: vx += dodgeX*1.6; vy += dodgeY*1.6;
normalize → target heading
```
If no path (goal = my position) → dir = 0; then dodge only, or small orbit drift.

Chassis:
```js
const want = Math.atan2(vy, vx);
let diff = wrap(want - me.angle);
let move, turn;
if (Math.abs(diff) <= 1.75) { move = Math.cos(diff) > 0.15 ? 1 : 0.4; turn = clamp(diff*3, -1, 1); }
else { const d2 = wrap(want + Math.PI - me.angle); move = -1; turn = clamp(d2*3,-1,1); }
```
Using forward when diff up to ~100° (1.75 rad) with reduced speed. Also scale move by cos to avoid wall scraping: move = max(0.35, cos(diff)).

Stuck detection: every 20 ticks compare position; if displacement < 8 and |move|>0.5 → memory.stuck++ ; if stuck>=1 → escape for 24 ticks: move=-1 (or +1 alternately), turn = memory.escapeTurn; clear path; also force goal re-eval.

Also if in escape, don't fire? Fire still fine (turret independent).

Threat dodge:
```js
for (const b of state.bullets) {
  if (b.owner === me.id) continue;
  const bvx=b.vx, bvy=b.vy; const sp2=bvx*bvx+bvy*bvy; if (sp2<1) continue;
  const rx = me.x-b.x, ry = me.y-b.y;
  const t = (rx*bvx + ry*bvy)/sp2;
  if (t < 0 || t > 0.9) continue;
  const cx = b.x + bvx*t - me.x, cy = b.y + bvy*t - me.y;
  const d = Math.hypot(cx,cy);
  const danger = me.radius + 3 + 9;
  if (d < danger) {
    // perpendicular away from line
    let px, py;
    if (d > 0.5) { px = -cx/d; py = -cy/d; } else { px = -bvy/Math.sqrt(sp2); py = bvx/Math.sqrt(sp2); }
    const w = (danger - d)/danger + 0.4;
    dodgeX += px*w; dodgeY += py*w; threatened = true;
  }
}
```
Also consider bullets after 1 bounce: velocity already reflects. Fine.

Also avoid moving *into* a bullet path: this handles it since we move perpendicular away from closest point.

Edge: wall behind me prevents dodge; then dodging pushes into wall → no movement. Could choose opposite side if wall. Keep: if candidate dodge direction leads into wall (circleFree at me + dir*30), flip sign of the perpendicular. Implement: for each threat, test free = circleFree(me.x+px*26, me.y+py*26, 17) ; if !free try opposite (-px,-py); if that free use it.

Also dodge should prefer side that stays inside zone; minor.

Now goal selection details.

```js
const zc = zone.active ? {x:zone.x,y:zone.y,r:zone.radius} : {x:560,y:360,r:9999};
const dZone = Math.hypot(me.x-zc.x, me.y-zc.y);
const safeR = Math.max(20, zc.r - 55);
```

Zone shrink prediction: radius shrinks 6px/s; time to reach me: (dZone - safeR)/6. If dZone > safeR → urgent; goal = point along line to center at distance min(dZone*0.5, safeR*0.6), or if dZone > zc.r (outside) → goal = center-ish.

If safeR small (late game, r=215 → safeR=160), fine.

Pickup chase:
```js
let bestPick=null, bestPs=-1e9;
for (const p of state.pickups) {
  const dp = Math.hypot(p.x-me.x, p.y-me.y);
  const dz = Math.hypot(p.x-zc.x,p.y-zc.y);
  if (dz > zc.r - 25) continue;
  let val = p.type==='shield' ? (me.shield>0?20:120) : p.type==='heal' ? (me.hp<50?140: me.hp<80?80:15) : (me.rapid>0?15:70);
  val -= dp*0.45;
  // enemies closer?
  let nearer=false; for (e of enemies) if (dist(e,p) < dp - 40) nearer=true;
  if (nearer) val -= 90;
  if (val > bestPs) ...
}
if (bestPick && bestPs > 10) goal = bestPick pos
```

Combat position when no pickup and inside zone.

Also if dZone is near the edge but no enemies... the combat candidates already restrict to inside safeR.

Also: if my hp is very low (<30) and enemies near, prefer cover (no LOS to nearest enemy). Include in scoring: if hp<40 → +40 for candidates with no LOS to nearest 2 enemies.

LOS check cost: candidates 126 × enemies 12 = too many raycasts. Instead: LOS only from the top 4 candidates to the current target (and to nearest enemy if hp low). Fine.

Pref range: base 250. If me.hp > 70 and target.hp < 50 → 190 (press). If me.hp < 40 → 330. Open map (mapIndex 2) → +60.

Now fire logic:

```js
let fire = false;
const tgt = chosen target;
if (tgt) {
  const sol = intercept(...);
  aim = atan2
  // alignment
  const diff = wrap(aim - me.turretAngle);
  aimAngle = aim;
  aligned = Math.abs(diff) < 0.07;
  ready = me.cooldown <= 0.0;   // cooldown field semantics: remaining seconds?
  if (ready && aligned) {
    const dist = Math.hypot(sol.x-mx, sol.y-my);
    if (dist < 640) {
      const ok = shotClear(mx,my,aim,dist);
      if (ok) fire = true;
      else { try current pos aim }
      else if bricks ok condition → fire
    }
  }
}
```
If no target or no shot, aim turret at target anyway (tracking) — good to keep tracking even when cooldown not ready.

When blocked, aim at target still; fire only when clear. Also: if blocked by a single brick with durability 1 and target close → fire to break. Condition: bricks.length<=2 && sumDur<=3 && dist<300 && me.hp>30.

Actually careful: durability from A.durability[r][c].

Also don't fire if an ally... FFA no allies. Skip.

Also avoid firing when a target is behind steel entirely — done.

Shield consideration: if target.shield>0, shot will be absorbed; still fire if no better option (score penalty handles).

Now: also worth adding "suppress when target outside zone"? nah.

Kills: nothing special.

Say: on match start (tick===0 or first frame) → say something ≤24 chars. On kill increase → say taunt. Let's keep: start: "M4入场：先拿护盾，再清场" count chars: M4入场：先拿护盾，再清场 → about 14 chars fine. On kill: "一发入魂" etc. Keep it simple with 2-3 lines.

Now let me also handle rulesVersion change: memory.rulesVersion !== state.rulesVersion → clear path/goal/target.

Also read speeds from rules: tankSpeed, bulletSpeed, cooldown; mud scale from arena.tiles.mudSpeedScale.

Let me write final code carefully.

```js
function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, K = state.constants, rules = state.rules;
  const tick = state.tick;
  const dt = K.dt;
  const BS = rules.bulletSpeed, TS = rules.tankSpeed;
  const R = me.radius;

  if (!memory.init || memory.mid !== state.scenario.matchIndex || memory.rv !== state.rulesVersion) {
    memory.init = true;
    memory.mid = state.scenario.matchIndex;
    memory.rv = state.rulesVersion;
    memory.path = null; memory.goal = null; memory.targetId = null;
    memory.lastPos = {x: me.x, y: me.y}; memory.stuckT = tick; memory.escapeUntil = 0; memory.escTurn = 1;
    memory.evalT = -999; memory.g = new Float32Array(rows*cols); memory.f = new Float32Array(rows*cols);
    memory.came = new Int16Array(rows*cols); memory.state = new Uint8Array(rows*cols);
    memory.kills = me.kills; memory.said = false;
  }
```

Careful: rulesVersion might be undefined; use state.rulesVersion.

Now full code. I'll write it out.

```js
  const solid = (r, c) => (r < 0 || c < 0 || r >= rows || c >= cols) ? true : (grid[r][c] === 1 || grid[r][c] === 2);
  const tile = (x, y) => { const c = Math.floor(x / ts), r = Math.floor(y / ts); return (r < 0 || c < 0 || r >= rows || c >= cols) ? 1 : grid[r][c]; };
  const wrap = (a) => { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; };
  const clamp = (v, lo, hi) => v < lo ? lo : (v > hi ? hi : v);

  function circleFree(x, y, rad) {
    const c0 = Math.floor((x - rad)/ts), c1 = Math.floor((x + rad)/ts);
    const r0 = Math.floor((y - rad)/ts), r1 = Math.floor((y + rad)/ts);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (!solid(r, c)) continue;
      const nx = clamp(x, c*ts, c*ts + ts), ny = clamp(y, r*ts, r*ts + ts);
      const dx = x - nx, dy = y - ny;
      if (dx*dx + dy*dy < rad*rad) return false;
    }
    return true;
  }
  function walkable(x0,y0,x1,y1) {
    const dx=x1-x0, dy=y1-y0, d=Math.hypot(dx,dy);
    const n = Math.max(1, Math.ceil(d/8));
    for (let i=1;i<=n;i++){ const t=i/n; if(!circleFree(x0+dx*t, y0+dy*t, R+1)) return false; }
    return true;
  }
```

Note R+1 = 19 > 18: within a 40px corridor centered, clearance 20 → 19 ok. But the tank may not be exactly centered; walkable check with 19 might fail often in tight corridors, falling back to node-1 steering. Use R - 1 = 17 to be permissive for path smoothing. OK use 17.

Ray:

```js
  function scan(x0,y0,ang,maxD,acc) {
    const dx=Math.cos(ang), dy=Math.sin(ang);
    for (let d=8; d<=maxD; d+=4) {
      const x=x0+dx*d, y=y0+dy*d;
      const c=Math.floor(x/ts), r=Math.floor(y/ts);
      if (r<0||c<0||r>=rows||c>=cols) return true; // steel
      const v=grid[r][c];
      if (v===1) return true;
      if (v===2 && acc) { const k=r*cols+c; if (acc.indexOf(k)<0) acc.push(k); }
    }
    return false;
  }
  function shotClear(x0,y0,ang,dist) {
    const bricks=[];
    if (scan(x0,y0,ang,dist+10,bricks)) return {ok:false, bricks, steel:true};
    const px=-Math.sin(ang)*3.5, py=Math.cos(ang)*3.5;
    if (scan(x0+px,y0+py,ang,dist,bricks)) return {ok:false,bricks,steel:true};
    if (scan(x0-px,y0-py,ang,dist,bricks)) return {ok:false,bricks,steel:true};
    return {ok:true,bricks,steel:false};
  }
```
Brick detection in side rays accumulates extra bricks; fine for wall-break logic (approx). Actually to keep the brick count conservative, only collect from center ray: pass acc=null for side rays. But side rays hitting bricks also block. Let me have scan return 0 none/1 brick/2 steel. Then ok = all three !== 2; bricks from center only.

LOS check for candidates: losClear(x0,y0,x1,y1) = shotClear with ang=atan2, dist.

A*:

```js
  const gArr=memory.g, fArr=memory.f, came=memory.came, st=memory.state;
  function nearestFree(r,c) { if(!solid(r,c)) return [r,c]; for(let rad=1; rad<8; rad++){ let best=null,bd=1e9; for(let dr=-rad;dr<=rad;dr++)for(let dc=-rad;dc<=rad;dc++){ if(Math.max(Math.abs(dr),Math.abs(dc))!==rad) continue; const rr=r+dr, cc=c+dc; if(rr<0||cc<0||rr>=rows||cc>=cols) continue; if(solid(rr,cc)) continue; const d=dr*dr+dc*dc; if(d<bd){bd=d;best=[rr,cc];}} if(best) return best; } return null; }

  function astar(sr,sc,gr,gc) {
    st.fill(0); // 0 unseen,1 open,2 closed
    const start=sr*cols+sc, goal=gr*cols+gc;
    const open=[start];
    gArr[start]=0; fArr[start]=0; came[start]=-1; st[start]=1;
    let found=false, iter=0;
    while(open.length && iter++<700) {
      let bi=0, bf=fArr[open[0]];
      for(let i=1;i<open.length;i++){ const f=fArr[open[i]]; if(f<bf){bf=f;bi=i;} }
      const cur=open[bi]; open[bi]=open[open.length-1]; open.pop();
      if(cur===goal){found=true;break;}
      st[cur]=2;
      const cr=(cur/cols)|0, cc=cur%cols;
      for(let k=0;k<8;k++){
        const dr=DIRS[k][0], dc=DIRS[k][1];
        const nr=cr+dr, nc=cc+dc;
        if(nr<0||nc<0||nr>=rows||nc>=cols) continue;
        if(solid(nr,nc)) continue;
        if(k>=4){ if(solid(cr+dr,cc)||solid(cr,cc+dc)) continue; }
        const ni=nr*cols+nc;
        if(st[ni]===2) continue;
        const v=grid[nr][nc];
        const mult = v===3?1.7:(v===4?0.75:1);
        const ng=gArr[cur]+DIRS[k][2]*mult;
        if(st[ni]===0 || ng<gArr[ni]) {
          gArr[ni]=ng; came[ni]=cur; st[ni]=1;
          const ddx=Math.abs(nr-gr), ddy=Math.abs(nr-gr);
          fArr[ni]=ng + (Math.max(ddx,ddy) + 0.4142*Math.min(ddx,ddy));
          open.push(ni);
        }
      }
    }
    if(!found) return null;
    const path=[];
    let cur=goal;
    while(cur!==-1 && cur!==start){ path.push({x:(cur%cols)*ts+ts/2, y:((cur/cols)|0)*ts+ts/2}); cur=came[cur]; }
    path.reverse();
    return path;
  }
```
Note: duplicates in open possible; acceptable (st check with 2 closed prevents reprocessing). Could push duplicates; fine.

Bug: `st[ni]===0 || ng<gArr[ni]` — if in open with worse g we push again; ok.

DIRS constant defined at module scope:
```js
const DIRS = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.4142],[1,-1,1.4142],[-1,1,1.4142],[-1,-1,1.4142]];
```
Module-scope consts are fine (self-contained file, no external deps).

Path following:
```js
  function dirTo(goal) {
    const gr = clamp(Math.floor(goal.y/ts),0,rows-1), gc = clamp(Math.floor(goal.x/ts),0,cols-1);
    let tg = nearestFree(gr,gc); if(!tg) return null;
    const need = !memory.path || memory.pgr!==tg[0] || memory.pgc!==tg[1] || tick - memory.pathT > 18;
    if (need) {
      const sr = clamp(Math.floor(me.y/ts),0,rows-1), sc = clamp(Math.floor(me.x/ts),0,cols-1);
      memory.path = astar(sr,sc,tg[0],tg[1]);
      memory.pgr=tg[0]; memory.pgc=tg[1]; memory.pathT=tick;
    }
    const p = memory.path;
    let wx, wy;
    if (!p || p.length===0) { wx=goal.x; wy=goal.y; }
    else {
      let idx = 0;
      const lim = Math.min(p.length-1, 7);
      for (let i=lim;i>=1;i--) { if (walkable(me.x,me.y,p[i].x,p[i].y)) { idx=i; break; } }
      if (idx===0) idx=0;
      wx=p[idx].x; wy=p[idx].y;
      // if last node and close to goal actual point, aim at goal
      if (idx===p.length-1 && walkable(me.x,me.y,goal.x,goal.y)) { wx=goal.x; wy=goal.y; }
    }
    const dx=wx-me.x, dy=wy-me.y, d=Math.hypot(dx,dy);
    if (d<1) return {x:0,y:0,d:0};
    return {x:dx/d, y:dy/d, d};
  }
```
Careful: if p.length===1, lim=0, loop doesn't run, idx=0 → p[0] is the only node, and idx===p.length-1 → aim at goal if walkable. Good. But walkable to goal with radius 17 might fail if goal near a wall (pickup next to wall). Then aim at tile center — fine, pickup radius 12+18=30 so tile center within 28 of pickup usually. Acceptable.

If p[0] not walkable from current position (e.g., wall between?) it should be adjacent tile. If I'm off-center, walkable usually holds. If not walkable, idx stays 0 → steer to p[0] center. OK.

Goal selection:

```js
  const zone = state.zone && state.zone.active ? state.zone : {x:560,y:360,radius:2000};
  const dZ = Math.hypot(me.x-zone.x, me.y-zone.y);
  const safeR = Math.max(15, zone.radius - 50);
  const enemies = state.enemies || [];
```

Enemy info precompute: array of {e, d}.

Target selection:

```js
  let tgt=null, tScore=-1e9, tInfo=null;
  for (const e of enemies) {
    const d = Math.hypot(e.x-me.x, e.y-me.y);
    let s = -d*0.55 + (100-e.hp)*1.1;
    if (e.shield>0) s -= 55;
    if (d < 260) s += 40;
    const ez = Math.hypot(e.x-zone.x, e.y-zone.y);
    if (ez > zone.radius) s += 45;
    if (e.id === memory.targetId) s += 45;
    if (e.hp <= 28) s += 90;
    const los = shotClear(me.x,me.y,Math.atan2(e.y-me.y,e.x-me.x),d).ok;
    if (los) s += 130;
    if (s > tScore) { tScore=s; tgt=e; }
  }
```
LOS per enemy per frame: 12 raycasts × 3 rays × up to 640/4=160 steps = 5760 steps. Fine. But throttle: do target selection every 4 ticks, store memory.tgt. I'll compute every 3 ticks (0.05s) — good enough.

Movement goal evaluation every 10 ticks, or immediately if zone urgent / path blocked.

Combat candidate eval:
```js
  function evalPos() {
    let best=null, bs=-1e9;
    const c0 = Math.max(0, Math.floor((zone.x - safeR)/ts)), c1 = Math.min(cols-1, Math.floor((zone.x + safeR)/ts));
    const r0 = ..., r1 = ...;
    const pref = prefRange();
    const cands=[];
    for (let r=r0;r<=r1;r+=2) for (let c=c0;c<=c1;c+=2) {
      if (solid(r,c)) continue;
      const x=c*ts+ts/2, y=r*ts+ts/2;
      const dz=Math.hypot(x-zone.x,y-zone.y);
      if (dz > safeR) continue;
      let de=1e9, crowd=0;
      for (const e of enemies) { const d=Math.hypot(e.x-x,e.y-y); if(d<de)de=d; if(d<230) crowd += (230-d)*0.25; }
      let s = -Math.abs(de-pref)*0.7 - crowd - Math.hypot(x-me.x,y-me.y)*0.28;
      if (de < 140) s -= (140-de)*1.6;
      if (grid[r][c]===3) s -= 30;
      if (dz < safeR*0.35) s += 12; // slight center preference
      if (memory.goal && Math.hypot(x-memory.goal.x,y-memory.goal.y)<30) s += 28;
      cands.push({x,y,s});
    }
    cands.sort((a,b)=>b.s-a.s);
    const top = cands.slice(0,5);
    for (const c of top) {
      let bonus=0;
      if (tgt) {
        const d=Math.hypot(tgt.x-c.x,tgt.y-c.y);
        const los = shotClear(c.x,c.y,Math.atan2(tgt.y-c.y,tgt.x-c.x),Math.min(d,640)).ok;
        bonus += los ? 55 : -35;
        if (me.hp < 40 && !los) bonus += 30;
      }
      if (c.s+bonus > bs) { bs=c.s+bonus; best=c; }
    }
    return best;
  }
```

prefRange:
```js
  function prefRange() {
    let p = 250;
    if (state.scenario.mapIndex === 2) p = 320;
    if (me.hp < 40) p += 80;
    else if (tgt && tgt.hp < 45 && me.hp > 60) p -= 60;
    if (me.shield > 0) p -= 30;
    return p;
  }
```

Goal decision:
```js
  let goal = null;
  const urgent = dZ > safeR + 10;
  if (urgent) {
    const k = dZ > 1 ? Math.min(0.6, (safeR*0.55)/dZ) : 0;
    goal = {x: zone.x + (me.x-zone.x)*k, y: zone.y + (me.y-zone.y)*k, mode:'zone'};
  } else {
    // pickups
    ...
    if (!goal && tick - memory.evalT >= 10) { const c=evalPos(); memory.evalT=tick; if(c) { memory.cgoal={x:c.x,y:c.y}; } }
    if (!goal) goal = memory.cgoal;
  }
```
For pickups, re-evaluate each frame but they're cheap.

Pickup vs zone: also skip pickups when dZ > safeR.

Then direction:
```js
  let dir = goal ? dirTo(goal) : {x:0,y:0,d:0};
```

Dodge as above. Combine:
```js
  let vx = dir.x, vy = dir.y;
  if (dodge) { vx += dodgeX*1.8; vy += dodgeY*1.8; }
  // if no goal direction and no dodge → drift tangentially
  const vm = Math.hypot(vx,vy);
```
If vm < 0.1 → move 0 (idle) — but standing still makes me an easy target. Add: if idle, orbit: pick tangent around zone center? Let's do: if vm<0.1, set direction = perpendicular to (me - zone center) rotated, i.e., circle-strafe. Better: candidate eval naturally moves me around since new goals appear. To be safe, when idle use small strafe dir perpendicular to target direction (sidestep relative to target), which also makes lead shots miss.

```js
  if (vm < 0.15) {
    if (tgt) { const ax=Math.cos(Math.atan2(tgt.y-me.y,tgt.x-me.x)), ay=...; vx = -ay*memory.strafe; vy = ax*memory.strafe; }
    else { vx = -(me.y-zone.y); vy = (me.x-zone.x); }
    // check wall
    const n=Math.hypot(vx,vy)||1; vx/=n; vy/=n;
    if (!circleFree(me.x+vx*30, me.y+vy*30, R)) { memory.strafe = -memory.strafe; }
  }
```

Escape/stuck:
```js
  if (tick - memory.stuckT >= 20) {
    const moved = Math.hypot(me.x-memory.lastPos.x, me.y-memory.lastPos.y);
    if (moved < 8 && memory.wantMove) { memory.escUntil = tick + 22; memory.escTurn = (tick%2?1:-1); memory.path=null; memory.evalT=-999; }
    memory.lastPos = {x:me.x,y:me.y}; memory.stuckT = tick;
  }
```
wantMove: last frame's |move|>0.3 — store memory.lastMove.

In escape: return move = -0.9 (or forward), turn = escTurn. But if escaping pushes out of zone... 22 ticks = 0.37s, ok.

Hmm, if stuck because of mud? no, mud still moves. If stuck because desired dir blocked by wall while path says otherwise, reversing helps.

Also if my position is not circleFree(R) (overlapping a wall after collision resolution), we might be unable to move. Reversing helps.

Chassis conversion and final.

Fire logic with target. Also add opportunistic fire: if no LOS to chosen target, but another enemy has clear LOS within range → fire at it (target selection's LOS bonus handles mostly).

Final assembly:

```js
  const res = { move, turn, aimAngle, fire };
  if (say) res.say = say;
  return res;
```

Say logic: at tick < 3: say "M4入场：护盾先拿，圈里见" (chars: M4入场：护盾先拿，圈里见 = ~13). On kill change: say "一发收掉，下一个" . Keep short.

Also memory.lastMove = Math.abs(move).

One more consideration: `me.cooldown` — is it remaining seconds or frames? Spec: cooldown 0.82s. Field "cooldown" in self likely remaining seconds. Check `<= 0.001`. Also there's spawnCooldownSec 0.35. I'll treat as seconds and require <= 0.02.

Also rapid: me.rapid remaining seconds.

Edge: enemies may be empty (all dead) → then just stay in zone center; goal = center.

If no enemies and zone active: goal = zone center tile.

Also I should handle `state.zone` possibly inactive (not in ffa with shrinking? shrinking=true so active). Handled with fallback.

Let me also make sure about angle convention: 0 = right, clockwise positive, y down. So atan2(dy,dx) with y down gives clockwise-positive angle. Consistent.

Aim: aimAngle desired; engine clamps turret rate. Fire requires |wrap(aim - me.turretAngle)| < 0.08.

Also, if target very close (< 60px), lead is small; fine.

Wall-break condition: 
```js
    if (!ok) {
      // try current position
      const a2 = Math.atan2(tgt.y-my, tgt.x-mx), d2 = Math.hypot(tgt.x-mx,tgt.y-my);
      const r2 = shotClear(mx,my,a2,d2);
      if (r2.ok) { aim=a2; fire = true; }
      else {
        let dur=0; for (const k of r2.bricks) dur += (A.durability ? A.durability[(k/cols)|0][k%cols] : 3) || 1;
        if (!r2.steel && r2.bricks.length>0 && r2.bricks.length<=2 && dur<=3 && d2<280 && me.hp>35) { aim=a2; fire=true; }
      }
    }
```
Wait: for the aim switch, I need to recheck alignment with the new aim. Since turret needs to slew, switching aim target each frame between lead/current causes dithering. Use a memory flag: prefer lead if clear else current. Both are close typically. Let me require alignment check for whichever we choose, and add hysteresis: if last frame used "current" and lead still blocked, keep current. Fine, simple: compute candidates in order [lead, current]; pick first with ok; check alignment for that one.

Also brick durability grid: A.durability[r][c].

One risk: bullets hitting brick get absorbed and reduce durability; our own shots break walls — good.

Now also consider: enemy shielded target — firing still fine.

Double-check `shotClear` side rays offset: bullet radius 3, using 3.5 offset starting from center offset — okay.

Also should I stop firing when an enemy is between me and target? Not needed.

Potential issue: firing when a target is beyond max range 640 with lead. Use dist limit 620.

Now, "memory 每局重置" but memory.mid check plus init — fine.

Let me also add slight improvement: when my hp is low and zone is large, prefer far-from-everything candidates — covered by pref range + crowd penalty.

Write the final answer: 复盘与思考 (round 0, no data — state plan and what to check), 战术笔记 (notes.md full text), 赛后发言 (short), then code.

Keep prose concise per rules: "第一轮还没交手，写清准备怎么打、打完看什么".

Notes content:
- 打法: 中距离游击 + 圈内运营, 抢护盾, 不贴脸
- 验证项: 命中率 (开火次数 vs 命中), 圈外扣血, 每局击杀/名次, 卡墙次数(escape 触发次数), 是否常被集火
- 待验证猜想: 弹道反弹没用上(ricochet 伤害加成0) → 猜想: 反弹只在绕盾时有价值, 待验证
- 需要记录的数据: memory 里加计数器? Actually I can add counters in memory and... we can't read them later except via reports. Battle reports give stats. I could add counters anyway, harmless but not useful. Skip; instead say I'll look at 战报 numbers.

Actually adding a small stat counter to memory costs nothing and might be visible in logs; skip to avoid bloat.

Let me finalize code, carefully checking syntax.

Also for the say limit: 24 chars.

Write it.

One more: `state.enemies` may include dead? "存活敌人". ok.

Also handle bullets array possibly undefined.

Final code check on `dirTo` returning null → fallback to direct steering to goal.

I'll write it now.

For pickups: also only chase if tile near pickup isn't solid — nearestFree handles.

Also don't chase a pickup if my hp is low and enemies near? The enemy-closer penalty covers it.

Code:

```js
const DIRS = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.4142],[1,-1,1.4142],[-1,1,1.4142],[-1,-1,1.4142]];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const tick = state.tick;
  const BS = rules.bulletSpeed || 360;
  const R = me.radius || K.tankRadius;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  ...
```

Let me write everything out in the answer. Also need `memory.strafe` init = 1.

Final concern: time limit 16ms. Per frame worst: A* (only when goal tile changes/18 ticks), evalPos every 10 ticks (126 cands × 12 enemies = 1.5k hypot + 5 LOS raycasts), target selection every 3 ticks (12 LOS), fire raycasts each frame (3 rays), dodge (bullets maybe ~20). All cheap.

Write answer.

## 完整回复

## 复盘与思考

第 0 轮没有脚本也没有战报，所以这版是纯设计，先把「准备怎么打」和「打完看什么」写清楚。

**这版的打法：中距离游击 + 圈内运营，不贴脸。**

理由来自规则本身：
- 13 车自由混战，击杀只加 1 分，名次分才是大头（13 车首名 13 分）。贴脸换血等于替别人消耗自己，所以默认保持 250px 左右（空旷狙击场拉到 320px），谁血少、谁在圈外、谁没护盾就打谁。
- 缩圈从第 0 帧就开始，6px/s，4500 帧后半径 215.7px。圈外 8 点/秒，一发炮弹才 14 点，所以「留在安全半径内」优先级高于一切输出和拾取，只有圈外会被扣血这一条我按硬约束写。
- 反弹伤害加成是 0，所以这版不做反弹射击，只打直线。砖墙 3 点耐久可以打穿，条件收紧到「隔 1~2 块砖、总耐久 ≤3、目标 280px 内、自己血量够」才开火拆墙。
- 开局护盾在 (220,360)、维修包在 (560,360)、极速在 (900,360)。护盾挡一发等于白赚 14 血，优先级最高；血量高于 80 时不抢维修包。

**走位**用 28×18 网格 A*（泥地代价 1.7、加速带 0.75、斜向不许切角），再做视线可达的前瞻取点，避免锯齿走位。站位每 0.17 秒重新评估一圈候选格：离最近敌人的距离贴近目标射程、附近敌人少、能直视目标、血少时偏向没视线的掩体格。站定后不静止，对目标做横向小幅平移，让对方的提前量失效。

**火控**用迭代解拦截点；开火前用三条平行射线（中心 + 两侧各 3.5px）确认到拦截点之前没有钢墙/砖墙，炮塔对齐误差小于 0.08 弧度且冷却结束才扣扳机。**躲弹**对每发非自己的炮弹算最近接近时间，0.9 秒内会擦到车身就垂直于弹道侧移，并先检查侧移方向不是墙、不是圈外。

**打完看什么（下一版要拿数验证）：**
1. 开火次数与命中次数的比值——如果命中率低于 1/4，说明提前量或遮挡判断有问题，先查是空枪还是打在墙上。
2. 圈外扣血量——目标接近 0；如果不是 0，看是被逼出圈还是路径规划把车带出圈。
3. 四张图的差异：砖墙迷宫里是否因为隔墙不敢开火而白白挨打；空旷狙击场是否被集火。
4. 倒车/脱困触发次数——如果频繁触发，说明路径跟随在窄道里刮墙。

**留作猜想**：反弹射击在这个模式下除了绕护盾几乎没有收益，我赌它不值得占用单帧 16ms 预算；等有了迷宫图的战报再决定要不要加。

## 战术笔记

- 模式 ffa，13 车，4 局，4500 帧/局。名次分 > 击杀分，默认不主动贴脸。
- 缩圈 6px/s 从第 0 帧开始，圈外 8/s，优先级：圈 > 躲弹 > 拾取 > 输出。
- 默认射程 250，空旷狙击场 320；自己血 <40 拉到 330 并偏好无视线格；目标血 <45 且自己血 >60 时压到 190。
- 拾取优先级：护盾（自己无盾）> 极速 > 维修包（仅血 <80）；被敌人明显更近的道具直接放弃。
- 直线射击为主，反弹不做（伤害加成 0）。拆砖条件：≤2 块、总耐久 ≤3、目标 <280px、自己血 >35。
- 验证清单：命中率、圈外扣血、四图名次、脱困触发次数。
- 猜想：反弹射击收益低；待迷宫图战报确认。

## 赛后发言

第一把没交过手，先按套路来：圈里打，护盾先拿。

```javascript
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const tick = state.tick;
  const BS = rules.bulletSpeed || 360;
  const R = me.radius || K.tankRadius;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const sc = state.scenario || {};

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
    memory.tgt = null;
    memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.lastMove = 0;
    memory.strafe = 1;
    memory.kills = me.kills;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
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

  // 0 = 通畅, 1 = 砖, 2 = 钢/边界
  function scan(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 8; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return 2;
      const v = grid[r][c];
      if (v === 1) return 2;
      if (v === 2) {
        if (acc) {
          const k = r * cols + c;
          if (acc.indexOf(k) < 0) acc.push(k);
        }
        return 1;
      }
    }
    return 0;
  }

  function shotClear(x0, y0, ang, dist) {
    const bricks = [];
    const a = scan(x0, y0, ang, dist + 10, bricks);
    if (a === 2) return { ok: false, bricks, steel: true };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scan(x0 + px, y0 + py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    if (scan(x0 - px, y0 - py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    return { ok: true, bricks, steel: false };
  }

  function losClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return true;
    return shotClear(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.min(d, 640)).ok;
  }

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

  function astar(sr, sc, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 800) {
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
        const dr = DIRS[k][0], dc = DIRS[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + DIRS[k][2] * mult;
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
      const scc = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, scc, tg[0], tg[1]);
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

  // ---------- 目标选择 ----------
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      let s = -d * 0.55 + (100 - e.hp) * 1.1;
      if (e.shield > 0) s -= 55;
      if (d < 260) s += 40;
      if (e.hp <= 28) s += 90;
      const ez = Math.hypot(e.x - zone.x, e.y - zone.y);
      if (ez > zone.radius) s += 45;
      if (e.id === memory.tgtId) s += 45;
      if (losClear(me.x, me.y, e.x, e.y)) s += 130;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best;
    memory.tgtId = best ? best.id : null;
    memory.tgtT = tick;
  }
  const tgt = memory.tgt;

  function prefRange() {
    let p = sc.mapIndex === 2 ? 320 : 250;
    if (me.hp < 40) p += 80;
    else if (tgt && tgt.hp < 45 && me.hp > 60) p -= 60;
    if (me.shield > 0) p -= 30;
    return p;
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
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 230) crowd += (230 - d) * 0.25;
        }
        let s = -Math.abs(de - pref) * 0.7 - crowd - Math.hypot(x - me.x, y - me.y) * 0.28;
        if (de < 140) s -= (140 - de) * 1.6;
        if (grid[r][c] === 3) s -= 30;
        if (dz < safeR * 0.35) s += 12;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 30) s += 28;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(5, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        bonus += los ? 55 : -35;
        if (me.hp < 40 && !los) bonus += 30;
      }
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // ---------- 目标点 ----------
  const zone = state.zone && state.zone.active ? state.zone : { x: 560, y: 360, radius: 2000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(15, zone.radius - 50);

  let goal = null;
  if (dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.6, (safeR * 0.55) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = 10;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 25) continue;
      if (dp > 460) continue;
      let val;
      if (p.type === 'shield') val = me.shield > 0 ? 20 : 120;
      else if (p.type === 'heal') val = me.hp < 50 ? 140 : me.hp < 80 ? 80 : 15;
      else val = me.rapid > 0 ? 15 : 70;
      val -= dp * 0.45;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 40) { val -= 90; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 10) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹 ----------
  let dodgeX = 0, dodgeY = 0, threatened = false;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 < 1) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const t = (rx * b.vx + ry * b.vy) / sp2;
    if (t < 0 || t > 0.9) continue;
    const cx = b.x + b.vx * t - me.x, cy = b.y + b.vy * t - me.y;
    const d = Math.hypot(cx, cy);
    const danger = R + 3 + 9;
    if (d >= danger) continue;
    let px, py;
    if (d > 0.5) { px = -cx / d; py = -cy / d; }
    else { const s = Math.sqrt(sp2); px = -b.vy / s; py = b.vx / s; }
    const w = (danger - d) / danger + 0.4;
    if (!circleFree(me.x + px * 26, me.y + py * 26, R)) {
      if (circleFree(me.x - px * 26, me.y - py * 26, R)) { px = -px; py = -py; }
      else { px = 0; py = 0; }
    }
    dodgeX += px * w;
    dodgeY += py * w;
    threatened = true;
  }

  let vx = dir.x, vy = dir.y;
  if (threatened) { vx += dodgeX * 1.8; vy += dodgeY * 1.8; }
  let vm = Math.hypot(vx, vy);
  if (vm < 0.15) {
    if (tgt) {
      const a = Math.atan2(tgt.y - me.y, tgt.x - me.x);
      vx = -Math.sin(a) * memory.strafe;
      vy = Math.cos(a) * memory.strafe;
    } else {
      vx = -(me.y - zone.y);
      vy = me.x - zone.x;
    }
    const n = Math.hypot(vx, vy) || 1;
    vx /= n; vy /= n;
    if (!circleFree(me.x + vx * 30, me.y + vy * 30, R)) memory.strafe = -memory.strafe;
    vm = 1;
  }

  // ---------- 底盘 ----------
  let move = 0, turn = 0;
  const want = Math.atan2(vy, vx);
  const diff = wrap(want - me.angle);
  if (Math.abs(diff) <= 1.75) {
    move = Math.max(0.35, Math.cos(diff));
    turn = clamp(diff * 3, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3, -1, 1);
  }

  if (tick - memory.stuckT >= 20) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 8 && memory.lastMove > 0.3) {
      memory.escUntil = tick + 22;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
  }
  if (tick < memory.escUntil) {
    move = -0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (tgt) {
    const mx = me.x, my = me.y;
    let tt = Math.hypot(tgt.x - mx, tgt.y - my) / BS;
    let sx = tgt.x, sy = tgt.y;
    for (let i = 0; i < 5; i++) {
      sx = tgt.x + (tgt.vx || 0) * tt;
      sy = tgt.y + (tgt.vy || 0) * tt;
      tt = Math.hypot(sx - mx, sy - my) / BS;
    }
    const cand = [
      { x: sx, y: sy, lead: true },
      { x: tgt.x, y: tgt.y, lead: false }
    ];
    aimAngle = Math.atan2(sx - my, sx === mx && sy === my ? 0 : sx - mx);
    for (let i = 0; i < 2; i++) {
      const c = cand[i];
      const d = Math.hypot(c.x - mx, c.y - my);
      if (d > 620) continue;
      const a = Math.atan2(c.y - my, c.x - mx);
      const r = shotClear(mx, my, a, d);
      let ok = r.ok;
      if (!ok && !r.steel && r.bricks.length > 0 && r.bricks.length <= 2 && d < 280 && me.hp > 35) {
        let total = 0;
        for (const k of r.bricks) {
          const br = (k / cols) | 0, bc = k % cols;
          total += dur ? dur[br][bc] || 1 : 1;
        }
        if (total <= 3) ok = true;
      }
      if (!ok) continue;
      aimAngle = a;
      if (me.cooldown <= 0.02 && Math.abs(wrap(a - me.turretAngle)) < 0.08) fire = true;
      break;
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = 'M4入场：护盾先拿，圈里见';
  } else if (me.kills > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，圈里继续';
  }

  memory.lastMove = Math.abs(move);
  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}
```

## 现场编译急救（仅一次）
请根据下方实际预检错误修复失败稿。保留原有策略，只回复完整的 javascript 围栏控制器。
错误栈
ReferenceError: Cannot access 'zone' before initialization
    at think (eval at compile (evalmachine.<anonymous>:11:17), <anonymous>:226:35)
    at self.onmessage (evalmachine.<anonymous>:42:39)
    at MessagePort.<anonymous> ([worker eval]:4:39)
    at [nodejs.internal.kHybridDispatch] (node:internal/event_target:869:20)
    at MessagePort.<anonymous> (node:internal/per_context/messageport:23:28)

失败稿
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const tick = state.tick;
  const BS = rules.bulletSpeed || 360;
  const R = me.radius || K.tankRadius;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const sc = state.scenario || {};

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
    memory.tgt = null;
    memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.lastMove = 0;
    memory.strafe = 1;
    memory.kills = me.kills;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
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

  // 0 = 通畅, 1 = 砖, 2 = 钢/边界
  function scan(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 8; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return 2;
      const v = grid[r][c];
      if (v === 1) return 2;
      if (v === 2) {
        if (acc) {
          const k = r * cols + c;
          if (acc.indexOf(k) < 0) acc.push(k);
        }
        return 1;
      }
    }
    return 0;
  }

  function shotClear(x0, y0, ang, dist) {
    const bricks = [];
    const a = scan(x0, y0, ang, dist + 10, bricks);
    if (a === 2) return { ok: false, bricks, steel: true };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scan(x0 + px, y0 + py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    if (scan(x0 - px, y0 - py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    return { ok: true, bricks, steel: false };
  }

  function losClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return true;
    return shotClear(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.min(d, 640)).ok;
  }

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

  function astar(sr, sc, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 800) {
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
        const dr = DIRS[k][0], dc = DIRS[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + DIRS[k][2] * mult;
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
      const scc = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, scc, tg[0], tg[1]);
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

  // ---------- 目标选择 ----------
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      let s = -d * 0.55 + (100 - e.hp) * 1.1;
      if (e.shield > 0) s -= 55;
      if (d < 260) s += 40;
      if (e.hp <= 28) s += 90;
      const ez = Math.hypot(e.x - zone.x, e.y - zone.y);
      if (ez > zone.radius) s += 45;
      if (e.id === memory.tgtId) s += 45;
      if (losClear(me.x, me.y, e.x, e.y)) s += 130;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best;
    memory.tgtId = best ? best.id : null;
    memory.tgtT = tick;
  }
  const tgt = memory.tgt;

  function prefRange() {
    let p = sc.mapIndex === 2 ? 320 : 250;
    if (me.hp < 40) p += 80;
    else if (tgt && tgt.hp < 45 && me.hp > 60) p -= 60;
    if (me.shield > 0) p -= 30;
    return p;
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
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 230) crowd += (230 - d) * 0.25;
        }
        let s = -Math.abs(de - pref) * 0.7 - crowd - Math.hypot(x - me.x, y - me.y) * 0.28;
        if (de < 140) s -= (140 - de) * 1.6;
        if (grid[r][c] === 3) s -= 30;
        if (dz < safeR * 0.35) s += 12;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 30) s += 28;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(5, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        bonus += los ? 55 : -35;
        if (me.hp < 40 && !los) bonus += 30;
      }
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // ---------- 目标点 ----------
  const zone = state.zone && state.zone.active ? state.zone : { x: 560, y: 360, radius: 2000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(15, zone.radius - 50);

  let goal = null;
  if (dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.6, (safeR * 0.55) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = 10;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 25) continue;
      if (dp > 460) continue;
      let val;
      if (p.type === 'shield') val = me.shield > 0 ? 20 : 120;
      else if (p.type === 'heal') val = me.hp < 50 ? 140 : me.hp < 80 ? 80 : 15;
      else val = me.rapid > 0 ? 15 : 70;
      val -= dp * 0.45;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 40) { val -= 90; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 10) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹 ----------
  let dodgeX = 0, dodgeY = 0, threatened = false;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 < 1) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const t = (rx * b.vx + ry * b.vy) / sp2;
    if (t < 0 || t > 0.9) continue;
    const cx = b.x + b.vx * t - me.x, cy = b.y + b.vy * t - me.y;
    const d = Math.hypot(cx, cy);
    const danger = R + 3 + 9;
    if (d >= danger) continue;
    let px, py;
    if (d > 0.5) { px = -cx / d; py = -cy / d; }
    else { const s = Math.sqrt(sp2); px = -b.vy / s; py = b.vx / s; }
    const w = (danger - d) / danger + 0.4;
    if (!circleFree(me.x + px * 26, me.y + py * 26, R)) {
      if (circleFree(me.x - px * 26, me.y - py * 26, R)) { px = -px; py = -py; }
      else { px = 0; py = 0; }
    }
    dodgeX += px * w;
    dodgeY += py * w;
    threatened = true;
  }

  let vx = dir.x, vy = dir.y;
  if (threatened) { vx += dodgeX * 1.8; vy += dodgeY * 1.8; }
  let vm = Math.hypot(vx, vy);
  if (vm < 0.15) {
    if (tgt) {
      const a = Math.atan2(tgt.y - me.y, tgt.x - me.x);
      vx = -Math.sin(a) * memory.strafe;
      vy = Math.cos(a) * memory.strafe;
    } else {
      vx = -(me.y - zone.y);
      vy = me.x - zone.x;
    }
    const n = Math.hypot(vx, vy) || 1;
    vx /= n; vy /= n;
    if (!circleFree(me.x + vx * 30, me.y + vy * 30, R)) memory.strafe = -memory.strafe;
    vm = 1;
  }

  // ---------- 底盘 ----------
  let move = 0, turn = 0;
  const want = Math.atan2(vy, vx);
  const diff = wrap(want - me.angle);
  if (Math.abs(diff) <= 1.75) {
    move = Math.max(0.35, Math.cos(diff));
    turn = clamp(diff * 3, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3, -1, 1);
  }

  if (tick - memory.stuckT >= 20) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 8 && memory.lastMove > 0.3) {
      memory.escUntil = tick + 22;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
  }
  if (tick < memory.escUntil) {
    move = -0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (tgt) {
    const mx = me.x, my = me.y;
    let tt = Math.hypot(tgt.x - mx, tgt.y - my) / BS;
    let sx = tgt.x, sy = tgt.y;
    for (let i = 0; i < 5; i++) {
      sx = tgt.x + (tgt.vx || 0) * tt;
      sy = tgt.y + (tgt.vy || 0) * tt;
      tt = Math.hypot(sx - mx, sy - my) / BS;
    }
    const cand = [
      { x: sx, y: sy, lead: true },
      { x: tgt.x, y: tgt.y, lead: false }
    ];
    aimAngle = Math.atan2(sx - my, sx === mx && sy === my ? 0 : sx - mx);
    for (let i = 0; i < 2; i++) {
      const c = cand[i];
      const d = Math.hypot(c.x - mx, c.y - my);
      if (d > 620) continue;
      const a = Math.atan2(c.y - my, c.x - mx);
      const r = shotClear(mx, my, a, d);
      let ok = r.ok;
      if (!ok && !r.steel && r.bricks.length > 0 && r.bricks.length <= 2 && d < 280 && me.hp > 35) {
        let total = 0;
        for (const k of r.bricks) {
          const br = (k / cols) | 0, bc = k % cols;
          total += dur ? dur[br][bc] || 1 : 1;
        }
        if (total <= 3) ok = true;
      }
      if (!ok) continue;
      aimAngle = a;
      if (me.cooldown <= 0.02 && Math.abs(wrap(a - me.turretAngle)) < 0.08) fire = true;
      break;
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = 'M4入场：护盾先拿，圈里见';
  } else if (me.kills > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，圈里继续';
  }

  memory.lastMove = Math.abs(move);
  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}


## 急救回复

## RAW COT 原始思考链

We need to deliver: 复盘与思考 (first round, no prior fight — state plan and what to check), 战术笔记 optional, 赛后发言, and full javascript controller fixing the ReferenceError: `zone` used before initialization (in target selection uses zone.x before declaration at `const zone = ...`). Also `safeR` used in evalPos defined later — but evalPos is a function called after safeR defined? evalPos is called in the goal section after safeR is declared. Fine.

Fix: move `const zone` and `safeR`, `dZ` declarations up before target selection. Also `dur` exists. Also check other potential issues: `memory.g` etc created in init — but if init block doesn't run? It runs first frame. But if rows/cols undefined? Fine.

Also potential TDZ: `zone` used in target selection loop and prefRange? prefRange uses sc.mapIndex. evalPos uses zone/safeR - function hoisted but called later, OK.

Also `tgt` const declared after target selection. Fine.

Let me also review for other bugs to be safe, since we only get one compile fix... Actually the task says "现场编译急救（仅一次）" - we just fix and reply with full controller. The prompt says only reply full javascript fenced controller ("保留原有策略，只回复完整的 javascript 围栏控制器"). But the earlier instruction says deliver 复盘 etc. The last instruction overrides: only reply full controller. I'll just reply the code block.

Let me carefully rewrite with zone declared early.

Potential other runtime issues: `A.durability` may be undefined; guarded with `dur ?`. In target selection uses `zone`. In evalPos uses `safeR` (declared later, but const in same scope - TDZ applies only if accessed before initialization at runtime; evalPos called after safeR init). OK.

`memory.st` etc. `astar` uses gA etc. defined.

`shotClear` returns object. In fire control: `const r = shotClear(...)`. Fine.

In scan, acc bricks push uses indexOf. ok.

One more: in target selection `losClear` defined before. ok.

`const tgt = memory.tgt;` after. But prefRange uses tgt, called in evalPos after. ok.

Let me also double-check `circleFree` uses `solid` which is const arrow defined before use at runtime — fine.

Now also careful: `memory.init` block uses `me` etc. fine.

Another potential TDZ: `safeR` used inside evalPos; declared at "const zone = ..." line — I'll move both up near top (after `const enemies`).

Write out full code with fix.

Also `dur[br][bc]` fine.

Let me produce the controller with minimal changes: move zone/safeR/dZ declarations to before 目标选择.

I'll write it fully.

Also should I keep 复盘? The instruction from the compile-emergency section: "保留原有策略，只回复完整的 javascript 围栏控制器". So reply only code. Good.

Let me write the code carefully.

I'll add also a small guard: `const zoneRaw = state.zone` ... just move.

Write final.

## 完整回复

```javascript
const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena, grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const dur = A.durability;
  const me = state.self, rules = state.rules, K = state.constants;
  const tick = state.tick;
  const BS = rules.bulletSpeed || 360;
  const R = me.radius || K.tankRadius;
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const sc = state.scenario || {};

  // 安全区必须先于目标选择/站位评估声明，避免 TDZ
  const zone = state.zone && state.zone.active ? state.zone : { x: 560, y: 360, radius: 2000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(15, zone.radius - 50);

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
    memory.tgt = null;
    memory.tgtT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.lastMove = 0;
    memory.strafe = 1;
    memory.kills = me.kills;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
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

  // 0 = 通畅, 1 = 砖, 2 = 钢/边界
  function scan(x0, y0, ang, maxD, acc) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let d = 8; d <= maxD; d += 4) {
      const x = x0 + dx * d, y = y0 + dy * d;
      const c = Math.floor(x / ts), r = Math.floor(y / ts);
      if (r < 0 || c < 0 || r >= rows || c >= cols) return 2;
      const v = grid[r][c];
      if (v === 1) return 2;
      if (v === 2) {
        if (acc) {
          const k = r * cols + c;
          if (acc.indexOf(k) < 0) acc.push(k);
        }
        return 1;
      }
    }
    return 0;
  }

  function shotClear(x0, y0, ang, dist) {
    const bricks = [];
    const a = scan(x0, y0, ang, dist + 10, bricks);
    if (a === 2) return { ok: false, bricks, steel: true };
    const px = -Math.sin(ang) * 3.5, py = Math.cos(ang) * 3.5;
    if (scan(x0 + px, y0 + py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    if (scan(x0 - px, y0 - py, ang, dist, null) === 2) return { ok: false, bricks, steel: true };
    return { ok: true, bricks, steel: false };
  }

  function losClear(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    if (d < 1) return true;
    return shotClear(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.min(d, 640)).ok;
  }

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

  function astar(sr, sc, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 800) {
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
        const dr = DIRS[k][0], dc = DIRS[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + DIRS[k][2] * mult;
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
      const scc = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, scc, tg[0], tg[1]);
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

  // ---------- 目标选择 ----------
  if (tick - memory.tgtT >= 3 || !memory.tgt) {
    let best = null, bs = -1e9;
    for (const e of enemies) {
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      let s = -d * 0.55 + (100 - e.hp) * 1.1;
      if (e.shield > 0) s -= 55;
      if (d < 260) s += 40;
      if (e.hp <= 28) s += 90;
      const ez = Math.hypot(e.x - zone.x, e.y - zone.y);
      if (ez > zone.radius) s += 45;
      if (e.id === memory.tgtId) s += 45;
      if (losClear(me.x, me.y, e.x, e.y)) s += 130;
      if (s > bs) { bs = s; best = e; }
    }
    memory.tgt = best;
    memory.tgtId = best ? best.id : null;
    memory.tgtT = tick;
  }
  const tgt = memory.tgt;

  function prefRange() {
    let p = sc.mapIndex === 2 ? 320 : 250;
    if (me.hp < 40) p += 80;
    else if (tgt && tgt.hp < 45 && me.hp > 60) p -= 60;
    if (me.shield > 0) p -= 30;
    return p;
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
        let de = 1e9, crowd = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 230) crowd += (230 - d) * 0.25;
        }
        let s = -Math.abs(de - pref) * 0.7 - crowd - Math.hypot(x - me.x, y - me.y) * 0.28;
        if (de < 140) s -= (140 - de) * 1.6;
        if (grid[r][c] === 3) s -= 30;
        if (dz < safeR * 0.35) s += 12;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 30) s += 28;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(5, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (tgt) {
        const los = losClear(c.x, c.y, tgt.x, tgt.y);
        bonus += los ? 55 : -35;
        if (me.hp < 40 && !los) bonus += 30;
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
    let bp = null, bps = 10;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 25) continue;
      if (dp > 460) continue;
      let val;
      if (p.type === 'shield') val = me.shield > 0 ? 20 : 120;
      else if (p.type === 'heal') val = me.hp < 50 ? 140 : me.hp < 80 ? 80 : 15;
      else val = me.rapid > 0 ? 15 : 70;
      val -= dp * 0.45;
      for (const e of enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < dp - 40) { val -= 90; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) goal = { x: bp.x, y: bp.y };
    else if (!enemies.length) goal = { x: zone.x, y: zone.y };
    else {
      if (tick - memory.evalT >= 10) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹 ----------
  let dodgeX = 0, dodgeY = 0, threatened = false;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 < 1) continue;
    const rx = me.x - b.x, ry = me.y - b.y;
    const t = (rx * b.vx + ry * b.vy) / sp2;
    if (t < 0 || t > 0.9) continue;
    const cx = b.x + b.vx * t - me.x, cy = b.y + b.vy * t - me.y;
    const d = Math.hypot(cx, cy);
    const danger = R + 3 + 9;
    if (d >= danger) continue;
    let px, py;
    if (d > 0.5) { px = -cx / d; py = -cy / d; }
    else { const s = Math.sqrt(sp2); px = -b.vy / s; py = b.vx / s; }
    const w = (danger - d) / danger + 0.4;
    if (!circleFree(me.x + px * 26, me.y + py * 26, R)) {
      if (circleFree(me.x - px * 26, me.y - py * 26, R)) { px = -px; py = -py; }
      else { px = 0; py = 0; }
    }
    dodgeX += px * w;
    dodgeY += py * w;
    threatened = true;
  }

  let vx = dir.x, vy = dir.y;
  if (threatened) { vx += dodgeX * 1.8; vy += dodgeY * 1.8; }
  let vm = Math.hypot(vx, vy);
  if (vm < 0.15) {
    if (tgt) {
      const a = Math.atan2(tgt.y - me.y, tgt.x - me.x);
      vx = -Math.sin(a) * memory.strafe;
      vy = Math.cos(a) * memory.strafe;
    } else {
      vx = -(me.y - zone.y);
      vy = me.x - zone.x;
    }
    const n = Math.hypot(vx, vy) || 1;
    vx /= n; vy /= n;
    if (!circleFree(me.x + vx * 30, me.y + vy * 30, R)) memory.strafe = -memory.strafe;
    vm = 1;
  }

  // ---------- 底盘 ----------
  let move = 0, turn = 0;
  const want = Math.atan2(vy, vx);
  const diff = wrap(want - me.angle);
  if (Math.abs(diff) <= 1.75) {
    move = Math.max(0.35, Math.cos(diff));
    turn = clamp(diff * 3, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -1;
    turn = clamp(d2 * 3, -1, 1);
  }

  if (tick - memory.stuckT >= 20) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    if (moved < 8 && memory.lastMove > 0.3) {
      memory.escUntil = tick + 22;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
  }
  if (tick < memory.escUntil) {
    move = -0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (tgt) {
    const mx = me.x, my = me.y;
    let tt = Math.hypot(tgt.x - mx, tgt.y - my) / BS;
    let sx = tgt.x, sy = tgt.y;
    for (let i = 0; i < 5; i++) {
      sx = tgt.x + (tgt.vx || 0) * tt;
      sy = tgt.y + (tgt.vy || 0) * tt;
      tt = Math.hypot(sx - mx, sy - my) / BS;
    }
    const cand = [
      { x: sx, y: sy, lead: true },
      { x: tgt.x, y: tgt.y, lead: false }
    ];
    aimAngle = Math.atan2(sy - my, sx - mx);
    for (let i = 0; i < 2; i++) {
      const c = cand[i];
      const d = Math.hypot(c.x - mx, c.y - my);
      if (d > 620) continue;
      const a = Math.atan2(c.y - my, c.x - mx);
      const r = shotClear(mx, my, a, d);
      let ok = r.ok;
      if (!ok && !r.steel && r.bricks.length > 0 && r.bricks.length <= 2 && d < 280 && me.hp > 35) {
        let total = 0;
        for (const k of r.bricks) {
          const br = (k / cols) | 0, bc = k % cols;
          total += dur ? dur[br][bc] || 1 : 1;
        }
        if (total <= 3) ok = true;
      }
      if (!ok) continue;
      aimAngle = a;
      if (me.cooldown <= 0.02 && Math.abs(wrap(a - me.turretAngle)) < 0.08) fire = true;
      break;
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = 'M4入场：护盾先拿，圈里见';
  } else if (me.kills > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，圈里继续';
  }

  memory.lastMove = Math.abs(move);
  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}
```