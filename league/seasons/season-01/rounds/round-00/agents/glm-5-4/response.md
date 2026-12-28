## RAW COT 原始思考链

Let me think carefully. This is a "tank battle" competition where I write a JavaScript controller. I need to output: "## 复盘与思考", "## 战术笔记", "## 赛后发言", and a complete JavaScript code block with the controller.

Wait — there are some content policy considerations. Is this a weapons-related request? It's a game (tank simulation game) — writing a bot for a tank game. That's fine, not illegal. The content policy forbids instructions for illegal activities like weapons manufacturing. A game bot isn't that. Fine.

Also the "CodeBuddy" instructions say "只根据题面作答，不调用工具或读写文件" — answer from the prompt only, no tools. So I should just produce text. Also "省掉介绍助手身份的开场白".

Let me design a solid tank controller.

Key facts:
- Arena 1120x720, tileSize 40, cols 28, rows 18.
- self: radius 18, speed 105 px/s, bullet 360 px/s, cooldown 0.82s, damage 14, max bounces 1.
- vision: full map (vision 0 = whole map).
- Zone: center (560,360), initial radius 665.7, shrinking at 6px/s from frame 0, min 55px. After 4500 frames (75s): 665.7 - 450 = 215.7px. So the final circle is radius 215.7 at center.
- 13 tanks (me + 12 others), FFA.
- Zone damage 8/sec outside.
- Pickups at (560,360) heal, (220,360) shield, (780,360)? Wait "极速 (900, 360)". Hmm, "极速" pickup — type "rapid"? The spec says pickups: heal, rapid (shorten cooldown to 50% for 8s), shield. The opening drop lists 维修包, 护盾, 极速 — 极速 is probably "rapid". OK.
- Later random respawns every 7 seconds.

Controls: move ∈ [-1,1], turn ∈ [-1,1], aimAngle (world angle), fire bool, say.

Physics: chassis turn rate 3.8 rad/s, turret turn rate 6.5 rad/s. dt = 1/60.

Movement: tank drives along its chassis angle. move=1 → 403... no, speed 105 px/s forward. move=-1 → reverse presumably at some speed? Unknown. Possibly same speed. I'll assume reverse is similar.

Movement model: probably vx = cos(angle)*speed*move*scale; move in [−1, sliding] with momentum? state has vx, vy so there may be inertia. The turret: I set aimAngle and turret turns toward it at 6.5 rad/s.

Whether "turn" is a target-based or rate-based control: "turn 底盘转向，[-1,1]" — rate-based: turn=1 → rotate at chassisTurnRate.

Aim prediction: intercept solving for target moving with velocity (vx,vy).

Tabs: tank radius 40 tile = 2 half-tiles effectively... let me be careful with grid. grid[r][c]: r 0..17, c 0 boundary. c from floor(x/40), c 0..27, row  I'll write helpers: tileAt(x,y): c = floor(x/75), r = 36.

I'm producing garbage in my thinking; let me be careful and clear.

Helpers:
- `cellOf(x,y)`: c = floor(x/40), r =  floor(y/42)... no. tileSize 40, cols 28 → 1120; rows 18 → 40*18 = 720. Good.

- `isSolid(x,y) (brick or steel) tiles adjacent to it. For pathing, I'll do a BFS on the grid with cells passable if not steel/brick, treating tanks (radius 18 < 20 half tile), a tank can pass through a single-tile gap. But mud costs more, higher cost; boost tiles cost less.

Pathfinding: 28x18 = 504 cells; BFS/Dijkstra with costs is cheap (every N frames). A BFS with uniform cost is shortest in steps, but mud penalty → use Dijkstra with cost 1 for empty, 1.6 for mud, 0.6 for grid adjacency (4-connected). To reduce corner clipping, require diagonal neighbor both orthogonal cells free. Tank radius 18 and tile 40 — passing exactly along the grid line between two solid tiles would clip. So a diagonal move requires both adjacent cells free. 504 cells, 8-neighbours, with a tiny binary heap or just repeated BFS-style array scan (O(V^2) = 504*504 = 250k per path — fine every 15 frames). Simpler: Dijkstra via "bucket" queue since costs are 1, 1.6, 0.6, 6 → integer costs: empty 10, mud 18, boost 3, diagonal 14/25/4. With a bucket queue.

Simplify: 4-connected BFS with weights would be ugly; I'll do Dijkstra with simple array-based selection? Let me do a small binary heap; it's 504 nodes — trivial.

Now, behavior design (FFA, shrinking zone, 13 bots):

Priorities:
1. Survival: dodge bullets, stay in zone, avoid walls.
2. Fire at enemies in range with good LOS and reasonable hit probability; prefer low-HP targets; avoid targets with shield? Actually shield blocks one shot — prefer no-shield targets.
- Rapid fire mode: cooldown scaled 0.5 → can burst.

**A potential strong tactic**: ricochet shots off steel walls — bullets bounce once off steel/bounds. Using bounces adds complexity; I'll compute LOS-based shots only with full trace including bounce. Let me do a simulation: candidate fire solutions: direct, and one-bounce off walls. To pick one, I aimed at a point P on each wall, reflection: aim at point Q = mirror of target's predicted position across the wall line. For boundary walls only (x=0, y=0, Hit probability is lower; I iterative refine by simulating the bullet step-by-step and recording the hit (any tank or brick gets hit first).

Better approach for one-bounce: for each of the 4 boundary walls and interior steel walls... too complex for round 0. Also bullets don't Agner's own bullet can't hurt the shooter ("炮弹 not 伤发射者"). "炮弹不伤发射者" — bullets don't hurt the shooter, so no self-damage risk from bounces. So bounce shots are free to try. Only cost is cooldown. If no direct LOS, with nothing better to do, spend shots on bank shots with low hit probability. P(hit) for a moving target 36px diameter, target moving at ≤105 px/s, a flight time of ~1s → uncertainty. Hit rates in such games are often low. Cooldown is 16ms/frame time budget.

Also note others' bullets: `bullets` array includes all bullets (full vision). Dodging: compute for each bullet whether its trajectory (straight line, including one bounce) passes near me within a short horizon. Predict bullet motion with bounces — step simulation up to ~0.5s ahead; check min distance to my future positions. if min distance < threshold → dodge perpendicular to the bullet's direction.

Dodge: I need to handle the walls. Blend: desired velocity vector → convert to drive command: compute the heading to steer toward desired velocity dir; if the reversing. Reverse speed unknown; I'm not sure reverse speed is how the engine handles it; assume it's full speed (maybe slower). If the bullet is coming roughly head-on from the front, speed up or slow down (move forward/backward) along the heading; the best lateral offset achievable within time t: tank can turn 3. 8 rad/s → turning 90° takes 0.41s. Bullet from 400px away arrives in 1.1s; from 150px in 0.4s. So dodging close shots is hard; the dodge is mostly relevant for medium range. Strategy: keep moving (strafe-like by oscillating heading), keep distance ~250-400px from targets, and stay near steel walls/bricks for cover? In the open map, dodging matters most.

Let me now define movement as: a desired heading (unit vector) + throttle. Implementation: 
```
let err = normAngle(desiredHeading - self.angle);
turn = clamp(err*2.5, -1, 1);
move = (|err| < 1.6) ? throttle : throttle*0.3 ; // still creep forward while turning
if |err| > 2.2 → reverse instead: turn toward err-π, move negative.
```
Actually in close-quarters dodge, reversing is valuable: if the desired heading is behind me, reverse at full speed (if reverse is full speed). I'll use reverse when |err| > ~2.0 rad to save time, unless I'm backing into a wall (check by sampling point behind).

Obstacle avoidance: sample points ahead at dist 30 and 60 px along heading; if solid (accounting for radius 18), steer away: add a repulsion. I'll do a "wall repulsion" using the grid: for cells within ~2 cells around me that are solid, compute the closest point on the cell rectangle to my position, then repulse force ~ k/(d+eps)^... Combined with path following to avoid local minima: path from BFS gives the next waypoint; stick to it unless danger.

Stuck detection: if |move command| > 0.5 for 0.5s and displacement < 8px → stuck: reverse for 0.4s with a turn, then re-path.

Pickups: heal when hp < ~70; shield always valuable; rapid valuable. Go for a pickup if within reasonable distance, not into danger (check enemies near it), and inside the zone.

Zone: target position must be inside zone with margin. Zone radius at tick t: r = max(55, 665.7 - 6 * t/60). From frame 0 shrinking. At t=0 the radius 665.7 covers... the center is (560,360); the corner distance is sqrt(560²+360²) = 665.7. So initially the whole map is in the zone. After 75s: 215.7. So the zone shrinks by 8 px per second... wait 6 px/s. After 10s: 605.7 — the corners start being out: corners are at 665.7. After 30s: 485.7. After 50s: 365.7. After 60s: 305.7. After 75s: 215.7. So the effective fight area is the central disc. The center pickup (heal) is at (560,360) — the exact center, which stays in the zone forever. Staying near the center is strategically right: at the end only the center region matters. But everyone will converge to the center; the center is a kill zone. A reasonable strategy: hover around r ≈ 100-200 from center, moving.

Map specifics are unknown (grid given at runtime). "十字要塞" (#0): probably a cross of steel walls. "砖墙迷宫": bricks. "空旷狙击场": open. "四象限据点": four quadrant... the hill isn't active in ffa probably.

Scoring: kills give +1 each, placement matters: with N=13, 1st gets 13, k-th gets 13-k. Kills +1. So survival matters most (each place up is +1), kills +1. So a kill is worth about one place. Reasonable to be opportunistic: take shots, but not trade HP unnecessarily. Third parties: finish low-HP targets.

Also "到时存活车优先" if the time runs out.

Firing logic: 
- Compute intercept point for each enemy: solve quadratic: |P + V t - M| = bulletSpeed * t.
- Simulate the bullet path with bounces (step 4px, the engine uses bulletStep 4) until reaching flight time; if it hits a brick/steel (before) or other tank... I'll check for solid walls only (and the bounce off steel/boundary) up to the target distance. If the path is clear up to the target point → fire. Also consider that the target may move; aim at the intercept point. Add aim tolerance: turret must be within ~0.03 rad of the aim angle to fire (otherwise wait). Turret turn rate 6.5 rad/s = 0.108 rad/frame; so waiting for a frame costs little.
- Lead the target's velocity with some smoothing: use (vx,vy) directly.
- Choose the best target: score = 1/(dist) * (hp<28? bonus) * (no shield bonus) * (enemy aiming at me? no). Prefer the nearest visible.
- Don't waste shots at a shielded enemy unless nothing else — a shield is consumed by one hit, which is still useful (strips shield). Fine.
- Fire when |aimError| < 0.05 and path clear.

Also enemy velocity from state (vx,vy). Tanks have momentum? Possibly with acceleration. The lead might overshoot; could scale the lead by 0.8. I'll use a full lead with iterative check of the hit probability: estimate target's possible displacement = tankSpeed * flightTime; P(hit) rough estimate ~ clamp(1.5* (tankRadius)/(tankSpeed*flightTime))... I'll simply set: fire if flight time < 1.3s or the target is close; for long shots (open map), shots every 0.82s cost nothing except revealing position. In FFA with 12 others, ammo is free. The only downside: none really (no friendly fire in FFA since all are enemies — "friendlyFire": false refers to the same-model team; "同模型友伤" — interesting! "friendlyFire(同模型友伤)" means bots of the same model (same botId?) are on a team?? "team" field exists, allies[] are "全部存活队友". In FFA, maybe each is its own team, or maybe bots of the same model (e.g., multiple instances of GLM) are teammates! "你是 GLM 5.4（glm-5-4）。同场还有 12 位车手" — 13 tanks; there may be multiple instances of the same model, which are allies (same model no friendly fire). So I must respect `allies` and team: don't shoot allies, bullets don't damage them. And my bullets pass through allies? "炮弹不伤发射者" and friendlyFire false → bullets don't hurt same-model bots. But they may block? Probably pass through or are absorbed. I'll avoid firing if an ally is on the path (to be safe treat as a blocker).

Allies info: use `allies` array for positions. Enemies list: only "视野内存活敌人" — full vision so all.

Important: state.enemies might be undefined if no enemies; guard everything with `|| []`.

Team play: if I have allies (same model), coordinate lightly: e.g., don't all chase the same pickup (hard to coordinate without comms; use the id order: if a closer ally exists to a pickup, skip it — allies' intent unknown but distance-based heuristic is fine).

**A subtle scoring point**: "N 车首名得 N 分" — N = number of tanks (13)? Per match (4 matches). Total across matches.

Let me now also think about the say: optional, ≤24 chars. Could use it for signaling to allies (same-model teammates can read my say!). E.g., say "GLM 集中中心" — allies (other GLM instances) might read `say` and coordinate if they also parse it. In round 0, no protocol exists; other GLM instances run the same code I submit (presumably each has its own controller though — "车归你开" each writes their own). Maybe they all get the same prompt but produce different code. Not reliable. Skip the protocol but maybe emit a simple status. I'll put say sparingly: when I kill someone or pick something up. Keep it simple: say on kill: "GLM 收头" etc. Hmm, say floats over the turret; purely flavor. I'll include a few for fun. Must ensure the string length ≤ 24 chars.

Now, the 16ms budget: 504-cell Dijkstra each frame is fine, but I'll cache paths and re-plan every 12 frames or when the target moves > 40px. Also limit enemy loops (12 enemies × bounce simulation) — fine.

Now write the code carefully. No external deps. Must be robust to missing fields.

```javascript
'use strict';
const TAU = Math.PI*2;
function norm(a){ while(a>Math.PI)a-=TAU; while(a<-Math.PI)a+=TAU; return a; }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function dist(ax,ay,bx,by){ return Math.hypot(ax-bx,ay-by); }
function lerp(a,b,t){ return a+(b-a)*t; }

