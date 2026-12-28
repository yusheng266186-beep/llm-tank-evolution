We need produce Chinese response with sections exact: ## 复盘与思考, optional ## 战术笔记 full updated notes, ## 赛后发言 (1-2 lines, say <=24 chars maybe lounge can be longer? Better concise), and full javascript controller code block. Must not use tools. Need analyze failures and write robust improved bot.

Let's examine metrics and fatal snapshots. Rank 13, 0 kills, 4 deaths, avg survival 11.45s, 49 shots 7 hits (14.29%), damage dealt 98, taken 400, zone damage 0, stuck 0. Killed by glm twice (at 317 tick map 0, 939 map 2), astra twice (map 1 ricochet, etc). Fatal snapshots reveal:
- Chassis movement oscillates rapidly: move flips +0.7 / -0.9 every 15 ticks, turn flips -1/+1, aimAngle jumps around wildly (e.g. map 0 tick 255 aim 0.83, tick 270 aim -1.49, tick 285 -0.54; map 2 aim -0.28 -> -0.63 -> -0.33). Tank spends lots of time turning chassis (move reduced to 0.25-0.7) and not firing (fire:false in nearly all death snapshots even when cooldown? We don't see cooldown, but aimAngle way off turret and fire gates strict). It stays at hp 2 or 16 for 100+ ticks without escaping or killing attacker, orbiting at close range 140-200px in open areas with multiple enemies shooting.
- map 0 x stuck around 38-73 (left wall boundary!) from tick 180 to 317, moving vertically only slightly, caught between boundary wall and enemies to the right, pinned in corner/edge. nearWall false at x=38? tank radius 18, wall at x=0, x=38 leaves 20px. Wall repulsion pushed? Goal orbit around enemy put it against boundary; unstick only triggers displacement <9 over 12 ticks, here moving 20px so not stuck, yet trapped in kill zone. zone radius at tick 300 is ~615 so x=40 is inside zone (dist from 560 is 520), so zoneCritical false. Orbit goal around enemy at 345 radius pushed it to x~0 boundary.
- Fire gating: `thresh = clamp(10/max(110,shotDist),0.018,0.042)` extremely tight (0.018 rad = 1 degree) plus turret turn rate 6.5 rad/s (0.108 rad/tick), and `aimAngle` computed with `tLead*0.92` and moving target velocity smoothing, and targetList picks first clear target but `memory.targetId = primary.f.id` even when firing at another chosen target. Also `shotKind` loops `targetList` sorted by score, picks first clear, could switch targets frame to frame as clear changes, resetting turret and never converging. In snapshots fire false most of time, aimAngle constantly changing by 0.2-1.5 rad.
- Ricochet search only when no direct clear shot; uses `tkTrace` step 4 without checking brick durability or tank radius properly (bestD < 13 while tank radius 18 + bullet 3 = 21, so too strict, and checks enemy at predicted future pos at each travel point which is okay, but trace bounces off steel using rough min edge which can reflect wrong axis on corners; also `tr.traveled` returned total loop distance not hit distance! In `tkTrace`, returns `traveled: traveled` which is maxDist loop end (1400) or bounce end, not best hit distance; used in scoring `tr.traveled * 0.018` nearly constant).
- Target prediction `tkIntercept` assumes constant velocity, enemies orbit/strafe so linear lead overshoots. Better iterative lead with position clamping to walls? At least 1-2 iterations of intercept, and lead damping based on range. Also aim from muzzle? self.x fine, muzzleInset 1.
- Dodge: current bullet dodge computes closest point of bullet to current self position, not predicted self movement; gives lateral vector only, weight max 3.4 but combined with tvx*1.45 and goal steering, and `freeAt` heading check 25px lookahead with radius 17.2 rejects headings near walls. Dodge doesn't consider wall behind (dodging into wall/boundary) nor enemy firing lines, only existing bullets. And once bullet passes within d<40 it applies; in snapshots many incoming bullets and tank still moving toward them / small perpendicular.

- Survival/scoring: FFA gives points for placement: rank 1 12 (9 timeout), rank2 8, rank3 6, etc, plus kills +3 and damage per 100 +1. Staying alive longer is huge. Previous bot avg survival 11.45s (687 ticks) while winners survive 3500 ticks (58s). Shrinking starts immediately at 10 px/s, reaches r=55 at 61.1s. Endgame everyone forced to center. Strategy: early game avoid center brawl, farm damage/pickups at mid-range with cover, stay inside zone with margin that accounts for future zone radius (zone shrinks 10 px/s! If you're at radius edge now, in 5s zone radius shrinks 50px; need stay well inside or move inward proactively). Late game (zone radius < 250) hold good cover/angles near zone interior, pick off weakened enemies, avoid 1vMany focus. Target selection should prefer low HP (finishing blows +3 and remove guns), enemies not targeting us vs enemies aiming at us: actually prioritize threat (enemy aiming at us & close) when being shot, and low hp. Avoid fighting multiple enemies: score penalty for number of enemies with LOS to self, reposition to break LOS (use steel/brick cover) rather than open orbit.

We need deliver complete controller improved significantly, self-contained, fast (<16ms; prev maxMs 5.0 avg 0.4). Keep computational budget bounded: A* occasionally, ricochet search throttled and cached, bullet simulation cheap.

Let's design clean architecture:

1. Initialization & rules tracking:
- cache grid metadata: steel lines for ricochet, solid cells list, map openness, brick max hp etc. Reset path/cache on rulesVersion change or map change (memory reset each match anyway, but rulesVersion check required).
- constants from state.constants (tankRadius 18, bulletRadius 3, turretTurnRate 6.5, chassisTurnRate 3.8, zoneShrinkRate from constants/modeConfig default 10, zoneDamagePerSec default 14, brickMaxHp 3, bulletLifeSec 5). Use rules.bulletSpeed, rules.cooldown, rules.bounces, rules.damage.
- collision radius for path/steer: tankRadius + 2 = 20 (safer than 17.2 which caused wall scrapes; previous code used 17.2 < radius 18! That's why x=38 near wall and wall collisions. Use 19.5 or 20 for clearance, and lineFree radius 19).

2. Geometry helpers:
- circleFree(arena,x,y,rad): check bounds [rad, width-rad], grid steel and brick (brickBlocks true; optionally ignore low? all bricks block tanks). Correct circle-rect overlap.
- raycast for bullets vs terrain: trace segment step 4 or 5, bounce on steel/bounds accurately. Need reliable bounce reflection: when next point enters solid steel tile, determine normal by comparing previous position relative to tile bounds or testing x-only / y-only step. Standard robust approach: step from (px,py) to (nx,ny); check tile at (nx,py) and (px,ny): if x step blocked flip dx; if y step blocked flip dy; if both or diagonal corner, flip both. Also handle boundary. And account bullet radius 3 by inflating steel tiles by ~3 or sampling offset points perpendicular (nx±3*perp). Simpler: check point plus perpendicular offsets ±3.5 in grid; on bounce flip axis based on which offset points collide. Brick tiles absorb bullet (stop, durability decreases). Return trace path segments and closest approach to targets with predicted motion.
- clearShot(arena,x0,y0,angle,dist): bullet ray clear of steel/brick/bounds up to dist (using bullet radius margin 3.5). Also compute distance to first wall (for ricochet and muzzle safety) and check no friendly (ffa no allies). Do not shoot if wall closer than ~45 unless intentional brick break or ricochet.
- For direct hit validation at fire time: simulate ray along current turretAngle (not desired aimAngle!) up to e.g. 900px, check min perpendicular distance to enemies' predicted positions at time of arrival; also ensure muzzle path doesn't hit wall within 30px. Fire if expected miss distance < hitRadius threshold (e.g. 15px for tank radius 18 + bullet 3 = 21, so threshold 15-17 gives margin) AND angular error between turret and aimAngle small (or just base fire decision on actual turret trajectory!). Key insight: `aimAngle` command rotates turret at 6.5 rad/s; fire should be decided by simulating actual current turret direction and checking if that shot hits a target! That eliminates wasted shots while turning and allows opportunistic hits during sweep. So:
  - Compute desired aimAngle for chosen target (lead + ricochet fallback + brick clear).
  - For firing: trace from self along `self.turretAngle` with bounces up to maxBounces (or direct-only for normal fire, ricochet allowed if predicted hit), find best intersection with enemy predicted positions (predict enemy x+vx*t, y+vy*t, maybe account acceleration damping). If min distance < 17 (generous but hitbox 21) and first wall distance > 28 (avoid point-blank wall spark? bullet spawns muzzleInset, fine), fire=true. For direct shots allow missDist < 17; for bounce shots require < 13 to avoid wasting on ricochet luck, and cooldown management (don't waste rapid? rapid cooldown half so firing more okay, but still want hits).
  - Lead calculation: iterative intercept: t = dist/bSpeed; repeat 3 times: predicted pos = f.pos + f.vel * t (clamp velocity magnitude to maxSpeed ~110, and maybe scale velocity by 0.85 to avoid overleading strafers, or blend current pos with predicted). Better: use smoothed enemy velocity from position delta over last ~8 ticks (state vx,vy given and accurate? snapshots enemy speed 105 etc, vx/vy reliable). Enemies change direction often; use lead factor 0.85 at long range, 1.0 at close (<200). Also target position + velocity*t, then check line of sight from self to predicted point; if blocked, try small angular offsets around aim (e.g. ±0.04, ±0.08 rad) to shoot around corner? Not needed, ricochet search handles blocked.

3. Target selection & commitment:
- Score targets: base closeness, low hp bonus ((100-hp)*2.5 + (hp<=28?120:0)), threat bonus (enemy turret pointing at me within 0.25 rad and dist < 500: +90), LOS clear bonus. Penalize heavily if another closer/more vulnerable? Keep target lock: add +60 to memory.targetId if still valid and has LOS or good ricochet, switch only if new target score exceeds current by 40 or current dead / no LOS for > 30 ticks. This prevents aimAngle jumping every frame. Also smooth lead point slightly? Lead recomputed each tick from target pos; target lock reduces jumps.
- Avoid aiming at enemy whose direct ray crosses another? irrelevant FFA hits any enemy, actually ray hitting any enemy is good! In fire check, any enemy hit is fine.

4. Ricochet:
- Search only when cooldown < 0.5 and no direct clear shot to preferred target (or ricochet angle much better). Precompute candidate wall lines from steel tiles/bounds: instead of many lines, precompute candidate reflection angles analytically via image method on axis-aligned steel faces:
  For each steel tile, its 4 faces are segments. Reflection of target point across vertical face line x=L gives (2L - tx, ty); angle from self to reflected point. That's what previous code did with vLines (every steel edge x coordinate). Keep vLines/hLines but filter: ray from self to wall line must actually hit a steel face, not empty space (previous code bounced off boundaries of vLines without verifying the line segment at intersection point is steel! It traced full path and checked bounces>=1 so trace verified bounce). Improve tkTrace to return firstHitDist and track closest approach after bounce with traveledAtBest. Search lines near self-to-target corridor (within 220px of bounding box, max ~40 lines), simulate angle and evaluate. Cache best ricochet {angle, targetId, until: tick+18} and validate each tick with trace along cached angle; only use if validated missDist < 14. Limit trace length to bulletLifeSec*bSpeed = 1800 but practical max 1300.

5. Movement & survival (biggest fix):
Goals priority:
- Zone safety: compute current zone radius z.radius and future radius `zFuture = max(55, z.radius - shrinkRate * horizon)` (horizon ~ 2.5s). Effective safe radius = min(z.radius, zFuture) - margin (e.g. 45px, min 20 when zone tiny). Keep tank inside safe radius. If outside z.radius - 35, override goal to move inward toward a point inside safe zone (with cover consideration), high priority. Never chase pickups or enemies outside zone. Previous bot zoneDamage 0, good, keep it. But x=40 in map 0 was inside zone, pinned by wall/enemies.
- Early game positioning: avoid open center where 5 tanks converge at (560,360) heal. Starting positions unknown, pickups: shield at (220,360), rapid at (900,360), heal center. Contest side shield if close and not many enemies near; heal high value when hp<85 and not right next to 3 enemies; rapid good. Don't suicide for center heal.
- Combat positioning: instead of orbit goal fixed radius around single enemy ignoring map bounds (which pushed to x=40), sample candidate positions around self in local neighborhood (rings r = 70, 130, 200, 280; 16 angles) and evaluate a utility score:
  - inside future safe zone (hard penalty if outside)
  - collision-free (circleFree radius 20)
  - path reachable / line of travel from self not blocked (approx with clear corridor check along direction, or A* only for distant goal; local scoring avoids wall traps)
  - distance to threats: prefer ring distance from chosen enemy ~260-420 (or 200-320 in maze), penalize < 130 strongly (close range bullet dodge hard), penalize > 600 mildly.
  - cover/LOS tradeoff: we want ability to shoot target (clearShot from candidate to predicted target pos) AND cover from other threats. Compute exposure = number of other enemies with clear LOS to candidate (or enemy-to-candidate ray clear and within 650px). Penalize exposure * 180. Bonus for positions near steel wall (cover within 40-70px on side away from main threat? approximate by wall repulsion / LOS break). Penalize being within 45px of arena boundary or steel wall unless cover benefit: penalize candidate within 38px of boundary/wall moderately so never hug boundary at x=38! Add boundary margin bonus (keep >= 60px from outer walls).
  - dodge pressure: penalize candidate positions in line of fire of enemies (ray from enemy turretAngle to candidate distance < 30).
  - path feasibility: candidate reachable by straight-ish local path or clear line (tkLineFree with rad 19). For longer moves (pickups / reposition to zone), use A* path as before with proper radius 20 and path smoothing that checks lineFree with 19.5.
- Movement execution without oscillation:
  - Commit to movement direction / waypoint for at least ~12-18 ticks unless emergency dodge or blocked. Store `memory.moveDirX, moveDirY, moveCommitUntil`. Blend desired velocity vector (toward goal/waypoint) + dodge vector + wall repulsion, then pick best heading among candidate angles (24 directions + current heading) maximizing alignment with desired vector minus wall collision penalty and bullet exposure penalty. This avoids `freeAt` rejecting and snapping to random angle.
  - Chassis forward/reverse hysteresis: choose reverse only if |wrap(steerAngle - self.angle)| > 2.2 and remains so (store memory.reverseMode with hysteresis: enter reverse if diff > 2.0, exit if diff < 1.2). Avoid flipping move +0.7/-0.9 every few frames seen in snapshots. Keep move magnitude high (0.85-1) while turning moderately; `turn = clamp(diffC * 3.0, -1, 1)`. Only slow move when |diffC| > 1.2 (move = 0.6) or brick breaking.
  - Stuck recovery: track position over 20 ticks; if displacement < 10 and move commanded > 0.4, trigger unstick for 25 ticks: drive reverse or perpendicular away from nearest wall with fixed turn sign (alternating). Also track oscillation (net displacement small over 45 ticks while moving a lot) -> trigger unstick / repath.
- Bullet dodging & threat evasion:
  - For each enemy bullet (not owner self), compute relative motion assuming self continues with current velocity (self.vx, self.vy available in state.self? yes vx,vy fields listed). Compute closest approach time t in [0, 0.6s]: relative pos r = b.pos - self.pos, rel vel v = b.vel - selfVel (or just b.vel for world-based dodge). If closest distance < 32 (tank radius 18 + bullet 3 + margin 11), compute evade vector perpendicular to bullet velocity on the side that increases separation from predicted bullet path, weighted by urgency (1 - t/0.6). Also penalize candidate steering headings by how many bullet trajectories pass within 26px of self + v_cand * t. Evaluate 16-24 candidate headings with forward speed ~95 px/s against all bullets over t=0.15,0.3,0.45s: simulate self position p_cand(t) = self.pos + dir*speed*t, compute min distance to bullet line at time t (b.pos + b.vel*t); if < 26 add penalty weighted by (0.6 - t). This is very effective and cheap (24 headings * ~15 bullets * 3 times = ~1000 ops per tick).
  - Also simulate bounce bullets? bounces already reflected in current b.vx,b.vy; trace future bounce within 0.5s not necessary.
  - Dodge weight strong when hp low or bullet close: add dodge vector to desired movement with weight 2.5-4 so dodging overrides orbit, but never dodge outside zone or into wall (heading evaluation includes wallFree check so won't pick into-wall heading).
  - When hp <= 30 and multiple enemies threatening, prefer cover goal (break LOS from top threats) and disengage rather than orbit at 140px. Previous bot stayed at hp 2 for 100 ticks in open at 150px distance. Increase low-hp cover priority: if hp <= 42, seek positions where no enemy has LOS (exposure=0) and distance to nearest enemy >= 220, within safe zone; once in cover, peek/fire from position or pick heal. Even at hp 2, survival placement points matter.

6. Brick handling:
- If no clear enemy shot and brick directly ahead blocking path to goal, aim at brick center (or ray point) and fire when turret aligned within 0.05 and brick within 220px (so don't shoot bricks across map). Don't reduce move to 0.25 for long; small slow while shooting brick. If brick durability 1, shoot; 3 shots 2.46s to clear, sometimes better go around (A* already penalizes brick stepCost 8). Only shoot brick if blocking both movement and no detour within 30° heading.

7. Endgame:
- As zone radius shrinks (< 200), all in tight space. Keep inside safe radius (min(z.radius, future)-margin, but when radius < 120 margin ~ 20 so can still move). Prefer cover positions with LOS to enemies, target lowest hp, keep moving perpendicular to threats (strafe) to dodge, maintain range 180-300 if possible. Pick up heals/shields inside zone aggressively when close (<180px) and hp missing or shield=0.

Let's check timing performance: candidate headings ~24, for each check circleFree at 3 points (cheap grid lookups), bullet loop (~10-30 bullets * 3 timesteps) -> 24*20*3 = 1440 distance calcs, trivial. Target LOS checks: up to 12 enemies, clearRay step 8 -> ~50 steps each, 600 ops. Local goal candidate scoring every 8-10 ticks (or every 4 ticks when dodging? goal commit 10 ticks): 48 candidates * 4 enemies LOS raycast (~50 steps) = 9600 ops every 8 ticks -> ~1200 ops/tick avg, fine in JS (<1ms). A* 504 cells occasionally (every 20-30 ticks or goal changed) fine. Ricochet trace: ~20 candidate lines * trace 1300/5=260 steps -> 5200 steps every 12 ticks, fine.

Need ensure `state.arena.durability` available for bricks; brick blocks ray regardless of durability until broken. We can use durability to prefer shooting 1-hp brick? fine optional.

Also rulesVersion handling: recompute constants and cached lines when `memory.rulesVersion !== state.rulesVersion`, and clear path. Use rules.zone? zone config from constants.zoneShrinkRate or modeConfig.zoneShrinkRate.

Angle/aim details:
- Return `aimAngle` always set (world angle), `fire` boolean, `move` [-1,1], `turn` [-1,1]. Avoid turretTurn simultaneously.
- Turret rotation speed: engine handles aiming toward aimAngle at 6.5 rad/s presumably. Since we pass aimAngle, turret turns toward it. Fire check uses actual `self.turretAngle` so we only fire when turret is actually pointing at a trajectory that hits an enemy (or blocking brick). This is clean and robust.
- Direct aim point: iterative intercept (3 iterations). Also account for own movement? Bullet speed relative to world = 360 (spec says bulletSpeed 360; usually world speed independent of tank). Use bSpeed.
- Enemy velocity: state gives vx,vy. Smooth with previous measured position if vx,vy zero but position changed. Keep raw vx,vy mostly (0.75 raw + 0.25 prev).
- Fire gate: trace along current turret angle, step 5 up to maxRange = min(bSpeed*bulletLifeSec, 1200), bounce up to maxBounces. At each point compute time t = distTraveled/bSpeed, and distance to predicted enemy positions (f.x + f.vx*t, etc, capped within arena). Check min distance to any enemy. If missDist <= 16.5 for direct (0 bounces before hit) or <= 13.5 for ricochet, and no wall within 24px of muzzle, fire = true (when cooldown <= 0.05). Also check turret angular diff to chosen aim < 0.25 OR direct hit predicted (trace handles actual turret so angular diff check optional; using trace alone is enough and opportunistically hits crossing enemies). To avoid shooting brick/wall right in front, trace stops at brick/bounce; if trace hits brick before enemy and enemy behind brick, minDist won't be small anyway. Muzzle wall check: trace returns traveled total or firstHit info; if wall bounce occurs at distance < 22, skip fire (bullet bounces immediately near own tank, though bullet doesn't hurt self; still wasted). Also avoid firing at own brick wall? shooting brick is fine if intended.

Trace function details for hit detection & bounce accuracy:
Implement `traceRay(state, x, y, angle, maxDist, maxBounces, foes, wantPath)`:
- step = 5, px, py start at muzzle: self.x + cos*24? Bullet spawns at tank edge + muzzleInset (~19-20px). Starting trace at muzzle x = self.x + cos(angle)*20, y = ... is more accurate for bounce near walls. Let's start at muzzle offset 20, traveled = 0.
- Loop: nx = px + dx*step, ny = py + dy*step.
- Check boundary & tile collision at (nx,ny) plus bullet radius margin? Use point check on tile grid: t at (nx,ny) is steel (1) -> reflect. To determine axis: check if point (nx, py) is inside steel/bounds (xBlocked), and (px, ny) inside steel/bounds (yBlocked). If xBlocked && !yBlocked flip dx; else if yBlocked && !xBlocked flip dy; else check overlap with steel tile rect from (nx,ny): compute penetration on x vs y using tile bounds, flip axis of smaller penetration. Simpler robust: try moving x only from prev: if posBlocked(nx, py) then dx = -dx else if posBlocked(px, ny) then dy = -dy else { dx=-dx; dy=-dy; } and do not advance into wall (px stays, py stays or slide slightly). Also handle world bounds: nx < 3 -> px=3, dx=abs(dx), etc. This works well for axis-aligned tiles. On bounce increment bounces; if bounces > maxBounces break (bullet dies). Note brick: if tile at (nx,ny) == 2 -> break (absorbed). Also for bounce reflection, set px,py to last free position before stepping again to avoid sticking in wall: after bounce, advance from (px,py) (not nx,ny).
- Hit check against enemies: for each foe, predicted ex = f.x + f.vx * (traveled / bSpeed) — note `traveled` should be distance traveled by bullet including current step; time = traveled / bSpeed (plus initial 20px? bullet already at muzzle at t=0, so traveled from muzzle is right). Compute perpendicular squared distance to segment (prev -> current) vs point? At 5px step, distance point-to-point is fine (bullet moves 6px/frame, 5px sampling good). d2 < bestD2. Record bestBounces = bounces at moment of closest approach (need capture before or after bounce? hit happens in free space after bounce handling, so bounces current).
- Track firstWallDist for muzzle safety.

Also check enemy shield: shield blocks 1 shot completely? Spec: shield 抵挡一发且不叠加. Target scoring penalize shielded slightly unless close, or prefer unshielded low hp. Fire still okay (strips shield, 14 damage maybe 0? better shoot shielded only if no other clear target). In target score: f.shield > 0 ? -25 : 0.

Cover / exposure evaluation:
For candidate point (px,py), for each enemy within 700px:
- ray from enemy to candidate: clear of steel and brick (`losClear(arena, ex, ey, px, py)` sampling every 10px with point+small radius? Use circleFree at sample with rad 8 for bullet-ish clearance or line of sight with rad 12). For cover purposes, LOS blocked if steel or brick tile along line. Use cheap point sampling step 8 checking tile t==1||t==2. That tells if bullets can reach. Also check enemy turret aim alignment to candidate or self: if aligned within 0.2 rad, threat higher.
- penalty per exposed enemy: 120 base + (aimed at me ? 140 : 0), scaled by closeness (closer = more danger, e.g. * clamp(350/d, 0.6, 2)).
- bonus for target LOS: if candidate has clear line to chosen target lead point and dist in [140, 520], +110 (lets us shoot).
- boundary/wall proximity penalty: compute min distance to outer wall; if < 50 penalty (50-d)*8. Also penalize tight pockets near steel? `circleFree(rad=21)` ensures not overlapping, plus check 4 directions at 30px clearance to avoid corners: if too many blocked, penalty.
- zone: distance from candidate to zone center must be < safeRadius (where safeRadius = max(30, Math.min(z.radius - 25, z.radius - shrinkRate*2.0 - 25))) -> if outside, penalty 1000 + excess*20 (hard avoid unless currently outside and moving in).
- goal movement commitment: store chosen goal for 10-14 ticks, recompute sooner if hp drops significantly or zoneCritical or goal blocked.

Pathing: local candidate selection often suffices for combat, but for pickups far away or returning to zone across maze, A* helps. Keep A* from previous code but fix:
- 4-dir or 8-dir with corner cutting prevention (allow diagonal only if both adjacent orthogonal cells non-blocking). 8-dir gives smoother paths and fewer turns. Cost includes terrain mud 2.2, brick disallow by default (allowBrick false; fallback true), zone penalty if cell outside future safe radius.
- Path waypoint steering: desired direction toward next waypoint (advance waypoint when within 22px or line-of-sight to waypoint+1 with radius 19). Blend with bullet dodge and wall repulsion.
- Unify: compute strategic goal (pickup/cover/combat anchor) every ~12 ticks, A* path to it if far (>140) or LOS blocked; if close and LOS clear with rad 19.5, direct steering. Then desired velocity = waypoint dir + local avoidance (bullets via candidate heading selection).

Heading selection approach (replaces vector sum + freeAt):
Compute base desired vector `desX, desY` from path/waypoint (normalized * 1.0) plus repulsion from walls (moderate) and separation from enemies (when < 70px). Then evaluate 24 candidate angles (and also allow move=-1 reverse separately via chassis logic):
For each candidate direction a:
- if !circleFree at dist 24 and 48 ahead (radius 19.5), skip or heavy penalty (penalty 50 if 24 blocked, 15 if 48 blocked) — don't hard skip all so can turn along wall.
- alignment = cos(a - atan2(desY,desX)) -> score += alignment * 2.0.
- bullet risk: for t in [0.12, 0.26, 0.42]: pos = self + dir * (105*t); for each bullet: bp = b + bv*t; d = dist(pos,bp); if d < 30 score -= (30-d)/30 * weight(t) where weight ~ 6/(t+0.2)? Let's use penalty `(30-d)/30 * (1.3 - t*1.8)` with t=0.12 -> factor 1.08, t=0.42 -> 0.54. Multiply by 8 -> up to ~8.6 penalty vs alignment 2.0, so dodging dominates when aligned within reason.
- zone penalty: if resulting pos outside safe radius, penalty proportional.
- wall clearance: if !circleFree(pos at t=0.25s, rad 20) penalty 15.
- hysteresis bonus: +0.35 * cos(a - prevChosenDirAngle) to avoid jitter.
Pick best a -> steerAngle. Then chassis forward/reverse hysteresis as described. Move = 1 (or 0.85 when sharp turn). This guarantees we move away from incoming bullets effectively because candidate directions simulated with self speed.

Also add immediate emergency dodge override: if a bullet is very close and on collision course (closest approach < 20 and t < 0.25s), candidate bullet risk penalty handles it as long as weights strong (use penalty up to 30 for imminent bullets). Let's make bullet penalty weight scale with closeness and time: for each bullet compute miss distance at time t between candidate self pos and bullet pos, if d < 34, pen = (34-d)/34 * (t<0.2 ? 14 : 7). Also check current trajectory along candidate heading using relative motion (more accurate than discrete points): compute relative position of bullet to candidate-moving-point over interval [0, 0.45s] via sampling 4 times (t=0.1,0.2,0.32,0.45) is fine.

Enemy threat anticipation (pre-fire dodge): enemies with turret aimed at us and cooldown low? enemy.cooldown available! If foe.cooldown < 0.15 and foe aiming near us (angle diff < 0.15) and clear LOS, add mild strafe preference perpendicular to foe line (so we aren't stationary when they fire). Our movement is usually strafing/orbiting anyway; add slight penalty for candidate positions collinear with enemy turret line (distance from line < 20 and enemy dist < 550 -> penalty 2.5). Nice.

Cover when low HP:
If self.hp <= 40 and nearestThreat < 500: goal selection favors candidates with minimal exposure (0 LOS enemies ideal), inside zone, near heal pickups. Once at cover, hold position (small strafe) rather than orbit into open. In candidate evaluation, exposure weight scales higher when hp low: exposureWeight = self.hp <= 40 ? 420 : (self.hp <= 65 ? 240 : 130). Also when hp low, avoid chasing enemies; desired range larger (~380-450) or disengage.

Combat ring desired range: previous desiredRange 345 maze / 470 open, but primary.d averaged 184 and engagement at 140-200. Keep desired distance from primary target ~300-380 depending on map openness (open 380, maze 280), and from *other* enemies keep >= 180 (repulsion from all close enemies). Candidate scoring handles via distance penalties to primary and others.

Pickup logic:
Evaluate pickups within ~450px and inside safe zone:
- heal: value = (100 - hp) * 8 + (hp < 70 ? 120 : 0) (heals 40% max hp, so actual heal = min(40, maxHp-hp) roughly; value based on missing hp). Require hp <= 85 to value high.
- shield: if self.shield <= 0 value 260 else 20. Note shield field might be boolean or count; check `self.shield` truthiness / >0.
- rapid: value 150.
Subtract distance*0.9, subtract enemy proximity risk (enemies within 110 of pickup -> -80 each), and require best score > 220. Pickup goal overrides combat anchor, but movement still dodges bullets.

Endgame aggression: only need survive, placement points big. Still dealing damage gives points (+1 per 100) and kills +3, and killing threats helps survive. Our fire-on-trace-hit naturally shoots accurately without extra risk.

Let's double-check `tkTrace` for ricochet aim search: we want angle such that simulated bullet passes within ~14px of target's predicted position. Using predicted position `f.x + f.vx*t` inside trace makes angle search find lead+bounce simultaneously. Use that. For candidate wall lines: reflect target lead position across steel vertical lines and horizontal lines. Generate vLines/hLines from steel tile edges + arena bounds (0 and width), but also only use lines where there is actually steel; trace validates bounces. Search window around self and target (min/max ±120) limited to e.g. 40 lines each. Compute a = atan2(reflY - self.y, reflX - self.x), run trace with maxDist = 1300, maxBounces = maxBounces (1), check result minD < 13 and result.bouncesAtHit >= 1 (make sure hit occurred after bounce, not before! Previous bug: tr.bounces >= 1 and tr.bestD < 13 — bestD could have been recorded *before* the first bounce along initial segment, or after max bounces. Record `bestD` only for points, along with `bouncesAtBest`; for ricochet require `bouncesAtBest >= 1` and `bouncesAtBest <= maxBounces` and hit occurs before path ends. Also ensure `bestT < bulletLifeSec`).

Also avoid ricochet shot whose path passes very close to self after bounce (self-damage? spec says bullets don't hurt shooter: "炮弹不伤发射者", so fine).

Ricochet caching: store angle and target id, validate each tick with trace along `aimAngle`? For firing we trace actual turret angle anyway, so if cached ricochet angle still passes near target (recompute trace at memory.rico.angle with current foe positions), set aimAngle to rico.angle and allow fire via turret trace. Re-search every 10 ticks if no direct shot and cooldown < 0.55.

Brick breaking aim: find brick tile near self along intended move direction or A* next cell (if next cell is brick when allowBrick fallback). Aim at its center; fire when turret angle aligned (<0.06 rad) and trace along turret hits that brick within 160px (so we know we hit brick not steel). Add trace result `brickHit` boolean / firstSolid type. Simpler: use `clearRay` to brick center and distance < 180, and fire when |wrap(aim - turret)| < 0.06. Avoid firing at bricks when an enemy is directly exposed along turret? Enemy fire check takes precedence.

Say messages: tick===2 say something short <=24 chars, on kill say line. Don't spam. E.g. opening "先活圈，借墙算账" (8 chars). Kill lines: "这发提前量，收下了", "借墙一发，请查收", "先收人头，再谈走位". Post-match lounge发言: mention glm-5-4 and astra? "glm-5-4 两局收我，下把先躲你炮弹再借墙还回去。Astra 的反弹弹也记下了。" Good, concise, no identity intro.

复盘与思考 must cover one real impactful thing with battle report numbers: 49 shots 7 hits 14.29%, 0 kills, avg survival 11.45s (317/916/939/575 ticks), 400 damage taken vs 98 dealt, zone damage 0. Pinpoint main issue: fire control & turret/chassis oscillation plus positioning pinned against wall (map 1 x stayed ~38-73 from tick 180-317; move flipped +0.7/-0.9 and aimAngle jumped e.g. 0.83 -> -1.49 -> -0.54). Also stayed at 2 HP for ~100 ticks (map 2 tick 870 hp2 to 939 dead, ~69 ticks; map 4 tick 525 hp2 to 575 dead 50 ticks; map 1 tick 840 hp2 to 916 dead 76 ticks) without breaking LOS or landing shots. Mention glm-5-4 killed twice (317, 939), astra kills at 916 (1-bounce ricochet) etc. Don't overclaim causality beyond snapshots; label as evidence-based inference. Explain changes:
1. Fire decision from simulating actual current turretAngle trajectory (hit threshold ~16px) instead of tight angle error + target switching; target lock hysteresis; smoothed velocity & iterative intercept; muzzle wall safety.
2. Movement candidate heading scoring with future bullet positions (dodge simulated over 0.45s), reverse hysteresis and move direction commit to stop +0.7/-0.9 flips; wall clearance radius 19.5 instead of 17.2 (tank radius is 18! previous 17.2 let hull clip walls).
3. Anti-focus / cover positioning: local candidate scoring penalizes exposure to multiple enemies, boundary hugging (<50px), enemy turret lines; low HP (<40) prioritize LOS-breaking cover inside future zone radius; zone margin accounts for 10px/s shrink (previous notes had stale 6px/s & 8dmg/s — update notes! rules say zoneShrinkRate 10, zoneDamagePerSec 14; notes previously said 6 and 8, correct that).
4. Ricochet fixes: record bouncesAtBest and distance at best (previous `traveled` returned loop end), require hit after bounce and verify reflected wall bounce; cache briefly.
Verification next round: check hitRate (target >25%), shots per kill, survival time (target >25s avg, fewer deaths before tick 600), damage taken/dealt ratio, boundary-pinning time (x<50 etc), reversals frequency. Stuck ratio and avgMs < 16.

Update notes.md full content: concise bullet list with rules parameters (shrink 10 px/s from tick 0, min r 55 at ~61.1s, zone dmg 14/s), scoring, strategy architecture, opponent notes (gpt-6-3-astra 4 wins, strong ricochet and aim 28%; gpt-6-2-sol 31.7% hit, 10 kills; glm-5-4 28% hit, killed me twice, ricochets), tunable hypotheses to verify.

Now write full code carefully, ensuring no syntax errors and all functions defined, no external deps.

Let's draft code structure:

```javascript
function clamp(v,a,b){...}
function wrapAngle(a){...}
function hypot2(x,y){...} // Math.hypot fine or sqrt
function tileAt(arena, px, py) { // returns -1 outside bounds (treat outside as steel)
  if (px < 0 || py < 0 || px >= arena.width || py >= arena.height) return 1;
  return arena.grid[Math.floor(py/arena.tileSize)][Math.floor(px/arena.tileSize)];
}
function circleFree(arena, x, y, r, brickBlocks) {
  if (x < r || y < r || x > arena.width - r || y > arena.height - r) return false;
  const ts = arena.tileSize;
  const c0 = Math.max(0, Math.floor((x-r)/ts)), c1 = Math.min(arena.cols-1, Math.floor((x+r)/ts));
  ...
  if (t !== 1 && !(brickBlocks && t === 2)) continue;
  closest point rect check dx*dx+dy*dy < r*r
}
function losClear(arena, x0, y0, x1, y1, rad) {
  // sample every 10px, use circleFree with rad (rad=4 for bullet LOS, rad=19 for movement corridor)
}
```
For bullet line of sight (`bulletClear(state, x0,y0,x1,y1)`), use point sampling with radius 3.5 vs steel/brick and bounds: `circleFree(arena, px, py, 3.5, true)` but circleFree checks bounds rad so bullet within 3.5 of wall considered blocked — bullets reflect off steel within 3px, close enough. Simpler point check tile==1||tile==2 or out of bounds; use step 8, fast and sufficient for LOS cover & target clear. For movement lineFree use circleFree with 19.2.

`rayClear(arena, x0, y0, angle, dist)`:
step 8 from d=8 to dist, check bounds margin 3 and tile 1 or 2 -> return false (or return hit distance). Return `rayWallDist(arena,x,y,angle,maxD)` returning distance to first steel/brick/bound. Use for muzzle check and clear checks. Fast loop.

`traceShot(state, sx, sy, angle, maxDist, maxBounces, foes, bSpeed)`:
returns { bestD, bestBounces, bestTime, bestId, bouncesTotal, endReason, firstWallDist, brickEndDist }.
Implementation:
```
const arena = state.arena, ts = arena.tileSize;
let px = sx + Math.cos(angle)*20, py = sy + Math.sin(angle)*20;
let dx = Math.cos(angle), dy = Math.sin(angle);
let traveled = 0, bounces = 0;
let bestD = 1e9, bestBounces = 0, bestTime = 0, bestId = -1;
let firstWallDist = maxDist;
const step = 5;
while (traveled < maxDist) {
  let nx = px + dx*step, ny = py + dy*step;
  let hitWall = false, isBrick = false;
  if (nx < 3 || nx > arena.width-3) { dx = -dx; hitWall = true; }
  if (ny < 3 || ny > arena.height-3) { dy = -dy; hitWall = true; }
  if (!hitWall) {
    let t = tileAt(arena, nx, ny);
    if (t === 2) { if (traveled+step < firstWallDist) firstWallDist = traveled+step; break; } // brick absorbs
    if (t === 1) {
      // determine reflection axis
      const xb = tileAt(arena, nx, py) === 1;
      const yb = tileAt(arena, px, ny) === 1;
      if (xb && !yb) dx = -dx;
      else if (yb && !xb) dy = -dy;
      else {
        // use tile normal by penetration
        const c = Math.floor(nx/ts), r = Math.floor(ny/ts);
        const cx = c*ts + ts/2, cy = r*ts + ts/2;
        if (Math.abs(nx-cx)/(ts/2) > Math.abs(ny-cy)/(ts/2)) dx = -dx; else dy = -dy;
      }
      hitWall = true;
    }
  }
  if (hitWall) {
    if (firstWallDist === maxDist) firstWallDist = traveled + step; // approx
    bounces++;
    if (bounces > maxBounces) break;
    // stay at px,py and next iteration moves in reflected dir
    // but check px,py itself not inside wall; px,py was free previously
    continue;
  }
  px = nx; py = ny; traveled += step;
  const tSec = traveled / bSpeed;
  for (let i=0;i<foes.length;i++){
    const f = foes[i];
    // lead position with slight damping on velocity? Use f.aimVx, f.aimVy precomputed
    let ex = f.x + f.aimVx * tSec, ey = f.y + f.aimVy * tSec;
    // keep inside arena loosely
    const ddx = px-ex, ddy=py-ey;
    const d2 = ddx*ddx+ddy*ddy;
    if (d2 < bestD*bestD) { bestD = Math.sqrt(d2); bestBounces = bounces; bestTime = tSec; bestId = f.id; }
  }
}
```
Wait: on bounce `continue` without advancing means next iteration computes nx from old px with new dx, good. But firstWallDist setting when `firstWallDist === maxDist` fails if actual wall is exactly maxDist (rare); use boolean `wallSeen`. Also brick hit: return `endBrick: true` and `endDist: traveled` and `endX, endY`? For brick aim check we can just use rayWallDist / aim at brick center and angle threshold; no need trace brick. Simpler trace returns `bestD, bestBounces, bestTime, firstWallDist`.

One subtlety in bounce: `tileAt(arena,nx,py)` when nx,py also crosses a corner; handled fallback. Also after bounce, bullet might remain adjacent to wall and re-collide next step if dx reflected wrong; `xb` check helps. Add maxBounces guard and loop iteration cap (maxDist/step * 2) to avoid infinite loop on corner double-bounce. Since `continue` doesn't increment traveled, if corner trap keeps flipping without moving, infinite loop! Add `iterations` counter cap e.g. 800, or advance slightly away from wall on bounce (`px += dx*2; py += dy*2; traveled += 2;` after reflection). Do `px += dx * 2; py += dy * 2; traveled += 2;` and cap iterations at 600. Good.

Foes `aimVx, aimVy`: compute in main loop from e.vx,e.vy smoothed with tracked velocity and capped speed at 130:
```
let vx = e.vx||0, vy = e.vy||0;
const sp = hypot(vx,vy); if (sp > 135) {vx*=135/sp; vy*=135/sp;}
// blend with previous tick velocity slightly for stability
```
Store `aimVx = vx * leadScale` where leadScale = clamp(1.05 - d/1400, 0.7, 1.0)? Actually leadScale applied in intercept position not trace. For trace fire-check, we want predicted position at flight time with expected velocity; if we use full velocity and enemies juke, we miss; use `vx*0.85` in both aim and trace for consistency. Use f.vx, f.vy already scaled by 0.9 (and smoothed 0.7 current + 0.3 previous). Then intercept uses same f.vx,f.vy so fire-check and aim agree.

Intercept function iterative:
```
function interceptAngle(sx,sy,tx,ty,vx,vy,speed){
  const d = hypot(tx-sx,ty-sy);
  let t = d/speed;
  for(let i=0;i<3;i++){
    const px = tx+vx*t, py = ty+vy*t;
    t = hypot(px-sx,py-sy)/speed;
  }
  t = Math.min(t, 1.6);
  return Math.atan2(ty+vy*t - sy, tx+vx*t - sx);
}
```
Clamp predicted lead point not inside steel? If lead point goes inside wall, clearRay fails anyway; trace fire-check checks predicted pos maybe inside wall — bullets stop at wall before reaching, so `bestD` along trace won't be small unless wall is after enemy. Fine.

Target scoring & lock:
```
let bestT = null, bestScore = -1e9;
for each targetInfo (f, d, aim, clear, ...):
  score = 0;
  score += (100 - hp) * 2.0;
  if (hp <= 28) score += 90;
  if (f.shield > 0) score -= 35;
  score += clamp(600 - d, -200, 600) * 0.22;
  if (clear) score += 90; else score -= 60;
  // threat to me
  const aimAtMe = Math.abs(wrapAngle(Math.atan2(self.y-f.y, self.x-f.x) - (f.raw.turretAngle||0)));
  if (aimAtMe < 0.2 && d < 550) score += 75;
  if (f.id === memory.targetId) score += 65;
  if (score > bestScore) ...
```
Then among targetList, primary = locked target if exists and (clear or rico available) else highest score. Better: choose primary as bestScore target (lock bonus handles switching). `aimAngle = primary.aim` if clear. If primary not clear, try other clear targets sorted by score within 120 of primary? Simpler: iterate sorted targetList; prefer `primary` if clear; else first clear target in sorted list, set aimAngle to that; if none clear, ricochet search on top 2 targets; else brick/none. Keep `memory.aimTargetId` lock for aim: once aiming at a clear target, keep it while its ray stays clear and cooldown > 0 (until shot fired) to avoid switching mid-turret-turn. Implement:
- Determine candidate aim target: if `memory.lockAimId` set and corresponding targetInfo has `clear` and `tick - memory.lockAimTick < 90` and `Math.abs(wrapAngle(info.aim - prevAimAngle)) < 0.45` (target didn't teleport), keep it unless primary different target clear and primary score > info.score + 80.
Simpler robust: target lock via `memory.targetId` bonus (+80) and choose `chosen` = first clear in sorted targetList (so targetId sticks via bonus). Since `targetId` updated to `chosen.f.id` when chosen direct, stickiness works. When not clear, ricochet on top targets.

Aim smoothing: enemies' velocity noise can jitter aimAngle. Smooth desired aimAngle via angle lerp when same target: `aimAngle = prevAim + wrapAngle(aim - prevAim) * 0.55` stored in memory when memory.aimTargetId === chosen target, else direct aim. Turret rate 6.5 rad/s is fast (0.108 rad/tick), smoothing factor 0.6 fine.

Ricochet validation & fire: when shotKind==='rico', set aimAngle = rico.angle. Fire check always uses trace along `self.turretAngle` with maxBounces:
- Compute `shotTrace = traceShot(state, self.x, self.y, self.turretAngle, maxRange, maxBounces, foes, bSpeed)`.
- Fire if cd <= 0.03 and `shotTrace.bestD < (shotTrace.bestBounces > 0 ? 13.5 : 16.5)` and `shotTrace.bestTime < 4.5` and `shotTrace.firstWallDist > 26` (if ricochet intended, firstWallDist is distance to first bounce wall which could be 60px away — that's fine! Muzzle safety is distance to wall along initial direction before bounce = firstWallDist, so >26 ensures not bouncing right off adjacent wall at muzzle. Good).
- For direct shots also check `shotTrace.bestBounces === 0` OR allow ricochet hits opportunistically (a bounce shot predicted to hit within 13.5 is good! allow it). So just threshold by bestBounces.
- Don't require `shotKind` for firing: even when moving/no clear target, if current turret happens to line up on a hittable enemy trajectory, fire. Only when deliberately aiming brick and turret pointing at brick would trace not find enemy, then brick fire branch handles it.
- Brick fire branch: if `brickAim` and cd<=0.03 and angle diff turret-brickAim < 0.055 and ray to brick center clear of other steel -> fire.

Now movement candidate evaluation details:

Strategic goal recompute every 12 ticks (or when goal invalid / zone urgent):
- Compute `safeLim = Math.max(24, Math.min(z.radius - 28, z.radius - shrinkRate * 1.8 - 28))`. Note when z.radius approaches 55, z.radius - 28 = 27 -> safeLim 24. Fine. When zone radius 600, safeLim = 572. So staying within 28px of edge current and 1.8s future shrink. Actually earlier I wanted more margin: `margin = Math.min(60, z.radius*0.25)` -> safeLim = max(20, min(z.radius - margin, z.radius - shrinkRate*2 - 30)). With z.radius=600 margin 60 -> 540. With z.radius=100 margin 25 -> min(75, 50)=50. Good.
- Pickup goal if bestPickupScore > threshold.
- Low hp cover goal: sample 36 candidates around self at radii [70,130,200] (12 angles each), filter circleFree(19.5) and inside safeLim+15, score by exposure*exposureW + distanceToGoal terms, pick best cover point if hp <= 45 or (hp <= 65 and threatsExposing >= 2). Store goal for ~20 ticks.
- Otherwise combat anchor: sample candidates around self (rings [80, 150, 230, 310] * 12 angles = 48) plus current position, evaluate local positioning score directly as goal; OR compute combat desired position relative to primary and path there. Sampling candidates directly for combat and choosing best as goal every 12 ticks works great and avoids orbit-to-wall: goal is a concrete reachable free point. Then path/steer toward it. Add stickiness: keep previous goal point bonus (or evaluate candidates relative to previous goal blend). Simpler: store goal and refresh every 12 ticks, candidates around current self mean goal moves along with self smoothly.
  Score candidate:
  ```
  const cdz = hypot(px-z.x, py-z.y);
  if (cdz > safeLim + 20) pen += (cdz - safeLim)*30; // strong keep in zone
  const dSelf = hypot(px-self.x, py-self.y);
  let s = dSelf * 0.35; // prefer not running too far without reason
  // wall/boundary margin
  const edgeD = Math.min(px, py, arena.width-px, arena.height-py);
  if (edgeD < 65) s += (65-edgeD)*4;
  // enemy distances & exposure
  for each foe within 800:
     const fd = hypot(px-f.x, py-f.y);
     const aimed = Math.abs(wrapAngle(Math.atan2(py-f.y,px-f.x) - f.turretAngle)) < 0.22;
     const los = rayClear(arena, f.x, f.y, px, py); // point LOS
     if (los) {
        const closeness = fd < 400 ? (400-fd)/400 : 0;
        s += expW * (0.35 + closeness) + (aimed ? expW*0.45 : 0);
        // turret line penalty
        const lineD = ... perpendicular dist from p to enemy line; if (lineD < 24 && fd < 600) s += 35;
     }
     if (fd < 110) s += (110-fd)*3;
  if (primary) {
     const pd = hypot(px-primary.f.x, py-primary.f.y);
     const desired = openMap ? 370 : 285;
     s += Math.abs(pd - desired) * 0.7;
     // bonus if can shoot primary from candidate
     if (rayClear(arena, px, py, primary.lx, primary.ly)) s -= 85;
  } else {
     // no enemies: head toward safe zone interior
     s += hypot(px-z.x, py-z.y) * 0.5;
  }
  ```
  `rayClear(arena, x0,y0,x1,y1)` checks segment clear of steel/brick with point sampling step 8 (plus radius 4). Write `segmentClear(arena,x0,y0,x1,y1,rad)` generic.
- Also consider pickup goals using A* if far.

Path / steering:
If goal distance > 40:
- if `segmentClear(arena, self.x,self.y, gx,gy, 19)` use direct dir to goal.
- else use A* path (recompute if path stale >20 ticks or goal moved >50). Waypoint follow.

Then desired vector `des = dirToWaypoint`. Add mild wall repulsion from nearby tiles within 36px (weight ~1.5 max) and enemy separation (<65px).
Candidate headings 24: angle `k*2π/24`. Score:
- free24 = circleFree(pos+dir*24, 19.2), free45 = circleFree(pos+dir*46, 19.2). If !free24 score -= 60 else if !free45 score -= 14.
- alignment with des: `score += (dx*desX + dy*desY) * 3.2` (des normalized).
- simulate future positions at t=[0.12,0.24,0.38]: px = self.x + dx*speed*t (speed = 100 or current effective max 105; use 95), py similarly. If !circleFree(px,py,19) score -= 20 (additional safety).
  Zone check at t=0.38: if dist to zone center > safeLim+15 score -= (excess)*0.6.
  Bullet check: loop bullets (non-self):
    bx = b.x + b.vx*t, by = b.y + b.vy*t; d2 to (px,py). If d < 34: score -= ((34-d)/34) * (t<0.2 ? 22 : (t<0.3 ? 14 : 8)).
  Pre-fire line check at t=0.2? covered by exposure line penalty mild: for up to 4 nearest foes aimed at us, distance from candidate point to their aim ray... skip to keep code simpler, exposure goal handles macro.
- inertia bonus: if memory.lastSteerAngle defined, score += Math.cos(a - memory.lastSteerAngle)*0.4.

Chassis control:
```
const curAngle = self.angle || 0;
let diff = wrapAngle(steerAngle - curAngle);
if (!memory.reverse) { if (Math.abs(diff) > 2.05) memory.reverse = true; }
else { if (Math.abs(diff) < 1.25) memory.reverse = false; }
const targetCh = memory.reverse ? steerAngle + Math.PI : steerAngle;
const dc = wrapAngle(targetCh - curAngle);
let turn = clamp(dc * 3.4, -1, 1);
let move = memory.reverse ? -1 : 1;
move *= clamp(1 - Math.abs(dc)*0.42, 0.45, 1);
```
If we are at goal (dSelfGoal < 28 and not dodging): move small strafe? Still evaluate headings with small des magnitude -> alignment small, bullet avoidance dominates, and move scaled by des magnitude (`move *= clamp(desMag, 0.25, 1)`). When holding cover, slight movement (0.3-0.5) makes us harder to hit while staying near cover. Set move minimum 0.35 when threats exist, 0.2 otherwise.

Unstick: track positions every 10 ticks: if moved < 8 over 20 ticks while |move|>0.4 -> unstickUntil = tick+26, unstickDir = angle away from nearest wall / reverse. During unstick override steerAngle to away-from-wall or perpendicular, reverse toggled off/on cleanly: set steerAngle directly so chassis logic drives. Also clear path on unstick.

Mud & boost: A* cost mud 2.3, boost 0.8. Combat candidate penalty if tile at candidate is mud (3) * 60 (slows dodging), bonus for boost mild? Don't need.

Check `state.self.radius` may be 18; use `selfR = self.radius || 18`, clearance `selfR + 1.8`.

Check `self.shield` could be number (shield count) or boolean; `const hasShield = !!self.shield`.

Cooldown units: previous code `cd <= 0.04` implies cooldown is seconds remaining. Good.

Enemy turretAngle and cooldown: use raw fields with defaults.

bulletLifeSec from constants (5) -> maxRange = Math.min(1500, bSpeed*bulletLifeSec) (1800 cap 1500 fine, bullet life 5s*360=1800; use 1700). Traces step 5 -> 340 iterations * enemies 12 = 4000 ops per trace. Fire check once per tick = fine. Ricochet search 20-40 traces * 340 = ~13k iterations every 10 ticks -> fine, but each trace loops foes (limit foes passed to top 3 target candidates for rico trace to reduce cost). Do pass `ricoFoes = targetList.slice(0,3).map(t=>t.f)` to trace during search. Validation of cached rico: trace with foes = [targetFoe] and check bestD < 13.5 && bestBounces >= 1 && bestId === targetId? Trace returns best among given foes, so pass just the target foe -> bestD is miss distance to that target, bestBounces bounces at closest approach. Require bestBounces >= 1. Also ensure closest approach happens after bounce: if bullet passes near target before bouncing and then bounces, bestD might be at pre-bounce point. Track `bestD` per bounce phase or track `bestDAfterBounce` separately! Simpler: add parameter `minBouncesForHit` to trace: only evaluate enemy distances when `bounces >= minBounces`. For fire trace use minBounces=0 (any), for rico search/validation use minBounces=1 (only after at least 1 bounce). Also limit evaluation to `bounces <= maxBounces` naturally. Nice and clean.

For fire trace, if best hit has bestBounces===0 vs 1 thresholds: trace returns best overall (could be pre-bounce near miss 12px vs post-bounce 30px -> picks pre-bounce 12 and fires a direct-ish shot that misses? 12px < tank radius 18+3=21 so 12px actually HITS! Tank radius is 18, bullet radius 3 -> collision sum 21. Threshold 16.5 is conservative (well inside 21), and rico threshold 13.5 also inside 21. So firing on bestD<16.5 is genuinely high-probability hit given position estimate. Even lead error of ~10px still hits often. Use direct threshold 17, rico threshold 14.5. This should boost hitRate from 14% toward 25%+.

One concern: trace along current turret fires at enemies even when `aimAngle` is rotating toward rico or brick; that's good (opportunistic accurate fire), and brick fire only when no enemy shot fired this tick.

A* implementation: reuse binary heap, 8 directions with corner check, closed arrays typed. N=504. Use allowBrick=false first; if null allowBrick=true (brick cost 10). Ensure `tkNearestCell` start allows current cell even if brick? self can't be inside brick. Circle radius for cell traversal: grid cells are 40px, tank diameter 36+margin -> 4-dir corridors fine; diagonal move only if adjacent orthogonals are passable (not steel, and not brick if !allowBrick). Path smoothing: advance waypoint if `segmentClear(...,19.2)` to path[idx+1].

Zone projection: when computing goal, if outside safeLim, pull back to safeLim along zone vector (but check circleFree; if inside wall, nearestFreePoint). Our candidate penalty also handles.

Memory init on rulesVersion change: reset cached path, vLines, hLines, track map signature (`arena.mapName`? arena has no name; use grid reference or tick < memory.lastTick to detect new match). Since memory resets each match per spec, rulesVersion check enough. Still guard `if (state.tick < (memory.lastTick||0))` reset memory fields so cross-match memory reuse safe.

Now write notes & review sections concisely, then code (~650 lines? aim ~500 lines, compact but readable). Ensure `think` is declared and all helpers global functions (no external dependencies). Avoid modern syntax issues? Standard ES6 const/let fine (previous code used them).

Let's double check numbers for post-match say (<=24 chars per radio say in bot). In `out.say`, keep strings <= 24 chars. Section `## 赛后发言` is lounge message, 1-2 sentences.

Let's write code now mentally verifying key functions:

`segmentClear(arena, x0, y0, x1, y1, rad)`:
```
const d = Math.hypot(x1-x0, y1-y0);
const steps = Math.max(1, Math.ceil(d / 9));
for (let i=1;i<=steps;i++){
  const k = i/steps;
  if (!circleFree(arena, x0+(x1-x0)*k, y0+(y1-y0)*k, rad, true)) return false;
}
return true;
```
For LOS from enemy to candidate `rad=4` (bullet clearance) — circleFree checks bounds rad 4, steel and brick (brickBlocks true). Good: bricks block sight until destroyed. For target shooting LOS `rad=4` also good. Note enemy itself might be adjacent to wall; starting sample i=1 at d/steps small near enemy -> if enemy at x=20 and wall at x=0, circleFree at x=24 rad 4 true. Fine.

`rayFirstBlockDist(arena, x, y, angle, maxDist)`:
march d from 4 step 4 to maxDist, point (x+cos*d, y+sin*d); if outside [3,w-3]/[3,h-3] or tile 1 or 2 return d. Return maxDist. Used for muzzle wall distance (muzzle at 20px; if wall closer than 24 along aim don't shoot unless brick target). In trace we already compute firstWallDist including brick end? In trace when tile==2 (brick) we break; set `firstWallDist` before break if not wallSeen -> brick absorbs and `traveled` is distance to brick. If brick is at 30px and enemy predicted at 50px, trace stops at brick, bestD computed only along free path so bestD won't match enemy behind brick unless enemy peeks close (<17px from brick hit point). firstWallDist > 24 avoids firing when brick/steel closer than 24px from muzzle. Good.

In trace, muzzle start at 20px from center: check if starting point itself inside wall (tank hugging steel facing it): if tileAt(muzzleX,muzzleY) is 1 -> firstWallDist = 1 and break (or reflect? bullet spawns inside steel, engine probably bounces or absorbs; treat as blocked no fire unless ricochet? no fire).

Enemy track for velocity: store `memory.enemyTrack[id] = {x,y,vx,vy,tick}`. Compute:
```
let vx = typeof e.vx==='number'?e.vx:0, vy = ...;
if (tr && tick > tr.tick) {
  const mdt = (tick-tr.tick)*dt;
  const mx = (e.x-tr.x)/mdt, my=(e.y-tr.y)/mdt;
  // engine vx can be 0 when blocked while position barely changes; use measured if speed discrepancy large
  if (Math.hypot(vx,my? no)) ...
}
```
Simpler: use e.vx,e.vy directly if magnitude > 5, else measured delta if delta small (<200). Blend 0.75 current + 0.25 prev smoothed stored:
```
const prev = tr ? tr.svx : vx;
let svx = vx*0.75 + prev*0.25, svy = ...;
```
Store back. Scale by lead factor 0.9 for aimVx/aimVy. If enemy speed is 105 max, fine.

Pickups value: distance via path unknown, euclidean ok. Only consider pickups inside safe zone (`hypot(p.x-z.x,p.y-z.y) < safeLim`). Value:
- heal: hp < 95 ? 150 + (100-hp)*6.5 : 0
- shield: !hasShield ? 290 : 15
- rapid: 175
minus pd*0.85, minus 70 per foe within 100px of pickup. Threshold > 230. Heal when hp=50 -> 150+325 = 475 - dist; very attractive and good for survival.

Low-hp cover: handled naturally by candidate exposure weight `expW = self.hp <= 35 ? 520 : (self.hp <= 60 ? 320 : 155)` and combat distance preference relaxed when hp low: when hp<=45, don't require proximity to primary (weight distance to primary 0.2 instead of 0.7) so it actually retreats behind cover instead of orbiting at 285. Also hold cover goal for 20 ticks rather than re-sampling away. Implement `memory.coverMode` boolean set each tick from hp & nearby threat; goal recompute interval 16 ticks (or immediate on hp drop > 10 since lastGoalHp).

Goal position finalize: project into zone safeLim (if outside pull to safeLim*0.95) and if !circleFree find nearest free via small ring search. Store `memory.goalX/Y`.

Candidate goal evaluation includes `dSelf*0.35` which for low hp might prefer current exposed spot if exposed penalty not enough; with expW 520 exposed penalty ~180-500 vs moving 150px costs 52, so moving to unexposed wins. Good.

Steering when goal reached (`dGoal < 24`): des vector = small orbit perpendicular to primary direction so tank strafes in place rather than sitting still: set des to tangent of vector to nearest threat with magnitude 0.45 (inside zone and free? candidate heading check ensures wall/zone/bullets safe). Nice: keeps moving laterally making enemy lead miss. If hp low cover, des magnitude 0.3.

Let's ensure `move` when turning: `move *= clamp(1 - Math.abs(dc)*0.45, 0.4, 1)`. With chassisTurnRate 3.8 rad/s, dc=0.5 -> turn=clamp(1.7,-1,1)=1, turns fast. Reverse hysteresis thresholds 2.05/1.25 rad (~117° enter, 72° exit). Good, prevents rapid forward/reverse flipping.

Let's finalize and write response in Chinese with required sections and full code.