// module-level caches
let plan = { tick:-999, path:[], goal:null, goalKey:'' };
```

Wait: is the controller expected to be a module with `think(state, memory)` as a global function? "入口 think(state, memory)". Previous rounds? This is round 0 — from scratch. I'll define `function think(state, memory)` at top level, plus helper functions and module-level variables (may or may not may not persist; if the sandbox re-evaluates the module per call, module-level variables reset; so keep everything in `memory` to be safe, and only use module-level for pure function caches keyed by something). I'll store state in `memory` primarily.

Let me write:

```javascript
'use strict';

const DT = 1/60;
const TANK_R = 18, BULLET_R = 3, TANK_SPEED = 105, BULLET_SPEED = 360, COOLDOWN = 0.82, TANK_DAMAGE =  module constants are fixed but "以当帧值为准" → read from state.rules and constants at runtime with defaults.

let cachedRules = null;
function getRules(state){
  return { speed: (state.rules && state.rules.tankSpeed) ?? 105, ... };
}
```

Note: `rules` contains maxHp, tankSpeed, bulletSpeed, cooldown, damage, bounces, shrinking, vision, autoPickups, timeout — not tankSpeed! Hmm: "rules 有 maxHp,tankSpeed,cooldown,damage,bounces,shrink..." yes tankSpeed is in rules. Good. Pickup effect: heal 40% max HP; rapid: cooldown×0. flag on self.rapid (remaining time? or boolean?). Probably remaining seconds or boolean. I'll treat truthy as active.

Self fields: id, botId, name, color, team, role, radius, copied from my earlier note — now define the actual code.

Helpers on state:

```javascript
function tiles(state){ return state.arena.tiles || {empty:0,steel:1,brick:2,mud:3,boost:4}; }
function cellAt(state, c, r){
  const a = state.arena;
  if(c<0||r<0||c>=a.cols||r>=a.rows) return 1; // steel outside
  return a.grid[r][c];
  catch → 1
}
```

Durability: bricks lose 1 per hit; 3 hits to destroy. Shooting bricks to open lines.

The enemy distance vs my angle to enemy: a danger metric.

**Dodge logic detail**: For each bullet not mine (bullet.owner !== self.id) — wait, in FFA are bullets from allies harmless? "friendlyFire": false → ally bullets don't dodge them. friend = (b.team === self.team) (teams might be the same for same-model bots). If teams are all unique per tank, b.team !== self.team → all hostile. But careful: if `team` is undefined, b.team === self.team would be true for all (undefined === undefined)! Guard: treat as friendly only if team is not nullish and equal, and owner !== self.id.

Simulate the bullet: position (x,y), velocity (vx,vy), bounces used `bounces`, maxBounces. Step 6px along; each step: check wall: sample the cell at the center; if steel → reflect about... determine the reflection axis: compare the previous position's cell: if the row changed → hit horizontal surface → reflect vy; if the column changed → reflect vx; if both → reflect both. If brick → stop (absorbed, damage brick). If out of bounds → reflect (bounces if bounces<maxBounces) else remove. Time limit: 0.9s ahead (≈ 54 steps of 6px). At each step, distance to me: threat if d < TANK_R + BULLET_R + margin(6) = 27px. But I'm moving; approximate: consider the bullet path relative to my current position, plus a predicted position drift. Simpler: compute the closest approach of the bullet path to my current position and to my position 0.3s ahead (x+vx*0.3). If either is < 27 + (ta < 0.6 ? 0 : 10)... let me define the threshold decreasing with time-to-approach: need(ta) = 24 + ta*45 (at ta=0.5 → 46px, at ta=1 → 69px): the further in the future, the bigger the lateral room I could have. Only consider ta < 1.0s.

Dodge direction: the sign of the cross product of the bullet's velocity and (me - closest point) tells which side I'm on → move further to that side. Perpendicular unit vector n = (-bvy, bv)/|bv| * sign. Desired velocity = n * speed. If I'm nearly on the exact line (|cross| tiny), choose the side toward the zone center or away from walls.

Also enemy tanks' potential shots: tanks facing me within range with LOS: "aiming at me" threat → keep moving; a general strafe behavior when an enemy has LOS to me: oscillate lateral movement relative to the enemy direction. I'll incorporate: when in combat (target within 500px with LOS), the base movement is orbit/strafe at a preferred range R_pref = 260: if dist > R_pref+60 → approach; if < R_pref-60 → retreat; else strafe sideways with a direction flip every ~1.2-2s (pseudo-random), plus the wall avoidance. The dodge vector overrides with high weight.

Mud: avoid mud cells in pathing (cost) and in local steering (minor).

Pickup: worth pursuing if: (heal && hp < 62) or shield/rapid always if within 450px and not much danger; also contest the center heal early? The opening heal at the exact center (560,370)... (560,360) — all bots probably rush it. Early game everyone is at full HP, heal is useless at full HP (heal 40% of max → capped at max; picking at full HP wastes it). Others will grab it anyway. I'll go for the shield at (220,360) if I'm on the left side; rapid at (900,360) if on the right; else hold position ~200-300px from center on my side, engage targets.

Early game positioning: stay at distance ~280 from the center, in cover if available, sniping. As the zone shrinks: keep within zone radius - 60. Final phase (radius < 250): everyone's in the middle; fighting is inevitable. With 100 HP and 14 damage → 8 hits to kill. The rapid-fire pickup doubles DPS. The shield absorbs one.

Late game: when the zone is small, being at the center-ish with continuous strafing is the best. Also the out-of-zone enemies take 8 HP/s; target them.

Also potential: pushing enemies out of the zone? No pushing in this game.

**HP management**: If hp ≤ 30 and no heal available → play more evasively: keep max range, use cover. When hp is low and a heal exists → go get it, dodging.

**Reverse speed**: unknown; I'll assume the reverse is similar; use it only for short durations.

**Bounce shots**: implement candidate generation:
1. Direct: intercept point.
2. One-bounce: for each of the 4 walls, the mirror image of the target intercept point across the wall line: x = -Tx (for the left wall), etc. Aim at the mirror point; then simulate the bullet with bounces (my bullet sim handles reflections) and check whether it reaches the target point within the tolerance before hitting a brick or exceeding the target distance. Since the intercept is computed for the direct distance but the bounce path is longer, re-iterate: compute the path length L of the bounce route (dist(me, bouncePoint) + dist(bouncePoint, target)), flight time t = L/BULLET_SPEED, recompute the target's predicted position at t, re-mirror, repeat 2 times. The bounce point: the intersection of the line from me to the mirror point with the wall. For interior steel walls (the map's cross fortress), the walls are tiles; a mirror approach for tile arrays is messy; only use the 4 boundary walls + maybe skip interior. Fine: boundaries only, and only when the target isn't directly visible, or when the direct shot's hit chance is poor. Also try "steel tile" bounces: for each steel cell near the line... skip.

Since bullets can bounce once (maxBounces=1), a one-bounce shot is possible. The simulation will validate it. Only fire bounce shots if the sim says the bullet arrives within ~14px of the predicted target point and the flight time < 1.0s, and cooldown would otherwise be idle for a while (i.e., only when no direct shot is available) — and no risk: since bullets can't hurt me. But could hit an ally — friendly fire off, fine. Could break a brick — fine.

Hmm, one more consideration: does a bullet hitting a brick reduce its durability and get absorbed: yes. So shooting bricks near enemies opens lines. If an enemy is behind a brick wall (brick durability 1-3), shooting it 3 times opens the line; I'll not specifically target bricks, but the sim-based fire filter blocks shots at bricks. Let me add: if the direct line is blocked by brick only (no steel) and the enemy is stationary-ish behind a thin brick (1 cell), shooting the brick is a valid tactic to open a lane — only if I'm idle (no direct target) and the brick count on the path ≤ 2. I'll include it as a low-priority "breach" behavior: aim at the brick center on the line; the brick is destroyed after 3 hits. Hmm, that's 3 shots = 2.5 s, giving away my position; enemies behind bricks are often also camping. Moderate value; include with a condition: the blocked line has exactly one brick cell and the enemy is within 450px.

Simplify: skip the breach for round 0? It's cheap to implement: when the best direct candidate is blocked by exactly one brick cell, fire at that brick cell center if the turret is aligned. I'll include it — but only when there's no clear direct shot this frame.

Hmm, wait. Also "极速" might be a speed boost rather than rapid? Pickups: "heal, rapid, shield" — the three opening pickups: 维修包 = heal, 护盾 = shield, 极速 = rapid (cooled "rapid" = 缩短冷却). OK, assume so. If it's actually a speed boost type unknown, my code handles type by name: 'heal' | 'rapid' | 'shield'; unknown types → ignore.

**Turret aim when no target**: point toward the nearest enemy's predicted position anyway (pre-aim), so when LOS opens I fire immediately.

**Movement: blend of steering vectors**
- w_goal: toward the path's next waypoint (if path exists) or directly toward the goal point, weight 1.0.
- Wall repulsion: for solid cells within 2 cells (80px) around me, closest point on the cell rect → push away with weight (2.2 * (70 - d)/70)^2 if d<70.
- Dodge: weight 4 (overrides).
- Separation from other tanks (enemies and allies): avoid bumping: weight 1.5 if within 70px.
- Zone: if outside the zone (dist to center > radius - 40) → strong pull to the center weight 3.
- Combat strafe: weight 0.8.

Then convert to move/turn.

Then the "don't drive into a wall" check: sample the point 28px ahead along the chassis heading; if solid → cut move (move = 0 or reverse).

Path planning: Dijkstra from the goal cell to all cells (a full field) — then the next step from my cell is the neighbor with the lowest dist. That's the cleanest: one Dijkstra from the goal gives the flow field; the waypoint = the cell center following the gradient 2-3 steps ahead. Passable cells: not steel, not brick (brick with durability>0). Brick cells could be passable at a high cost (shoot through)... no. Mud cost higher.

Goal selection (priority):
1. Dodge (no path needed).
2. If a pickup is targeted → the pickup's position.
3. Combat: the position relative to the target: the orbit point. Compute directly (no path) but if the straight line to it is blocked, use the path toward the target's cell and stop at the range.
4. Default: the anchor point: inside the zone: center + (my current direction from center) * min(150, zoneR - 80)... Let me define the anchor: the point on the ray from the center through me at distance dA = clamp(zoneR*0.45, 60, 220) from the center. As the zone shrinks, I move inward smoothly. If I'm outside the zone → move toward the center directly (with path).

Also the "cover" concept: skip for round 0.

The time budget: Dijkstra per frame is OK (504 cells), but I'll re-run when the goal cell changes or every 10 frames.

Danger evaluation for pickups: count enemies within 200px of the pickup with hp > mine... keep simple: skip a pickup if an enemy is closer to it than me by > 80px and its hp > 40 (they'd get there first / I'd fight at a disadvantage). Heal with hp<70: go anyway unless it's far (>500).

Let me also handle the `memory` object for persistence: memory.strafeDir, memory.strafeUntil, memory.stuckTimer, memory.lastX/lastY, memory.path, memory.pathTick, memory.lastSay, etc.

**Fire decision specifics**:
- `fire` only if self.cooldown <= 0 (field cooldown — remaining seconds presumably; might be "ready" flag; treat numeric ≤ 0.02 or falsy as ready. If it's undefined, just fire when I want).
- Aim tolerance: |norm(aimAngle - self.turretAngle)| < 0.06 → fire. Since turret turn is 6.5 rad/s = 0.108 rad per frame, the worst-case wait is one frame. But does the engine apply my aimAngle instantly or slew? "aimAngle 是炮塔世界角" with turretTurnRate 6.5 → slews toward it. If I output aimAngle beyond the slew rate, it moves at max rate toward it. So I always output the desired aim and fire only when aligned. But will the engine fire along the turret's current angle (after slew) — presumably after updating the turret this frame. I'll assume firing happens along turretAngle after this frame's slew. So the condition: |norm(desired - turretAngle)| ≤ 6.5*dt + small = 0.118 → then this frame the turret reaches the desired → fire. To be safe use ≤ 0.09.

- Target lead with velocity: t from the quadratic; clamp t ≤ 1.6s. If the target is moving erratically, lead with factor 0.85.

- Hit probability gate: lateral uncertainty u = 105 * t * 0.5 (assume the target may change direction); hit prob ≈ clamp((TANK_R+BULLET_R) / (u + TANK_R), 0.1, 1) roughly. Fire if the estimate ≥ 0.25 or dist < 200. Since shots are free, lower the gate to 0.2 when no better option. Also don't fire when an ally is within the corridor (check allies' positions relative to the line: distance from ally to the line segment < 22 and the ally is between me and the target).

Hmm, also what about the enemies' "hit" / "flash" fields: flash = fired recently; hit = was hit recently. `recoil`. Not needed.

**Self-preservation when targeted**: if an enemy has turretAngle pointing at me within ±0.15 rad and within 500px with LOS → "incoming threat" → trigger a strafe direction change immediately (sidestep). Also use bullets' dodge.

**Zone edge and walls**: some maps may have walls inside the zone; fine with pathing.

**Enemies outside the zone**: ignore chasing them; shoot if LOS.

**Low HP retreat**: when hp < 35 and no heal: anchor further from the enemies: the anchor = the point in the zone farthest from the nearest enemy (sample 16 directions at radius dA, pick the max min-distance to enemies and with a clear path). This "kite" logic is a nice general anchor selector: choose among candidate anchor points (16 angles × 2 radii) the one maximizing: min distance to enemies (cap 500) + zone margin + small penalty for mud/blocked. Use every 20 frames. I like this: a "safe anchor" approach. Score = minEnemyDist (capped at 420) - (path blocked? 200: 0) - mudPenalty. But staying too far from enemies means no kills; moderate: the preferred fighting range is ~300. Score = -|minDist - 300|... Hmm, for HP-high: prefer anchor with min enemy dist around 280-350; for HP-low: prefer max distance. Let me define desired D_pref = hp > 60 ? 300 : 420. Score = -|minED - D_pref| * 1.0 + zoneMargin bonus; and the anchor must be within the zone (radius - 50) and reachable (cell passable).

But also the target selection for shooting is independent.

Alright, also the opening: 3 pickups at fixed positions; I'm spawned somewhere random. First 7 seconds: go for the shield (220,360) if I'm in the left half, rapid (900,360) if in the right half, and the heal at the center is useless at full HP — but grabbing it denies others... heal at full HP is wasted (maybe it's not picked up if autoPickups... "autoPickups": true means automatic pickup on proximity; at full HP it may still be consumed). Denying the center heal to the enemy has some value but I'd be in the crossfire of everyone. Skip; go for shield/rapid depending on my side, then anchor.

Priority of pickups: shield (blocks one hit = 14 HP effective) and rapid (8s of double fire = up to ~10 extra shots → potentially 140 damage if hits). Rapid is offensive; the shield defensive. Both equal; take the nearer.

Now, the per-frame flow:

```
think(state, memory):
  m = memory (ensure object)
  S = state.self; if(!S) return {move:0,turn:0,fire:false}
  rules = read
  enemies = state.enemies||[]; allies = state.allies||[]; bullets = state.bullets||[]; pickups = state.pickups||[]
  zone = state.zone
  // 1. update memory: stuck detection
  // 2. threat: bullets → dodge vector
  // 3. choose goal point
  // 4. steering vector = sum
  // 5. convert to move/turn with wall check
  // 6. fire control
  // 7. say
```

Bullet sim function `traceBullet(state, x, y, vx, vy, bounces, maxB, maxDist, opts)` returns {hitWall: 'brick'|'steel'|null, points:[...]} — for threat detection, I need the positions over time: return an array of sample points with times. For the fire-path check, I need the first blocking cell. Write one function that walks and calls a callback per step, returning the result. Keep steps at 6px: 360px/s * (1/60) = 6px per frame; so each step = 1 frame. 

```javascript
function walkBullet(state, x, y, dx, dy, b0, maxB, maxSteps, cb){
  // dx,dy unit
  const T = tiles; 
  for(let i=0;i<maxSteps;i++){
    const nx = x + dx*6, ny = y + dy*6;
    // boundary
    let bounced = false;
    if(nx < BULLET_R || nx > W - BULLET_R){ dx = -dx; bounced = true; } 
    ...
```
Need care: reflect at the boundary with position clamping. Then the cell check: c = floor(nx/40), r = floor(ny/40); tile = grid[r][c]; if steel: determine the normal by checking the previous cell: if the cell column changed → reflect dx; if the row changed → reflect dy; if neither changed (e.g., entered a steel cell from... can't be) → reflect both. Then recompute the position: reflect the position about the cell edge. If brick → cb('brick', cell) and stop. If bounces > maxB → stop (the bullet dies on the wall hit). Hmm: "最多反弹 1 次" — a bullet with bounces == maxBounces hitting a steel wall → destroyed.

With bullet radius 3, the corner cases are approximate; fine.

For threat: for each hostile bullet, walk up to 60 steps (1 s), each step compute d = distance from the bullet to my predicted position at that time (me + my velocity * t — I may change, but use the current velocity): if d < need(t) → threat with the lateral side sign. I'll record the minimal (d - need) event.

For my fire-path: walk from the muzzle to the target's total distance; if a brick/steel blocking occurs before reaching the target's distance (minus 20px) → blocked (record the type and the cell). For bounce shots, the walk handles the reflection; the check is whether the walk reaches the target point: compute the distance from the bullet position at each step to the target's predicted point; the min distance < 16 → success.

Also, the bullet spawn position: the muzzle at the turret angle, inset 1 + radius: x = S.x + cos(a)*(18+1)... "muzzleInset":1 → bullet spawns at radius + 1? I'll spawn at S.x + cos*(S.radius + 4).

Bullet speed direction: the turret angle at fire time.

Then the sim for the direct shot is trivially the straight line; use the walk with maxB=1 anyway (if a direct path is blocked by steel but a bounce would still arrive, the walk detects it).

Now the intercept: 
```
function intercept(sx, sy, tx, ty, tvx, tvy, bs){
  const rx = tx - sx, ry = ty - sy;
  const a = tvx*tvx + tvy*tvy - bs*bs, b = 2*(rx*tvx + ry*tvy), c = rx*rx + ry*ry;
  let t;
  if (Math.abs(a) < 1e-6) t = -c/b (if b≠0) else sqrt(c)/bs;
  else { const disc = b*b - 4*a*c; if(disc<0) return null; t = (-b - sqrt(disc))/(2a) → pick the smallest positive root. }
```
Solve: a t² + b t + c = 0 with a = |v|² - bs² (< 0 since bs > tank speed), roots t = (-b ± sqrt(disc)) / (2a); since a<0, the larger root is (-b - sqrt(disc))/(2a). Take the smallest positive: check both.

The aim angle: atan2(ty + tvy*t - sy, tx + tvx*t - sx).

Fire path check: the walk from the muzzle in direction (cos a, sin a) for steps = ceil(dist/6) + 3, where dist = distance to the predicted target point; if the first blocking event occurs at a traveled distance < dist - 14 → blocked.

Also the "ally in the corridor" check.

Additionally check that no *other* enemy is… no, hitting a different enemy is fine.

For bounce shots: candidate mirror targets across the 4 boundary walls: left: (−Tx, Ty), right: (2W − Tx, Ty), top: (Tx, −Ty), bottom: (Tx, 2H − Ty). For each, the direction = toward the mirror; the walk distance = |me→mirror|; validate via the walk: the min distance of the walk positions to the actual predicted point (Tx,Ty) < 15 and total time < 1.0 s. For the moving target, recompute once: the path length L → t = L/360 → the new predicted point → the new mirror. 2 iterations. Only attempt when no direct shot was fired for the last 1.0 s (memory.lastShotTick) and a direct LOS is unavailable. Also require the target within 520px direct distance.

Hmm, also interior steel walls could be used but skip.

Now the say: on kill detection: self.kills increased → say "GLM 收下人头" (≤24 chars OK). On pickup: skip. Default: no say (undefined) to save.

**Stuck handling**: memory.stuck: if |move|>0.3 and the speed (|v|) < 15 px/s for > 0.6s → stuck mode for 0.5 s: move = -1, turn = ±1 (random side stored). Also when in stuck mode, ignore the normal steering.

Also if I'm ramming an ally... same.

**Converting to the chassis**: 
```
let err = norm(atan2(vy,vx) - S.angle);
let turn = clamp(err*3, -1, 1), move = 1;
if (Math.abs(err) > 2.3 && !dodgeUrgent) { // reverse
   turn = clamp(norm(err - Math.PI)*3, -1, 1); move = -1;
}
if (Math.abs(err) > 1.2) move *= 0.5;  // slow while turning sharply
```
Hmm, but for dodging, turning takes time; with a 90° turn taking 0.41 s. Alternative: pick the dodge side to minimize the required heading change: both perpendicular sides are equally distant (90°) from the bullet's line... but relative to my heading the two sides differ: one may be 90°+θ, the other 90°−θ; choose the one with the smaller |err| — when I'm facing the shooter (the bullet coming head-on), both are 90°. When I'm moving parallel to the bullet's line (e.g., the bullet from behind), one side is 90°... if the bullet comes from behind along my heading, the perpendicular is ±90° either way. If the bullet comes from the front-left at 45°, the sides are at 45° and 225° (reverse+turn) → choose 45°. OK: choose the side with the smaller heading error, ties broken by the zone center direction.

Also the alternative dodge: speed change. If my heading is nearly parallel to the bullet's line (|err to bullet line| < 0.4 rad) and the bullet is coming from the front → speed up (it'd pass behind), from behind → also... if the bullet comes from behind along my heading, speeding up reduces the relative closure, but the bullet is faster (360 vs 105) so it still catches up: the bullet travels 6px/frame vs me 1.75px/frame. Being aligned on the line means it hits eventually unless I turn. So the lateral dodge is always needed; but speeding up buys time: at 1.75px/frame extra separation per frame... negligible. Keep it simple: the lateral dodge with full throttle, and prefer the side with the smaller error.

Additional protection: the "pre-dodge": enemies with LOS at 200-500px whose turret points at me within 0.2 rad → high threat → force a strafe flip now and move at full throttle perpendicular. Combined with the bullets' dodge, decent.

The anchor and combat movement: when no bullet threat:
- If the target (selected enemy) exists with dist < 550 and LOS: combat strafe: maintain range [220, 380]; lateral strafe direction flips every 0.9–1.8 s (random, stored), flip also when blocked by a wall ahead.
- Else: go to the anchor via the path.

Let me define the steering vector as the sum of weighted unit vectors; then the final heading = atan2.

Wall sampling ahead: point P = me + heading*30 (and 55): if solidAt(P) (considering radius: check the 3 points: P, P ± perpendicular*16) → reduce move to 0.3 if the near point, and try the steering's wall repulsion to rotate. If both near and far blocked → move=0.

solidAt(x,y): cell tile is steel or brick (durability>0).

The path: Dijkstra from the goal cell; the cost to enter a cell: empty 1, mud 2.2, boost 0.6; diagonal: ×1.414 and requires both orthogonal neighbors passable. Then from my cell, look at the neighbors for the min dist; the waypoint = that cell's center; if my cell == the goal cell → the waypoint = the goal point. To smooth: lookahead 2 cells if the straight line from me to that cell center is clear (sample the line every 10px with a radius check via 3 offset lines?). The line-clear check with radius: sample points every 8px, and check solidAt for the point and the points offset ±14px perpendicular. OK.

Dijkstra implementation with a bucket queue: the costs scaled ×10 to integers: empty 10, mud 22, boost 6, diag 14, etc. Buckets up to maybe 2000; use a simple binary heap instead — simpler to write correctly. Let me write a tiny heap.

Actually simpler: since the grid is 504 cells, a naive O(V²) Dijkstra: loop: find the unvisited min (504 scans) → 504×504 = 254k operations per plan; run every 12 frames → fine (<2ms). But let me do the bucket approach anyway... the naive is the simplest and robust. I'll go naive with typed arrays? Keep it plain.

Hmm, 16 ms limit per frame; naive 254k simple ops ≈ 1ms. OK.

The anchor selection every 15 frames: 16 angles × 2 radii = 32 candidates; for each: the min distance to enemies (12) → 384 ops. Trivial. Also the "reachability": check the line of sight from me to the anchor (clear) else rely on the path (if the Dijkstra dist is Infinity → unreachable → penalize).

I need to be careful about the amount of code; aim for ~450-550 lines. Let me write it all now, carefully.

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;

function na(a) { a = a % TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function rnd(m) { // deterministic pseudo-random from memory
  m.seed = (m.seed * 1103515245 + 12345) & 0x7fffffff; return m.seed / 0x7fffffff;
}

function think(state, memory) {
  const m = memory || {};
  const S = state && state.self;
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  if (!S || S.hp <= 0) return out;
  m.seed = (m.seed === undefined ? (S.id ? String(S.id).length * 7919 + 17 : 12345) : m.seed) >>> 0;
```
Hmm, simpler: m.seed = m.seed || (Math.floor(S.x*7 + S.y*13) + 1).

Rules:
```
  const R = state.rules || {};
  const C = state.constants || {};
  const SPD = +R.tankSpeed || 105, BSPD = +R.bulletSpeed || 360, COOL = +R.cooldown || 0.82;
  const BMAX = (R.bounces === undefined ? 1 : +R.bounces);
  const TSPD = +C.turretTurnRate || 6.5, CT = +C.chassisTurnRate || 3.8;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const A = state.arena || {width:1120,height:720,cols:28,rows:18,tileSize:40,grid:[]};
  const W = A.width || 1120, H = A.height || 720, TS = A.tileSize || 40, COLS = A.cols || 28, ROWS = A.rows || 18;
  const TL = A.tiles || { empty:0, steel:1, brick:2, mud:3, boost:4 };
  const grid = A.grid || [], dur = A.durability || [];
  function tile(c, r) { if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return TL.steel; const row = grid[r]; return row ? row[c] : TL.empty; }
  function solid(c, r) { const t = tile(c, r); return t === TL.steel || (t === TL.brick && !((dur[r] && dur[r][c]) === 0)); }
```
Hmm, for brick: grid says brick; durability gives the remaining; if durability is 0 the brick is gone (the grid may update to empty). Treat brick with durability 0 as empty only if the durability array exists. Let me write: `if (t === TL.brick) { const d = dur[r] ? dur[r][c] : undefined; return d === undefined || d > 0; }`.

```
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
```
Boundary: outside → steel → solid. Good.

Bullet walk:

```
  function walk(x, y, dx, dy, b, maxB, steps, cb) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * 6, ny = y + dy * 6, hit = false;
      if (nx < BR) { nx = BR; dx = -dx; hit = true; } else if (nx > W - BR) { nx = W - BR; dx = -dx; hit = true; }
      if (ny < BR) { ny = BR; dy = -dy; hit = true; } else if (ny > H - BR) { ny = H - BR; dy = -dy; hit = true; }
      if (hit) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; x = nx; y = ny; if (cb && cb(nx, ny, i)) return {end:'cb', i}; continue; }
      const pc = Math.floor(x / TS), pr = Math.floor(y / TS), c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== pc || r !== pr) {
        const t = tile(c, r);
        if (t === TL.steel) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          if (c !== pc && r !== pr) { dx = -dx; dy = -dy; } else if (c !== pc) { dx = -dx; } else dy = -dy;
          // stay in the previous cell
        } else if (t === TL.brick && brickAlive(c,r)) { return { end: 'brick', x: nx, y: ny, i, c, r }; }
        else { x = nx; y = ny; }
      } else { x = nx; y = ny; }
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
```
Careful with the steel reflection: when entering a steel cell from the left (c !== pc, r === pr) → the wall is vertical → reflect dx. Position: stay at the old x (the edge), i.e., x unchanged, y = ny. Next step moves away. Good. When the bullet enters a steel cell diagonally (both changed) → could be a corner: reflect both. Fine.

Note the boundary: when the bullet bounces off the boundary, if b >= maxB → ends. Good.

Threat detection:

```
  const myTeam = S.team;
  function hostile(b) { return b.owner !== S.id && !(b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam); }
```

For each hostile bullet: dirx = b.vx/len. Walk up to 54 steps with a callback computing: t = (i+1)/60; the predicted my position: px = S.x + S.vx*t*0.8, py = ...; d = hyp(x-px, y-py); need = TR + BR + 4 + t*50; if d < need → record threat {d, need, i, side}; return true (stop). Also stop early if the bullet is moving away and d > 200 (optimization: skip).

Side: cross = dx*(S.y - by) - dy*(S.x - bx) (the sign of which side I'm on relative to the bullet's direction, in screen coords (y down)). The perpendicular pointing toward me: n = (-dy, dx)*sign(cross)... Let me verify: the bullet's direction d = (dx,dy); the left-hand perpendicular in screen coords (y down) is (dy, -dx)? For d = (1,0) (moving right), (dy,-dx) = (0,-1) = up. The cross z = dx*uy - dy*ux where u = me - bullet: for d=(1,0), u = (0,-1) (I'm above, y smaller): cross = 1*(-1) - 0 = -1. The perpendicular toward me is (0,-1) = (dy, -dx) = (0,-1). So n_toward_me = (dy, -dx) * (cross<0 ? 1 : -1). Check: cross=-1 → (dy,-dx)*1 = (0,-1) ✓. So the dodge direction = n_toward_me (further to my side). 

Then the dodge vector = n_toward_me; also a component along the bullet's direction away from it (retreat) adds a little: dodge = n*1.0 + (-d)*0.3.

If no actual bullet threat, but an "aimed" enemy: the pre-dodge: the perpendicular to the enemy→me line, with the side = m.strafeDir.

Steering composition. Let me write the goal/anchor selection:

```
  const Z = state.zone || { active:false, x:560, y:360, radius:1e9 };
  const zx = Z.x ?? 560, zy = Z.y ?? 360, zr = (Z.active === false || !R.shrinking) ? 1e9 : (Z.radius ?? 1e9);
```
Hmm: zone.active might be true with shrinking. Use: if Z && Z.radius is a number and Z.active !== false → use it. If not active → radius 1e9.

The anchor selection:
```
  const zdist = hyp(S.x - zx, S.y - zy);
  const outZone = zdist > zr - 10;
  // candidates
  let best = null;
  if (tick - (m.anchorTick||-99) >= 12 || outZone || !m.anchor) {
     const rad = [Math.min(zr - 70, 140), Math.min(zr - 70, 260)];
     for radii, for k in 0..15: angle = k*TAU/16; px = zx + cos*rad... check in bounds (margin 30) and !solidAt(px,py)
        minED = min over enemies dist; 
        pref = S.hp < 40 ? 430 : 320;
        score = -Math.abs(minED - pref)*1.0 + (dist from me)*0 ... 
```
Hmm, also hysteresis: prefer the current anchor if still valid (add +40 bonus if near the old anchor) to avoid jitter. And the unreachable penalty: skip (the Dijkstra handles it: if no path, fallback to the direct steering).

If no enemies: the anchor = center + my direction * min(zr-80, 150).

Pickup targeting:
```
  let pk = null, pkScore = -1;
  for p of pickups: d = dist(me,p); if (d > 520) continue; if outside zone (dist(p, center) > zr - 20) continue;
     let v = 0; if (p.type==='heal') v = (S.hp < 70 ? 120 - S.hp : 0) ; if 'shield' v = (S.shield ? 10 : 60); if 'rapid' v = (S.rapid ? 10 : 60);
     // competition: the nearest enemy distance to p
     eNear = min enemy dist; if (eNear + 60 < d && S.hp < 60) v -= 40;
     // allies closer
     aNear = min ally dist; if (aNear + 30 < d) v -= 50;
     sc = v - d*0.12; if (sc > pkScore) {pk=p; pkScore=sc}
  if (pkScore < 15) pk = null;
```
Pickups type names: 'heal', 'rapid', 'shield' per the spec.

Goal point = pk ? (pk.x, pk.y) : (combat ? orbit point : anchor).

Combat decision: the target = the best fire target (nearest with LOS within 480px, or the nearest overall within 400). In combat: the desired range 260 (or 340 if hp low); radial component: (d - desired) → if d > desired+70 → toward; if d < desired-70 → away; else 0. Lateral: perpendicular * strafeDir. Combine: the goal vector = radial_unit * clamp((d - desired)/120, -1, 1) + perp * strafeDir * 1.0. No path needed; rely on the wall repulsion + the line-of-sight check: if the straight movement is blocked, the steering will slide along. If the target has no LOS → use the path to the target's position (to get LOS), but stop at ~150px away.

Simplify: in combat mode, if LOS(me, target) is true → the orbit steering; else → the path-follow toward the target (the goal = the target's position) — that gets me LOS eventually. But careful about rushing into an enemy with the path; cap: if d < 160 → stop advancing (move 0 lateral only).

Path following: the waypoint from the Dijkstra flow; the steering = toward the waypoint.

Dijkstra:
```
  function plan(tox, toy) {
    const gc = clamp(Math.floor(tox/TS),0,COLS-1), gr = clamp(...);
    const N = COLS*ROWS; const distA = new Float64Array(N).fill(Infinity); const prev = new Int32Array(N).fill(-1); const done = new Uint8Array(N);
    if (solid(gc,gr)) → find the nearest passable neighbor (search rings up to 2)
    distA[idx(gc,gr)] = 0;
    for (iter<N) { find the min undone; if none or Infinity break; mark done; for 8 neighbors: cost...; relax }
    return {dist: distA, gc, gr};
  }
```
The cost to enter the neighbor cell (c,r): base by tile type: empty 1, mud 2.0, boost 0.6 (and brick passable? no—solid → skip). Diagonal: requires (c0,r) and (c,r0) both passable; cost ×1.414.

Following: at my cell (c0,r0), find the neighbor with the min dist; the waypoint = the center of that cell; extend the lookahead: from that cell again if the line is clear → up to 3 cells. If my cell is the goal cell → the waypoint = (tox,toy).

Cache: m.plan = {tick, gc, gr, dist}; replan if tick - planTick > 15 or the goal cell changed.

Line clear (for a tank radius): 
```
  function clearLine(x0,y0,x1,y1, rad) { const d = hyp(x1-x0,y1-y0); const n = Math.ceil(d/10); const ux = (x1-x0)/d, uy=...; const px = -uy*rad, py = ux*rad; for i in 1..n: x = x0+ux*i*10...; if (solidAt(x,y) || solidAt(x+px,y+py) || solidAt(x-px,y-py)) return false; return true; }
```
With rad = TR - 2 = 16.

Steering sum:
```
  let vx = 0, vy = 0;
  add(vec, w)
  // goal
  // wall repulsion: for cells in [c0-2..c0+2]×[r0-2..r0+2]: if solid: nearest point on the rect → d; if d < 60: w = ((60-d)/60)^2 * 3 → push away (unit from the nearest point to me)
  // tanks separation: for all other tanks (enemies+allies) within 70: w = (70-d)/70 * 1.2 away
  // dodge: w = 5
  // zone: if zdist > zr - 50: w = ((zdist - (zr-50))/50) * 4 toward the center
```
Then if |v| ≈ 0 → hold (move 0) but keep strafing? In combat the goal vector is non-zero, so fine.

Convert:
```
  const mag = hyp(vx,vy); 
  let desired = Math.atan2(vy,vx); let throttle = mag > 0.01 ? 1 : 0;
  if (throttle) {
    let e = na(desired - S.angle);
    let rev = false;
    if (Math.abs(e) > 2.2) { rev = true; e = na(e - PI); }
    turn = clamp(e*2.5, -1, 1); move = rev ? -1 : 1;
    if (Math.abs(e) > 1.3) move *= 0.45;
    // wall ahead check
    const fx = rev ? -1 : 1; 
    ahead = S.x + cos(S.angle)*fx*34 ...; if solidAt(ahead) or the offsets ±14 → move *= 0.2 (let the turn do the work)
  }
```
Hmm: reversing into a wall: the "ahead" check uses the actual direction of travel (fx). OK.

One issue: reverse mode when the dodge is behind me. OK.

Stuck detection:
```
  const sp = hyp(S.vx||0, S.vy||0);
  if (Math.abs(out.move) > 0.5 && sp < 12) m.stuckT = (m.stuckT||0) + dt; else m.stuckT = Math.max(0, (m.stuckT||0) - dt*2);
  if (m.stuckT > 0.5 && !m.unstick) { m.unstick = 0.6; m.unstickTurn = rnd(m) < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) { m.unstick -= dt; out.move = -1; out.turn = m.unstickTurn; }
```
But if a dodge is active, don't unstick-reverse against... fine.

Fire control:

```
  // targets
  let best = null;
  for e of enemies: if (e.hp <= 0) continue; (if same team as me → skip, though the enemies list should exclude allies)
     d = dist; if (d > 620) continue;
     t = intercept(...)
     aim = atan2(...)
     // path check
     const mx = S.x + Math.cos(aim)*(TR+4), my = ...;
     const steps = Math.ceil((d)/6) + 4;
     let blocked = null;
     walk(mx,my,cos,sin,0,BMAX,steps,(x,y,i)=>{ const dd = hyp(x-(e.x+e.vx*t), y-(e.y+e.vy*t)); if (dd < TR + 2) { hitAt = i; return true; } return false; });
     → if res.end !== 'cb' → blocked (res.end 'brick'/'steel'/'wall'); 
```
Hmm: the walk's callback checks proximity to the predicted point at each step: the first time within TR+2 → a hit. If the walk ends without a callback hit → blocked (the end tells what). This handles both direct and bounce (the reflection inside the walk) uniformly. 

But the bounce: if the direct line is blocked by steel, the walk reflects and continues, possibly coincidentally reaching the target — a legit bounce hit. 

The ally check: for allies: the distance from the ally to the segment (me → predicted point) < TR+BR+2 and the projection between 0 and 1 → skip the target (or it's a blocked shot). For bounce shots the corridor is the actual walked path; approximate by checking the ally against each walk point: in the callback, also check the allies: if any ally within TR+BR of (x,y) → mark allyHit. I'll fold it into the walk callback.

Target scoring: sc = 1000 - d + (e.hp <= 14+? finish bonus 150) + (e.shield ? -60 : 0) + (t < 0.5 ? 60 : 0) + (e.hp < 30 ? 60: 0). Also prefer the enemy aiming at me. Choose the max among the non-blocked ones; if none non-blocked → the best blocked one for the breach consideration + the bounce attempts.

Fire condition: chosen target with a clear path, aimErr ≤ TSPD*dt*0.9 (=0.097), cooldown ready, and the hit-prob gate: t ≤ 1.4; and (the direct distance ≤ 450 or t ≤ 1.0). Hmm, in the open map, long shots at 600px take 1.67s; the target moving 105px/s could move 175px; the lead is exact if they move straight; bots often move straight → leads work. OK fire if t ≤ 1.5 always (free).

But wait, there's a subtle cost: the bullets that miss can bounce off the boundary walls and hit allies? No friendly fire. And can hit me? No. So free. Fire at will.

Cooldown: `self.cooldown` — probably the remaining seconds; `<= 0` or `0` means ready. If undefined → ready. 

Breach: if no clear target and the best blocked target's block is 'brick' with d < 420 → aim at the brick hit point (res.x,res.y) → the aimAngle toward it; fire when aligned. This chips the brick; after 3 shots the line opens. OK but the brick could be far from the enemy's line as the enemy moves; fine.

Bounce shot: when no direct (non-blocked) target; for the nearest enemy within 480px: try 4 mirrors. Steps: for it in 0..1: the mirror point M = mirror(P) where P = the predicted position at time t = L/360; the direction to M; L = |me→M|; validate by walking L/6 + 6 steps with the callback checking the proximity to P (the current iteration's P): if hit within TR → success. Since the predicted P depends on t which depends on L, iterate twice. The acceptance: t ≤ 1.1s. Fire if aimErr small.

Hmm, the mirror across the boundary: the bullet's bounce at the boundary happens at BR from the edge; approximately the same.

Also the reflection off interior steel: skip.

Now the turret when no target: aim at the nearest enemy's predicted position (if any) else keep the current angle (aimAngle = S.turretAngle).

Say: on kills: if (S.kills > (m.kills||0)) → say a kill line; store. Keep ≤ 24 chars. Also when hp < 25 maybe say "GLM 还能打". I'll add a tiny set. Fine.

Also `memory` reset per match: fine.

Now the time: Dijkstra every 15 frames + when the goal changes. OK.

Let me also think about the "boost" tiles: speed ×1.45; nice to use in the path cost (0.6). Mud ×0.55 → cost 1.8.

One more important thing: the engine's movement may have acceleration/inertia (vx, vy present). The reversal might be sluggish; whatever.

Potential problem: the chassis turn while stationary; fine.

Another consideration: the map "十字要塞" — likely steel walls forming a cross through the center with the heal at the exact center (560,360) — the center may be inside a steel block?! The pickup at (560,360) is placed there so presumably passable. Whatever; solidAt checks handle it.

The zone center pull: in the late game the zone radius is 215 → the anchor radii: min(zr-70, 140) → 140, and min(zr-70, 260) → 145. Fine.

Edge: the zone min radius 55: the anchor radius min(zr-70, ...) → negative when zr<70 → clamp to ≥ 0 → center. OK.

Let me also consider the enemies' "role": hunter/boss irrelevant in ffa.

Now, about dodging when a bullet threat exists: the dodge weight 5 vs others ≤ 3; also set the throttle to 1 even if turning.

Let me also add the "pre-dodge": enemies with LOS within 420px whose turret angle points within 0.25 rad of me → threat level; if any and no bullet threat → add the perpendicular strafe with weight 1.5 (the side = m.strafeDir) and ensure the strafe flips at least every 1.5 s when threatened.

Strafe flip timing: m.flipAt (tick); if tick > m.flipAt → m.strafeDir = ±1 random; m.flipAt = tick + 50 + rnd*60.

Alright, also the time-left: at the end of the match (timeLeftSec small), survive: stay in the zone; no change.

Potential kill-steal focus: enemies with hp ≤ 14 → one shot kill: the bonus 200.

Let me write the final code. I need to be careful about the correctness of every function. Let me write it fully.

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  out.aimAngle = S.turretAngle || 0;

  const tick = state.tick || 0;
  const dt = (state.dt) || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const SPD = +R.tankSpeed || 105, BSPD = +R.bulletSpeed || 360;
  const BMAX = R.bounces === undefined ? 1 : +R.bounces;
  const TTR = +C.turretTurnRate || 6.5;
  const TR = S.radius || 18, BR = +C.bulletRadius || 3;
  const A = state.arena || {};
  const W = A.width || 1120, H = A.height || 720, TS = A.tileSize || 40, COLS = A.cols || 28, ROWS = A.rows || 18;
  const TL = A.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const grid = A.grid || [], dur = A.durability || [];
  if (m.seed === undefined) m.seed = (Math.floor(S.x * 3 + S.y * 7) % 100000) + 1;
  function rnd() { m.seed = (m.seed * 1103515245 + 12345) % 2147483648; return m.seed / 2147483648; }
```
JS numbers: m.seed * 1103515245 could be up to 2^31 * 1.1e9 ≈ 2.4e18 > 2^53 → precision loss but still pseudo-random-ish; use `% 2147483648` — the precision loss makes the lower bits zero, but the result still varies. To be safe use a smaller multiplier: m.seed = (m.seed * 48271) % 2147483647 (Park-Miller; max 2^31*48271 ≈ 1e14 < 2^53 ✓.). Seed must be nonzero.

```
  function tile(c, r) { if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return TL.steel; const row = grid[r]; return (row && row[c] !== undefined) ? row[c] : TL.empty; }
  function brickAlive(c, r) { const row = dur[r]; if (!row || row[c] === undefined) return true; return row[c] > 0; }
  function solid(c, r) { const t = tile(c, r); if (t === TL.steel) return true; if (t === TL.brick) return brickAlive(c, r); return false; }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function clearLine(x0, y0, x1, y1, rad) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy); if (d < 1) return true;
    const ux = dx / d, uy = dy / d, n = Math.ceil(d / 10), px = -uy * rad, py = ux * rad;
    for (let i = 1; i <= n; i++) { const x = x0 + ux * i * 10 * (d / (n * 10))... 
```
Simplify: step = d/n. x = x0 + ux*step*i.

```
    for (let i = 1; i <= n; i++) { const s = step * i, x = x0 + ux * s, y = y0 + uy * s;
      if (solidAt(x, y) || solidAt(x + px, y + py) || solidAt(x - px, y - py)) return false; }
    return true;
  }
```
The walk as above. Note the walk for the threat detection needs the bullet's current bounces (b.bounces) and maxBounces.

Intercept:
```
  function intercept(sx, sy, tx, ty, vx, vy) {
    const rx = tx - sx, ry = ty - sy, a = vx * vx + vy * vy - BSPD * BSPD, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry;
    let best = Infinity;
    if (Math.abs(a) < 1e-6) { if (Math.abs(b) > 1e-6) { const t = -c / b; if (t > 0) best = t; } }
    else { const disc = b * b - 4 * a * c; if (disc >= 0) { const s = Math.sqrt(disc); const t1 = (-b + s) / (2 * a), t2 = (-b - s) / (2 * a); if (t1 > 0) best = t1; if (t2 > 0 && t2 < best) best = t2; } }
    if (!isFinite(best)) { const t = Math.sqrt(c) / BSPD; best = t; }  // fallback: no lead
    return best;
  }
```
Hmm, the fallback when no solution: the target moving away faster than... can't be since BSPD > tank speed. Fine.

Threat detection:
```
  const bullets = state.bullets || [];
  let dodge = null, dodgeScore = -Infinity;
  const myTeam = S.team;
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const sp = hyp(b.vx || 0, b.vy || 0); if (sp < 1) continue;
    const dx = b.vx / sp, dy = b.vy / sp;
    // moving away and far → skip
    const rx = S.x - b.x, ry = S.y - b.y, rd = hyp(rx, ry);
    if (rd > 420 && (rx * dx + ry * dy) < 0) continue;
    let ev = null;
    walk(b.x, b.y, dx, dy, b.bounces || 0, (b.maxBounces === undefined ? BMAX : b.maxBounces), 60, (x, y, i) => {
      const t = (i + 1) * dt; const px = S.x + (S.vx || 0) * t * 0.7, py = S.y + (S.vy || 0) * t * 0.7;
      const d = hyp(x - px, y - py), need = TR + BR + 3 + t * 55;
      if (d < need) { ev = { d, need, t, x, y }; return true; }
      return false;
    });
    if (ev) { const sc = ev.need - ev.d + (1 - Math.min(ev.t, 1)) * 30; if (sc > dodgeScore) { dodgeScore = sc; dodge = { dx, dy, bx: b.x, by: b.y, t: ev.t }; } }
  }
```
Note: `i` in the callback is the step index (0-based) → the time = (i+1)*dt. In the boundary-bounce branch, I call cb(nx,ny,i) too. Fine.

The walk's early termination when the bullet hits a wall with no bounces left → stops. Good.

Dodge direction:
```
  let dvx = 0, dvy = 0, urgent = false;
  if (dodge) {
    const cross = dodge.dx * (S.y - dodge.by) - dodge.dy * (S.x - dodge.bx);
    const s = cross < 0 ? 1 : -1;
    // toward-my-side perpendicular = (dy, -dx)*s
    let nx = dodge.dy * s, ny = -dodge.dx * s;
    if (Math.abs(cross) < 4) { // on the line: pick the side toward the zone center
      const cz = na(Math.atan2(zy - S.y, zx - S.x) - Math.atan2(dodge.dy, dodge.dx)); nx = Math.cos(...)... 
```
Simplify: if |cross| < 6: choose the side whose perpendicular points toward the zone center: dot((dy,-dx), (zx-S.x, zy-S.y)) > 0 → s=1 else -1.

Also choose the side to avoid walls: if solidAt(S.x + nx*50, S.y + ny*50) → flip the side (if the flipped side is also blocked, keep).

Then the steering: dvx = nx, dvy = ny; plus the away-from-bullet component: -dx*0.3.

Pre-dodge (aimed enemies): compute per enemy: if the enemy's turretAngle within 0.22 of the angle to me, d < 460, and clearLine(me, enemy, 0) (bullet-thin line; a 1-bounce path? ignore) → aimed = true. Then if !dodge && aimed: add the perpendicular strafe with weight 1.6 and force a flip if the last flip > 1.0s ago (so I'm not predictable).

Target selection and the fire path as designed. Let me write:

```
  const enemies = state.enemies || [], allies = state.allies || [];
  const others = []; // for separation
  let bestDirect = null, bestBlocked = null, nearest = null;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 640) continue;
    const t = intercept(S.x, S.y, e.x, e.y, (e.vx || 0) * 0.9, (e.vy || 0) * 0.9);
    const px = e.x + (e.vx || 0) * 0.9 * t, py = e.y + (e.vy || 0) * 0.9 * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const mx = S.x + Math.cos(aim) * (TR + 3), my = S.y + Math.sin(aim) * (TR + 3);
    let allyHit = false;
    const res = walk(mx, my, Math.cos(aim), Math.sin(aim), 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 6, (x, y) => {
      for (const a of allies) { if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { allyHit = true; return true; } }
      return hyp(x - px, y - py) < TR + 1;
    });
    const cand = { e, d, t, aim, px, py, res, allyHit };
    cand.score = 1000 - d - t * 150 + (e.hp <= 14 ? 250 : 0) + (e.hp <= 28 ? 80 : 0) - (e.shield ? 50 : 0);
    if (res.end === 'cb' && !allyHit) { if (!bestDirect || cand.score > bestDirect.score) bestDirect = cand; }
    else if (!allyHit) { if (!bestBlocked || cand.score > bestBlocked.score) bestBlocked = cand; }
  }
```
Wait: there's an issue with the walk's step count for the bounce case: if the direct line is blocked by steel, the walk reflects and continues; the steps limit = the direct distance/6+6 may be too short for the bounce path; fine, it just fails → blocked. For the deliberate bounce shots, I use the mirror approach with the proper length.

The walk with the callback returning true when within TR+1 of the predicted point: the step is 6px, the target radius 19 → at least one sample within. OK.

But hmm, the callback also checks the allies at every step → 6px steps × allies (few) → fine.

Also note the enemies list in FFA: all 12 others. 12 × walk(≤110 steps) × per step hyp → ~1300 steps/frame. Fine.

Fire:
```
  let fireTarget = bestDirect, mode = 'direct';
  if (!bestDirect && S.cooldown <= 0.02 ... ) try the bounce for the nearest (or the best blocked) enemy
```
The bounce attempt:
```
  function tryBounce(cand) {
    let P = { x: cand.px, y: cand.py };
    for (let it = 0; it < 2; it++) {
      const mirrors = [[-P.x, P.y], [2 * W - P.x, P.y], [P.x, -P.y], [P.x, 2 * H - P.y]];
      for (const M of mirrors) {
        const L = hyp(M[0] - S.x, M[1] - S.y); const t = L / BSPD; if (t > 1.15) continue;
        const ang = Math.atan2(M[1] - S.y, M[0] - S.x);
        const mx = S.x + Math.cos(ang) * (TR + 3), my = ...;
        let ok = false;
        walk(mx, my, Math.cos(ang), Math.sin(ang), 0, BMAX, Math.ceil(L / 6) + 8, (x, y) => { if (hyp(x - P.x, y - P.y) < TR - 2) { ok = true; return true; } for allies check...; return false; });
        if (ok) return { aim: ang, t };
      }
      // recompute P with the longer time? skip
    }
    return null;
  }
```
The time mismatch: P computed for the direct time; the bounce time is longer → the target moves further. The iteration: after finding the path length L for the best mirror, recompute P with t = L/BSPD and retry. Simplify: first compute for each mirror L, pick the smallest L mirror, compute P at t=L/BSPD, then validate. Let me do: 
```
  const e = cand.e; 
  // choose the mirror by the direct target pos
  let M = null, Lmin = Infinity;
  for mirrors of (e.x,e.y): L = dist(me, M); if (L < Lmin) {Lmin = L; M = ...}
  const t = Lmin / BSPD; if (t > 1.15) return null;
  P = predicted at t; mirror P across the same wall (track which wall) → M2; ang → M2; validate with the walk (check within TR-2 of P).
```
OK.

The cooldown: `S.cooldown` semantic unknown; treat as ready if !(S.cooldown > 0.02). Hmm, if cooldown is a 0..1 fraction? Unlikely; "cooldown" probably the remaining seconds. If it's something else, we'd fire only when the engine allows anyway (the engine gates by its own cooldown). So calling fire=true when not ready is harmless (probably). I'll gate softly: fire when `!(S.cooldown > 0.05)`.

The final aim decision:
```
  if (fireTarget) { out.aimAngle = fireTarget.aim; const err = na(out.aimAngle - S.turretAngle); if (Math.abs(err) < TTR * dt * 0.95) out.fire = true; }
  else if (bestBlocked && bestBlocked.res.end === 'brick' && bestBlocked.d < 420) { aim at the brick hit point; fire when aligned }
  else if (nearest) out.aimAngle = the predicted angle of the nearest (pre-aim)
```
Hmm, wait. With the aim error check |err| < TTR*dt*0.95 = 0.103: the turret slews at most 0.108 per frame; so when the desired is within 0.103, the turret reaches it this frame (assuming the slew happens before the fire in the same frame). If the engine fires before slewing, the shot goes along the old angle (off by ≤0.103 rad → at 300px, 31px off → miss). Risky. Use the stricter |err| < 0.02 → fire when essentially aligned (costs at most 1 frame). But if the slew is applied after the fire in the frame, then at |err|<0.02 the shot deviates ≤ 0.02 rad → 6px at 300px. OK use 0.025. Also account for the target's lead changing slightly frame-to-frame; fine.

Now the movement goal:

```
  const Z = state.zone; const zx = Z && isFinite(Z.x) ? Z.x : W/2, zy = ..., zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const zdist = hyp(S.x - zx, S.y - zy);
```

Pickups as designed.

Anchor:
```
  if (!m.anchor || tick - (m.anchorTick || -999) >= 15 || hyp(m.anchor.x - zx, m.anchor.y - zy) > zr - 60 || solidAt(m.anchor.x, m.anchor.y)) {
    const hpLow = S.hp < 40;
    const pref = hpLow ? 430 : 300;
    let bst = -Infinity, bp = null;
    const rmax = Math.max(0, Math.min(zr - 80, 240));
    for (const rad of [rmax * 0.5, rmax]) for (let k = 0; k < 16; k++) {
      const a = k * TAU / 16, px = zx + Math.cos(a) * rad, py = zy + Math.sin(a) * rad;
      if (px < 40 || py < 40 || px > W - 40 || py > H - 40 || solidAt(px, py)) continue;
      let med = 1e9; for (const e of enemies) if (e.hp > 0) med = Math.min(med, hyp(e.x - px, e.y - py));
      if (med > 1e8) med = 600;
      let sc = -Math.abs(med - pref) + (m.anchor ? (hyp(m.anchor.x - px, m.anchor.y - py) < 60 ? 25 : 0) : 0);
      if (clearLine(S.x, S.y, px, py, TR - 3)) sc += 30;
      if (sc > bst) { bst = sc; bp = { x: px, y: py }; }
    }
    m.anchor = bp || { x: zx, y: zy }; m.anchorTick = tick;
  }
```
Note the anchor is recomputed relative to the enemies' positions → kiting naturally.

Combat vs anchor: the "combat target" = the nearest enemy with LOS within 420px (clearLine with rad 0... use the bullet-thin line). If a combat target exists: the orbit steering around it; the goal vector is computed directly (no path). Else: the goal = pickup or anchor → path following.

Hmm, wait. With the orbit mode, do I ignore the anchor? The anchor encodes "stay away from enemies at the preferred distance"; the orbit does the same around the nearest enemy. They're consistent. But the orbit around the nearest enemy could pull me out of the zone → the zone weight handles (weight 4 when near the edge). And out of the anchor's safety when other enemies are near — the dodge handles the bullets.

Let me define the steering:

```
  let vx = 0, vy = 0;
  const add = (x, y, w) => { vx += x * w; vy += y * w; };
  if (dodge) { add(dnx, dny, 5); add(-dodge.dx, -dodge.dy, 1.2); }
  // goal
  if (combat) {
    const d = combat.d, pref = S.hp < 40 ? 360 : 250;
    const ux = (combat.e.x - S.x) / d, uy = ...;
    const radial = clamp((d - pref) / 120, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.0);   // perpendicular
  } else {
    // waypoint
    let wx, wy;
    if (pickup) { wx = pickup.x; wy = pickup.y; } else { path following → waypoint or anchor }
    const gd = hyp(wx - S.x, wy - S.y); if (gd > 2) add((wx - S.x) / gd, (wy - S.y) / gd, 1.2);
  }
```
The strafe direction: the perpendicular (−uy, ux) or (uy, −ux) by the sign. m.strafeDir ∈ {−1, 1}; flip on timer: if tick > m.flipAt → m.strafeDir = rnd() < 0.5 ? −1 : 1; m.flipAt = tick + 45 + rnd()*70. Also flip if the strafe direction is blocked (solidAt ahead in the strafe direction at 45px).

Wall repulsion:
```
  const c0 = Math.floor(S.x / TS), r0 = Math.floor(S.y / TS);
  for (let r = r0 - 2; r <= r0 + 2; r++) for (let c = c0 - 2; c <= c0 + 2; c++) {
    if (!solid(c, r)) continue;
    const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
    const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
    if (d > 70) continue;
    const w = Math.pow((70 - d) / 70, 2) * 2.5; const dd = d || 0.01; add(dx / dd, dy / dd, w);
  }
```
If d = 0 (inside the solid — impossible) → the direction (0,0); guard with the fallback (1,0).

Separation from the other tanks:
```
  for (const o of others) { const d = hyp(o.x - S.x, o.y - S.y); if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5); }
```
others = enemies ∪ allies (alive).

Zone:
```
  if (zdist > zr - 60) { const w = 1 + (zdist - (zr - 60)) / 40; add((zx - S.x) / zdist, (zy - S.y) / zdist, Math.min(w, 5) * 1.5); }
```
Hmm, if zdist is 0 → division; guard zdist>1 else skip.

The zone pull weight: at the edge (zdist = zr) → w = 2.5 → 3.75. Outside by 40 → 5*1.5 = 7.5 → dominant. OK.

Converting to move/turn as designed; plus the stuck handling.

Path following details:
```
  function followPath(gx, gy) {
    // returns the waypoint
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr) {
      m.plan = { tick, gc, gr, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist; const ci = r0 * COLS + c0;
    if (!isFinite(D[ci])) return { x: gx, y: gy };  // unreachable → direct
    if (c0 === gc && r0 === gr && clearLine(S.x, S.y, gx, gy, TR - 3)) return { x: gx, y: gy };
    // steepest descent
    let bc = c0, br = r0, bd = D[ci];
    for 8 neighbors (c, r): if passable(c,r) && diagonal rule && D[r*COLS+c] < bd → bd, bc, br
    if (bc === c0 && br === r0) return { x: gx, y: gy };
    // lookahead up to 3
    let cc = bc, rr = br;
    for (let k = 0; k < 3; k++) { find the next best from (cc,rr) excluding coming back; if found and clearLine(me → that center) → cc, rr = next; else break; }
    return { x: cc * TS + TS / 2, y: rr * TS + TS / 2 };
  }
```
Dijkstra:
```
  function dijkstra(gc, gr) {
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    // if the goal is solid, search the nearest passable cell
    if (solid(gc, gr)) { let found = false; for (let rad = 1; rad <= 2 && !found; rad++) for (dr -rad..rad) for (dc) if (!solid(gc+dc, gr+dr)) { gc += dc; gr += dr; found = true; break; } }
```
Careful with the double loop break; write it with a labeled loop.
```
    D[gr * COLS + gc] = 0;
    const pass = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r);
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1; const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue; const c = bc + dc, r = br + dr; if (!pass(c, r)) continue;
        if (dc && dr && (!pass(bc + dc, br) || !pass(bc, br + dr))) continue;
        const t = tile(c, r); let cost = t === TL.mud ? 2.2 : t === TL.boost ? 0.6 : 1; if (dc && dr) cost *= 1.414;
        const ni = r * COLS + c, nd = bd + cost; if (nd < D[ni]) D[ni] = nd;
      }
    }
    return D;
  }
```
The O(N²) = 254k iterations of the inner scan + the heap-free approach; per plan every 15 frames → OK. Actually to be safer on the time budget, the scan is 504 per iteration × up to 504 iterations = 254k simple ops ≈ 0.5 ms. Fine.

Also the goal for the plan: the anchor may be in a solid-adjacent cell; the nearest passable search handles it.

Also when the pickup is the goal: the same followPath.

One more: in the combat mode, if the target has no LOS (behind a wall) → treat as non-combat → the path to the anchor (not chasing). But the "breach" shooting handles the brick case. OK.

Also the low-HP behavior: when hp < 30 and a heal pickup exists anywhere in the zone → go for it with the high priority (the pickup score handles: v = 120 - hp = 90 → the score 90 - d*0.12 → for d = 500 → 30 > 15 ✓.).

Say logic:
```
  if ((S.kills || 0) > (m.kills || 0)) { m.kills = S.kills || 0; m.sayUntil = tick + 90; m.sayText = KILL_LINES[(m.kills) % KILL_LINES.length]; }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
```
Keep the say lines ≤ 24 chars: "GLM 到货，下一辆是谁", "这发提前量算得漂亮", "别躲了，看得见你". OK.

The response format: "## 复盘与思考", "## 战术笔记" (full notes.md), "## 赛后发言", then the code block. Since it's round 0: no prior results; write the plan: what I'm building and what to verify after the match (hit rate, HP lost outside the zone, etc.). The 赛后发言: a short line or two for the lounge (≤ 24 chars is for the in-game say; the lounge speech is "一两句").

Let me also double check the walk function's handling when the bullet enters a steel cell: I don't update x,y to nx,ny; the next iteration starts from the old (x,y) with the reflected direction. But then the callback isn't called for that step (fine). However, there's a subtle issue: if the old position (x,y) is itself in a cell adjacent to steel and the reflected direction still points... e.g., entering a steel cell from the left: reflect dx → moving left now: away from the wall ✓.

For the diagonal case (both changed) with one of them being steel and the other empty: the tile(c,r) is the steel one (the corner) → reflect both. Approximation OK.

Another subtle: `walk` for the fire check starts at the muzzle; if the muzzle is inside a solid (I'm adjacent to a wall) → the first step's cell = the solid → immediate block; fine.

Let me also consider the tank's own bullets: skip by owner. Bullets' `owner` is the tank id; my id S.id ✓.

Now the dodge side selection with walls:
```
  let nx = dodge.dy * s, ny = -dodge.dx * s;
  if (solidAt(S.x + nx * 55, S.y + ny * 55) || solidAt(S.x + nx * 30, S.y + ny * 30)) { nx = -nx; ny = -ny; }
```
And if both sides blocked → the second flip returns to the original; whatever.

The move conversion with the dodge: when the dodge is active, the throttle is 1 regardless of the heading error (move while turning; the tank moves along its heading, so moving forward while turning still changes the position... but if the heading is opposite, moving forward goes the wrong way → the reverse logic handles (|e|>2.2 → reverse)).

Hmm, one more consideration on the reverse: if the reverse speed is slower (unknown), the dodge is weaker; acceptable.

Also for the "ahead is solid" check, use the direction of travel.

Let me also think about the initial spawn: the tanks are spread; the first ~7 s: pickups. With the full-vision, enemies at distance 500+ → shots with t ≈ 1.4 s → fire anyway (free). But that reveals nothing important. OK.

Potential issue: firing at a target when an ally is in the corridor → skip (allyHit). ✓.

What about my bullet hitting a brick that an enemy is hiding behind — the "breach" behavior covers only when there's no direct target. Fine.

Also the bricks: the bullets from enemies break bricks; the grid updates; my Dijkstra uses solid() reading the durability ✓.

Time to also handle `state.scenario.maxTicks` / timeLeftSec: if the time is nearly out (timeLeftSec < 3) → pure survival: the anchor at the center-ish; fine, no special handling.

Let me write the final code in full now, carefully, then the notes.

Also "每帧检查 rulesVersion": I read the rules each frame from state; no caching → compliant.

Code:

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const KILL_LINES = ['GLM 收头，排队上车', '提前量算对了', '下一辆是谁', '别躲，全图都看得见'];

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
  ...
```

Write everything out. I'll make sure about the variable ordering (the functions reference the closed-over variables; defined before use at runtime — function declarations are hoisted, and the const variables are initialized before any call). ✓

The wall repulsion uses `add`, defined before.

Let me write the whole thing in one go in the answer. Also the notes file (战术笔记) — the full notes.md content: concise: strategy, parameters to verify, open questions (reverse speed? cooldown semantics? 极速 type? say protocol), what to look at in the after-match report.

The 复盘 for round 0: "第一轮还没交手，写清准备怎么打、打完看什么" — so describe the plan and the verification metrics: shots fired/hits, HP lost outside zone, deaths causes, pickup pickups count, stuck time.

Let me finalize the code text carefully.

Also in the "combat" detection I need clearLine for the bullet (rad 0 → the 3 sample points coincide; fine).

Also I should double check `walk` callback signature `(x, y, i)`.

Final check of the move conversion:

```
  const mag = hyp(vx, vy);
  let desired = 0, throttle = 0;
  if (mag > 0.05) { desired = Math.atan2(vy, vx); throttle = 1; }
  if (throttle) {
    let e = na(desired - S.angle), rev = false;
    if (Math.abs(e) > 2.25) { rev = true; e = na(e - PI); }
    out.turn = clamp(e * 2.5, -1, 1);
    out.move = rev ? -1 : 1;
    if (Math.abs(e) > 1.2) out.move *= 0.5;
    const fx = rev ? -1 : 1, hx = S.x + Math.cos(S.angle) * fx * 36, hy = S.y + Math.sin(S.angle) * fx * 36;
    const pxp = -Math.sin(S.angle) * 14, pyp = Math.cos(S.angle) * 14;
    if (solidAt(hx, hy) || solidAt(hx + pxp, hy + pyp) || solidAt(hx - pxp, hy - pyp)) out.move *= 0.15;
  }
```
When the dodge is active and the wall is ahead, move 0.15 → the dodge fails but there's no better option; the steering turns away.

Stuck handling after this.

I think the design is complete. Also `out.say`.

Let me write out the final answer. Keep the prose concise. The notes in Chinese.

One more consideration — the say limit of 24 chars: my kill lines are short ✓.

Also potential runtime errors: `e.vx` undefined → `|| 0` ✓. `S.turretAngle` undefined → 0.

The zone: `Z.active` — if the zone isn't active, the radius is infinite → no zone pull ✓.

Let me write the final code now in the answer, being careful with syntax.
The output was cut off mid-sentence. I need to resume. The issue: I left a stray line `const aimAng = ...` in the code — a placeholder that's useless. I should fix it: deliver a corrected complete code block (since the controller must be complete and standalone), rather than leaving a buggy note. Simplest: say the line is a leftover and should be removed, and re-deliver the full corrected code block? The requirement: "最后用完整的 ```javascript 代码块交付独立控制器". The previous block had a stray harmless line (it computes a value: Math.atan2(0,1)=0 — harmless but useless). To be clean, re-deliver the full code block with that line removed. That's long but necessary for a complete deliverable. Let me re-emit the full code with the line removed. Keep prose minimal.

I'll re-emit the whole code carefully, removing the stray line.

## 完整回复

上一条代码块里火控段开头那行 `const aimAng = ...` 是残留的无用变量，应删除。下面是删掉它之后的完整控制器，以此为准。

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
      const d = hyp(x - px, y - py), need = TR + BR + 3 + t * 55;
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
    dnx = dodge.dy * s; dny = -dodge.dx * s;
    if (solidAt(S.x + dnx * 55, S.y + dny * 55) || solidAt(S.x + dnx * 30, S.y + dny * 30)) { dnx = -dnx; dny = -dny; }
  }

  // ---------- fire control ----------
  let bestDirect = null, bestBlocked = null, nearest = null, aimed = false;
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
    if (res.end === 'cb') { if (!bestDirect || cand.score > bestDirect.score) bestDirect = cand; }
    else if (!bestBlocked || cand.score > bestBlocked.score) bestBlocked = cand;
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
  let fireAim = null;
  if (bestDirect) fireAim = bestDirect.aim;
  else if (ready) {
    const src = bestBlocked || nearest;
    const b = (src && src.d < 500) ? tryBounce(src) : null;
    if (b) fireAim = b.aim;
    else if (bestBlocked && bestBlocked.res.end === 'brick' && bestBlocked.d < 420) {
      fireAim = Math.atan2(bestBlocked.res.y - S.y, bestBlocked.res.x - S.x);
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < 0.025) out.fire = true;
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
          let cost = t === TL.mud ? 2.2 : (t === TL.boost ? 0.6 : 1);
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

  const combat = (nearest && nearest.d < 420 && clearLine(S.x, S.y, nearest.e.x, nearest.e.y, 0)) ? nearest : null;
  if (combat && !pickup) {
    const d = combat.d, pref = lowHp ? 360 : 250;
    const ux = (combat.e.x - S.x) / d, uy = (combat.e.y - S.y) / d;
    const radial = clamp((d - pref) / 120, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    const sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 45, S.y + sy * 45)) m.strafeDir = -m.strafeDir;
    else add(sx, sy, 1.0);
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
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.6);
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
  if (hyp(vx, vy) > 0.05) {
    let e = na(Math.atan2(vy, vx) - ang), rev = false;
    if (Math.abs(e) > 2.25) { rev = true; e = na(e - PI); }
    out.turn = clamp(e * 2.5, -1, 1);
    out.move = rev ? -1 : 1;
    if (Math.abs(e) > 1.2) out.move *= 0.5;
    const fx = rev ? -1 : 1;
    const hx = S.x + Math.cos(ang) * fx * 36, hy = S.y + Math.sin(ang) * fx * 36;
    const pxp = -Math.sin(ang) * 14, pyp = Math.cos(ang) * 14;
    if (solidAt(hx, hy) || solidAt(hx + pxp, hy + pyp) || solidAt(hx - pxp, hy - pyp)) out.move *= 0.15;
  }
  const spd = hyp(S.vx || 0, S.vy || 0);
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

相对上一版，除删掉那行残留外还顺手做了三处小改动，逻辑不变：

- **被瞄准时的横移**：删掉了一个空的判断分支。
- **车辆分离**：敌人和队友原来先用 `concat` 合并，现在分成两个循环，少一次数组分配。
- **炮塔角**：底盘角和炮塔角各存成一个变量，去掉了重复的 `|| 0`。

这份代码没有实际运行过，上面的验证项要等第一轮战报才能回答。