## RAW COT 原始思考链

Let me understand what's being asked. This is a tank battle game (like a programming contest). I'm "HY 4" (hy-4), one of 13 drivers. I need to write a controller in JavaScript with `think(state, memory)` entry point.

This is Round 0 · Design from scratch (第 0 轮 · 从零设计). So there's no prior battle report, no previous script, no notes, no referee records. I need to:
1. Write "## 复盘与思考" (Review & Thinking) - explain what this version changes, why, and how to validate next match. Since this is first round, write clearly the plan and what to look at after the match.
2. "## 战术笔记" (Tactical Notes) - my private notes.md, full text when needing to update private memo.
3. "## 赛后发言" (Post-match speech) - one or two sentences, can be empty. `say` max 24 chars.
4. Finally deliver complete independent controller in ```javascript code block.

The AGENTS.md says: "复盘挑一件真影响输赢的事。打了几发才命中，多少血丢在圈外，拿战报里的数说话。上回猜错就认，没把握的留作猜想。第一轮还没交手，写清准备怎么打、打完看什么。战绩只报实测结果，省掉介绍助手身份的开场白。" - First round hasn't fought yet, write clearly how to prepare to fight and what to look at after. Only report measured results, skip intro of assistant identity.

"只在回复里交付复盘和完整控制器，不调用工具或读写文件。体检时只按握手要求简短回复。" - Only deliver review and complete controller in reply, don't call tools or read/write files.

So I should NOT use tools. Just respond.

Let me design a solid controller.

Key parameters:
- Arena 1120x720, tileSize 40, cols 28, rows 18
- tankSpeed 105 px/s, bulletSpeed 360 px/s, cooldown 0.82s, damage 14, bounces 1
- vision full map (0)
- mud speed ×0.55, boost ×1.45
- zone center (560,360), initial radius 665.7, shrinks from frame 1 at 6 px/s continuously, min 55, at full time radius 215.7
- Out of zone: 8 hp/s per frame, ignores shield
- 3 pickups at frame 0: heal (560,360), shield (220,360), rapid (900,360). Then every 7s random spawn 1.
- Win: last survivor. Timeout: survival first, then kills, then remaining hp. Dead tanks ranked by survival time. N cars, 1st gets N points, kth (k≥2) gets N−k points, ties split, each kill +1 point.
- Mode: ffa · free-for-all, 4 games, each max 4500 frames (75s)
- Maps: #0 十字要塞 (Cross Fortress), #1 砖墙迷宫 (Brick Maze), #2 空旷狙击场 (Open Sniper Field), #3 四象限据点 (Four Quadrant Hill)
- modeConfig has bossHpMultiplier etc. hill stuff but mode is ffa so hill maybe not active. Let me check: hill has active flag; hillShiftSec etc. For ffa mode, hill may be inactive. But rules mention "占点时机" - hill occupancy timing in general. I'll handle hill if active but priority on survival/kills.

Physics:
- dt = 1/60
- tankRadius 18, bulletRadius 3
- chassisTurnRate 3.8 rad/s, turretTurnRate 6.5 rad/s
- bulletLifeSec 5, pickupRadius 12, healRatio 0.4, rapid duration 8s, rapid cooldown scale 0.5, shieldBlocks 1, zoneMinRadius 55, pickupIntervalSec 7, spawnCooldownSec 0.35, muzzleInset 1, bulletStep 4, recoilSec 0.14, separation 0.56

Return {move, turn, aimAngle, fire, say}. move forward/negative reverse, turn chassis steering, both [-1,1]. aimAngle is turret world angle, or use turretTurn ∈ [-1,1]. fire bool. say optional max 24 chars.

Let me think about strategy.

Since it's FFA with 13 tanks, last survivor wins, and each kill +1 point, survival is paramount. Zone shrinks from start (6 px/s), so by end radius 215.7. Out-of-zone damage 8 hp/s — relatively mild but accumulates. Actually 8 hp/s * 75s = 600 if constantly out, but you won't be. Being out for 10s = 80 hp. So staying in the circle matters.

Given 13 tanks in a 1120x720 arena with walls, combat is chaotic. Survival strategy: stay near cover, avoid being hit, take shots when safe. Kills give points too. 

Let me consider: damage 14, cooldown 0.82s, so ~17 dmg/s max if all hits land. To kill a 100hp tank takes 8 hits (7.14 → 8). With rapid (cooldown 0.41s) it's faster.

Bullet travel: 360 px/s. At typical engagement distance 300-500px, travel time ~0.8-1.4s. Need lead prediction: aim at enemy position + velocity * time-to-target. Also consider ricochet (bounces 1) off steel walls.

Movement: chassis turn rate 3.8 rad/s ≈ 218°/s. Tank moves in direction of chassis angle presumably (move is forward along chassis angle). Actually "angle(底盘)" is chassis angle, "turretAngle" is turret world angle. So aimAngle controls the turret, move is along chassis angle. Hmm — need to confirm: "move 前进/负值倒车，turn 底盘转向" — move forward/backward, turn chassis steering. So movement direction follows chassis `angle`, and turn changes `angle` at chassisTurnRate * turn. Turret can independently aim via aimAngle (world angle) at turretTurnRate.

Actually aimAngle is world angle directly — maybe set instantaneously? "aimAngle 是炮塔世界角" - turret world angle. If we return aimAngle, does the turret snap or rotate at turretTurnRate? Likely it rotates toward aimAngle at turretTurnRate (6.5 rad/s). Let me assume the engine rotates turret toward requested aimAngle with max turretTurnRate. I'll compute an aim angle and let it slew. Alternatively use turretTurn which is [-1,1] relative turn rate. Using aimAngle is simpler and robust — if it snaps, great; if it slews, also fine.

Fire: boolean. Should fire when turret is aligned with target and line of fire is clear (or ricochet intended), and cooldown ready (we can check self.cooldown? The field `cooldown` in state — likely remaining cooldown timer). Actually self has `cooldown` field; rules has cooldown 0.82. Probably `self.cooldown` is remaining time until can fire. Let's check: fields include `rapid, cooldown` — hmm, rapid might be remaining rapid duration or a flag, cooldown remaining. I'll treat self.cooldown as remaining cooldown seconds (fire only if <= 0 or small). To be safe, fire when cooldown <= dt*1.5, but also gate with our own memory-based cooldown tracker in case field semantics differ. Actually can't hurt to rely on memory: track lastFireTick, cooldown = 0.82 (or 0.41 with rapid) and rules from state.rules. Use state.rules.cooldown to be version-safe. Let me use memory.lastFireTick and computed cooldown from rules + rapid state.

Let me handle "rapid" — likely remaining seconds of rapid buff or boolean flag. I'll use `self.rapid > 0` meaning active; then effective cooldown = rules.cooldown * 0.5 (from constants.rapidCooldownScale). Also `shield` field = shield charges (blocks one bullet). shieldRegen countdown.

Plan for the controller:

1. Parse state, recompute constants on first tick or rulesVersion change:
   - effective cooldown, bullet speed, zone params, etc.
   - Actually just read from state.rules each frame (cheap), but per instructions "首帧和版本变化时根据实际 rules、constants、modeConfig 与地形重新计算射程、提前量、避险和占点时机，清除过期路径" — do that on first frame/rulesVersion change.

2. Zone safety:
   - zone.x, zone.y, zone.radius. If distance from center > radius - margin (e.g., radius - 40), steer toward center. Since center is fixed at (560,360) and radius shrinks linearly, we can compute target.
   - Since damage is only 8/s out of zone, don't panic but avoid prolonged exposure.

3. Enemy threat assessment:
   - For each enemy, compute distance, aim threat (is their turret pointing at me?), incoming bullets.
   - Incoming bullets: for each bullet, predict if it will hit me (closest approach to my position along bullet trajectory within its life, accounting for walls? simple version: compute time to closest approach, if < threshold and distance < tankRadius+bulletRadius+margin, mark danger). Then dodge: move perpendicular to bullet velocity.

4. Shooting:
   - Choose target: nearest enemy that is (a) within effective range, (b) has line of sight (no steel/brick blocking), or a ricochet opportunity.
   - Lead: t = dist / bulletSpeed; predicted pos = enemy.pos + enemy.vel * t (maybe iterate twice). Aim at predicted pos.
   - Check turret alignment: |angleDiff(self.turretAngle, aimAngle)| < ~0.08 rad before firing (if turret slews at 6.5 rad/s, one frame = 0.108 rad, so tolerance ~0.12).
   - Line-of-sight check via ray marching on grid with step ~4-8px, checking steel (1) and brick (2). Brick absorbs bullets, so avoid shooting through brick unless intending to break it (3 hits to destroy). Actually breaking brick could be useful to open paths, but not priority. Steel reflects — we could use ricochet but complex; skip for v1, maybe note as future.
   - Also avoid friendly fire? friendlyFire false, allies exist but mode ffa with 13 drivers — team field might be per-bot team. In FFA likely each is own team; "friendlyFire":false (同模型友伤) means same-model teammates don't hurt each other? Hmm "friendlyFire(同模型友伤)" — friendly fire for same model? Actually states all allies are "全部存活队友" (all living teammates). In FFA, maybe no allies. But to be safe, avoid shooting if an ally is in the line of fire and friendlyFire is true. If friendlyFire false, bullets pass through allies? Probably friendly fire disabled means no damage to allies; still might block bullet? Unclear. Keep simple: don't target allies, and if friendlyFire true, avoid firing when ally close to line.

5. Movement:
   - Combine: zone center attraction, avoid walls/obstacles, dodge bullets, seek pickups when safe, maintain distance from dangerous enemies, strafe around target.
   - Implement a candidate-direction scoring approach: sample N directions (e.g., 16 or 24 angles), for each compute a desired velocity vector (project along chassis? but chassis has turn rate limit). Actually movement is constrained: `move` along chassis angle, `turn` rotates chassis. A robust simple approach: choose desired heading, compute turn = clamp(angleDiff(desiredHeading, self.angle)/ (chassisTurnRate*dt), -1, 1), and move = 1 if facing roughly desired direction (|diff| < ~1.2 rad), else maybe reverse if diff > 2.0 (back up), or 0 while turning. Use reverse when desired direction is behind (>2.2 rad) — backing up (move=-1) with chassis angle pointing opposite direction. Actually reversing: move=-1 moves backward along chassis angle = direction angle+π. So if desired heading is roughly opposite to self.angle, use move=-1 and turn toward desiredHeading+π.

   Scoring each candidate direction:
   - + attraction to zone center when outside safe radius (strong weight)
   - - penalty for getting too close to walls/steel/brick along a short lookahead (e.g., 60px) — collision avoidance
   - - penalty for heading into mud (speed ×0.55) — mild
   - + bonus for boost tiles
   - - penalty for moving toward incoming bullet impact lines (danger)
   - + attraction to nearby valuable pickups (heal if hp<70, shield if no shield, rapid always good) within some distance, weighted by safety
   - - penalty for being too close to enemies (prefer mid-range ~250-400px) or too far (can't hit)
   - + small bonus for keeping target in good firing range
   - - penalty for moving out of zone / toward zone edge
   - random jitter / hysteresis in memory to avoid oscillation: keep last desired heading with a persistence bonus, and remember stuck detection (if trackDistance not increasing... actually trackDistance is total distance traveled). Detect stuck: compare position over last ~30 ticks; if displacement small, pick a different direction / reverse.

   Actually simpler and quite effective: potential-field steering with obstacle ray checks. Let's do candidate directions (24), each with a short simulated path of ~0.5s (30px at 105px/s... 0.5s = 52px) checking tile collisions.

6. Pickups: pickups spawn at (560,360) heal, (220,360) shield, (900,360) rapid at frame 0, then every 7s random. Note pickup at center (560,360) is in the zone center — good. Shield at (220,360) is 340px from center, inside initial radius but at final radius 215.7 it's out of zone. Rapid at (900,360) 340px from center, also out at end. So early grabbing matters. At 105px/s, 340px takes 3.2s. Zone shrinks 6px/s so at t=3s radius ~647 — still fine.

Priority: grab center heal early if hp low; shield is very valuable (blocks one hit = 14 damage, effective +14 hp, plus prevents being burst). Rapid doubles fire rate for 8s — strong for kills. But moving to 900,360 might expose to enemies. Let's include pickups in scoring with value based on type and our state, plus safety discount.

Since 13 bots spawn somewhere — spawn positions unknown. Might be spread around. With full vision we know enemy positions.

7. say: optional, max 24 chars. The "赛后发言" in text is separate; in code `say` could be set occasionally. AGENTS.md says 车载无线电 say 会飘在炮塔上，每次最多 24 字。Let's have the controller send a short taunt occasionally, e.g., on kill or when winning. Keep minimal — maybe say something on first kill. Actually to avoid wasting, fine to include small logic: if self.kills increased, say "漂亮" or similar. But careful: 24 chars. Let's include a small set: on kill "一发入魂" etc. Actually let's keep it simple and not spam.

Let me now write the actual code carefully.

Key details of state fields:
- state.tick, state.dt, state.scenario, state.arena{width,height,tileSize,cols,rows,grid,durability,tiles}, state.self, state.enemies[], state.allies[], state.bullets[], state.pickups[], state.zone, state.hill, state.rules, state.mode, state.modeConfig, state.constants, state.rulesVersion, state.rulesDelta.

Grid: grid[row][col] with tile ids; durability[row][col] for brick HP (3 max). tiles: empty=0, steel=1, brick=2, mud=3, boost=4, brickMaxHp=3, mudSpeedScale, boostSpeedScale.

Let me write helper functions inside think (no external deps). Use memory to store persistent data: memory.init, memory.rulesVersion, memory.lastFireTick, memory.prefDir, memory.stuckCheck, memory.lastPos, memory.stuckUntil, memory.wallRepel, memory.lastSayTick, memory.kills.

Bullet dodge details: bullets have x,y,vx,vy (velocity px/s presumably), life (seconds remaining?), owner, botId, team, bounces, maxBounces, damage. Bullet velocity magnitude = bulletSpeed 360. Compute relative to my position: r = (bx - mx, by - my). t_closest = -dot(r, v)/|v|². If t_closest in [0, min(life, 1.2s)] and |r + v*t_closest| < tankRadius+bulletRadius+~14, then danger. Dodge direction = perpendicular to bullet velocity, choosing side that moves away from impact line: sign based on cross product of bullet dir and r. Also ignore bullets owned by self (can't hurt self) and maybe allies if friendlyFire false? Actually enemy bullets only; allies' bullets with friendlyFire false don't damage me. I'll consider bullets whose owner != self.id, and if friendlyFire false, ignore bullets from allies' botId? To be safe, just consider all bullets not owned by self — dodging extra is harmless.

Wall ray check: function tileAt(x,y) returns tile id at pixel. col = floor(x/40), row = floor(y/40). Bounds: outside arena → treat as steel (boundary reflects, so avoid). Actually out of bounds = boundary; car would collide. Treat as blocking.

Line of sight for shooting: march from muzzle to target predicted pos in steps of 6px; if hits steel (1) → blocked (but steel reflects — could still ricochet but skip). If hits brick (2) → blocked (absorbed). Return clear boolean and also distance to first wall.

Actually need to consider that our own tank is near walls; shoot origin = self pos + dir * (tankRadius + muzzleInset). Let's use self pos + aimDir * 20.

Turret alignment: we return aimAngle; if turret slews at turretTurnRate 6.5 rad/s, per frame max 0.108 rad. Fire if |wrap(self.turretAngle - aimAngle)| < 0.14 (generous) — risk of firing while off by up to 0.14 rad → at 400px that's 56px miss. Better tolerance 0.08 (32px at 400px, target radius 18 + bullet 3 = 21 → could miss). Hmm. Let's use 0.06 rad tolerance (24px at 400px). But if turret snaps instantly to aimAngle, no issue. If slews with 0.108/frame, we need to wait until within 0.06 — could overshoot/oscillate? Rotating toward target, once within 0.06 we fire. Fine. Let's use tolerance = max(0.05, turretTurnRate*dt*0.75) ≈ 0.081. Hmm 0.081*400=32px. With lead prediction errors also. Let me use 0.07.

Actually we could compute the "actual" firing angle as current turretAngle (since fire shoots along turretAngle presumably) and only fire when aimAngle ≈ turretAngle. Good.

Lead prediction: iterate:
```
let t = dist / bulletSpeed;
let px = e.x + e.vx * t, py = e.y + e.vy * t;
t = hypot(px-mx,py-my)/bulletSpeed;
px = e.x + e.vx*t; ...
```
Also clamp e.vx,vy magnitudes to tankSpeed (they may be reported weirdly). If velocity is 0 (many bots might not have vx,vy? field exists). Fine.

Target selection score: prefer enemies with clear LOS, closer distance (but not too close?), lower hp (finish kills for points), and those aiming at us (threat). Weight:
```
score = 100 - dist/8 - (blocked?1000:0) + (100 - e.hp)*0.4 + threatBonus
```
Add bonus if enemy is aiming at me (defensive priority) and if enemy is low hp.

Ricochet: bounces=1 enables one bounce off steel walls. Advanced: compute bounce shot if no direct LOS. This is a nice feature given "隔着钢墙借一发反弹" mention in AGENTS.md. But implementing full mirror geometry is doable: for each enemy, consider reflecting the target across a steel wall plane (axis-aligned tiles → horizontal/vertical planes). Approach: find candidate bounce points on steel wall surfaces. Simpler: use mirror image of target across wall surfaces and check LOS along straight line to mirrored target; the intersection with the wall plane gives bounce point.

Let me consider: steel tiles are axis-aligned squares. A bullet traveling toward mirrored target hits the wall face; if the wall segment there is steel and the bounce count allows, it reflects. For horizontal wall face (top/bottom of a steel cell), mirror target y across that y-line: y' = 2*yface - y. For vertical face: x' = 2*xface - x. Then aim direction to mirrored point; check that the straight ray from shooter to mirrored point crosses the face at a point covered by steel, and that no other wall blocks before reaching the face, and that after bounce the reflected path to actual target is clear. Complexity moderate. Might be worth including but risk of bugs/wasted shots. Given "想贴脸换血，还是隔着钢墙借一发反弹，你定" is flavor. Since first round with no data, I'll include a modest ricochet attempt: only if no direct-LOS target available and memory says cooldown ready. Actually let's implement a reasonably careful version: enumerate a limited set of steel tiles near the shooter/target (e.g., steel cells within 500px of shooter), take their 4 faces, compute mirrored target, verify:
- ray from shooter to mirror point: first blocking tile is that steel face (or no blocking until face).
- bounce point lies on the face segment (within cell extents).
- after bounce, ray from bounce point to target (using reflected direction) is clear of walls (steel/brick) — ignoring the originating steel cell.
- predicted lead for target could be applied but complex; use current position for ricochet.

This adds a lot of code. Given 16ms frame budget and 60fps, with 13 enemies and ~maybe 200 steel cells, we must limit. Let's cap: only consider steel faces from tiles adjacent to empty space near the straight line, or limit to ~60 candidate faces. Actually simpler: sample candidate bounce points along steel cell faces near the enemy? Hmm.

Let me weigh: correctness and robustness > fancy features for round 0. A clean, robust controller that dodges, stays in zone, grabs pickups, and shoots with lead + LOS will likely do well. I can mention ricochet as a next-round idea in 复盘与思考 ("打完看什么"): check hit rate, whether shots blocked by steel, then add ricochet.

But AGENTS.md wants "复盘挑一件真影响输赢的事" and "第一轮还没交手，写清准备怎么打、打完看什么". So focus review on one thing: e.g., 命中率/开火数 vs 命中数 and 圈外掉血. Plan: prioritize zone + dodge, shoot only on clear LOS with lead. After match: look at 战报里的 hit 数、开火数、圈外掉血，判断是火控太保守还是走位吃圈伤。

I'll include a light ricochet attempt? Let's decide: include a bounded ricochet module since it's a differentiator and the rules explicitly give bounces=1. But keep it optional and only when no direct shot. Actually the risk: aiming at a mirror point and firing when turret aligned but our LOS check would else block. If ricochet logic has bugs, we might fire into walls wasting shots (cooldown 0.82s, 14 dmg potential — moderate cost). Given "打了几发才命中" metrics matter, wasted shots hurt. Let's implement carefully with solid ray casting.

Actually, let me implement a unified shot evaluation:
- For each enemy (sorted by priority), compute direct aim with lead and check `rayClear`.
- If none clear, attempt ricochet: for a limited set of candidate bounce faces, compute aimpoint (mirrored predicted target), check `rayClear` from shooter to bounce point (ignoring the bounce steel tile), and check reflected ray from bounce point to predicted target is clear, and bullet bounce count allows (maxBounces ≥ 1; our bullets start with bounces 0). Then aim at mirrored predicted position.
- Fire if aligned.

Ray clear function: march in steps of 5px from (x0,y0) to (x1,y1), skip first few px (own tank), get tile; if steel or brick → blocked, return {clear:false, tile, hitX, hitY, dist}. Also boundary outside arena → blocked. Returns first blocking.

For ricochet we need first blocking to be a steel tile and the hit position to be on a face: for a steel tile at (col,row) with bounds [col*40,(col+1)*40] × [row*40,(row+1)*40], determine which face was entered using previous step position. Then mirror across that face line:
- vertical face x = col*40 (left) or (col+1)*40 (right) → x' = 2*xface - ex
- horizontal face y = row*40 (top) or (row+1)*40 (bottom) → y' = 2*yface - ey

Then aim direction = atan2(y' - my, x' - mx). But careful: the bullet must actually hit that face at a point that is steel (it does, by construction) and the bounce point must be within face extents (by construction since first hit is in that tile). Also bounce physics: reflection off axis-aligned wall flips vx or vy — equivalent to mirror geometry. Good.

Then verify outgoing ray from hit point to target (actual, not mirrored) is clear: march from hit point (offset slightly outward) toward target; ensure no steel/brick before reaching target. Note: first step might still be inside the steel tile if hit exactly on boundary; offset 1px outward along normal.

Also must ensure the angle of incidence isn't grazing (cos with normal > some min like 0.25) to avoid sliding along wall.

Candidate generation: iterate over steel tiles within, say, 600px of shooter and 700px of target? That's potentially many (map 十字要塞 may have lots of steel). Cap at e.g. 120 faces processed per frame, and only for top 3 target candidates. 16ms budget — JS can do a few thousand simple operations easily; 120 faces × 2 rays × ~100 steps = 24000 tile lookups, fine (<2ms). Let's cap total candidate rays ~40000 steps. Manageable.

Actually simpler: instead of iterating all steel tiles, iterate over steel tiles that are "visible" (we can just take all steel cells from grid, precompute list once per map/rulesVersion into memory.steelCells). grid is 28×18=504 cells; steel count maybe <150. Precompute once. Then for each of top ~3 enemies, iterate over steel cells within reasonable range, sort by proximity to midpoint, take top ~30. That's fine.

Let me also handle brick: brick absorbs bullet and loses durability 1 (3 hits to destroy). Direct shots through brick are blocked; but we might intentionally shoot brick to open a path if enemy behind — skip. However, note that `rayClear` should treat brick as blocking. Note durability: if brickHp is 1, shooting it destroys it — could be tactical but skip.

Now movement scoring details. Let's write:

```
function tileId(arena, x, y) {
  if (x<0||y<0||x>=arena.width||y>=arena.height) return 1; // boundary steel
  const c = Math.floor(x/ts), r = Math.floor(y/ts);
  return arena.grid[r][c];
}
```

Potential field scoring for candidate heading `h` (world angle). Compute a probe point at distance `probe = 55` px (about 0.5s of movement):
```
px = mx + cos(h)*probe, py = my + sin(h)*probe
```
Score components:
- Zone: desired radius margin `safe = zone.radius - 60`. d = dist((px,py),(zone.x,zone.y)). If d > safe: penalty = (d - safe) * 1.2 (strong, e.g., 200px out → 240 penalty). If currently outside zone: stronger 2.0. Also bonus for moving toward center when outside.
- Wall avoidance: check tiles along path at 18, 35, 55px; if blocking (steel/brick or boundary), penalty large (e.g., +300 per blocking sample, weighted by closeness). Actually we want to avoid collision: tankRadius 18, so any blocking tile within ~20px of center is collision. Use a `pathClear` test: sample at 12,24,36,48,60 px; if blocked → penalty 400/(step index+1)... let's do: if any blocked within first 40px → penalty 500; if blocked at 60 → 150.
  Also check side clearance: sample offset perpendicular ±20px at 30px ahead to avoid scraping.
- Mud: tile at probe if mud → penalty 25 (speed ×0.55). Boost → bonus 15.
- Bullet danger: for each threatening bullet, compute dodge direction; candidate h dot with dodge direction → bonus; penalty if h points into danger. Simpler: for each threat bullet, compute future position of bullet at t=0.4s: bx+vx*0.4, by+vy*0.4; if dist(probe, bulletFuture) < 60 → penalty 120. Also compute the perpendicular dodge vector `dv` and add bonus 60*dot(dir(h), dv_normalized).
- Enemy proximity: for each enemy within 500px, d = dist(probe, enemy). Ideal range ~260-420. penalty if d < 130 (too close, risk of brawl) = (130-d)*0.8; penalty if d > 520 = (d-520)*0.05 (too far to fight). Also penalty if enemy's turret is aimed at us and d < 500 (threat) — that's more about moving perpendicular to their aim.
- Pickup attraction: for each pickup, value: heal if hp < 75 → 60 + (75-hp)*0.5; else 10 (heal wasted if full). shield if self.shield < 1 → 70; rapid → 65 (if not rapid) else 20. If pickup is far (>450) discount heavily. If pickup outside zone+margin, penalty. bonus = value * clamp(1 - dist/500, 0, 1) * (1 - 0.7*dist(probe,pickup)/... hmm. Better: compute distance from probe point to pickup and from current pos; bonus = value * (d_current - d_probe)/probe (i.e., reward progress toward pickup), capped. That's a gradient: dot(dir(h), unit vector toward pickup) * value * w. Let's do: `bonus += value * dot(dir(h), toPickupUnit) * (1 - min(1, distCurrent/600))`. With value ~60, that yields ±60 influence — comparable to zone penalty scale. Let's set weights carefully.

Let me define normalized weights:
- zone penalty: (d - safe) * 1.5 when d>safe. If 100px beyond safe → 150. Strong.
- wall: 600 if blocked within 35px; 200 if blocked at 55px.
- mud: 30; boost: +20.
- bullet: +150*dot with dodge dir (dodge dir magnitude 1); -100 if probe near bullet future.
- enemy ideal range: penalty (150 - d)*0.6 if d<150; penalty (d-480)*0.08 if d>480.
- pickup: value up to 80 * alignment.
- persistence: +25 * dot(dir(h), lastDir) to reduce jitter.
- hill (if active): bonus for moving toward hill center when it's safe and we can contest; but careful — hill scoring gives points in koth mode only. mode ffa so hill.active likely false. Include small bonus if hill.active and hill.ownerBotId != self.botId and it's safe: +40 * alignment, plus stay-in-hill if we own it. Low priority.

Choose best h. Then:
```
diff = wrap(h - self.angle)
if |diff| < 0.35: move=1, turn = clamp(diff/(turnRate*dt), -1,1)
else if |diff| > 2.8: // reverse
   // desired backward direction: self.angle + π ≈ h
   revTarget = wrap(h - Math.PI)
   rdiff = wrap(revTarget - self.angle)
   move = -1; turn = clamp(rdiff/(turnRate*dt),-1,1)
else: turn = clamp(diff/(turnRate*dt),-1,1); move = (|diff|<1.4 ? 0.35 : 0)
```
Hmm moving while turning is useful. Let's set move = |diff| < 1.5 ? 0.6 : 0, scaled by (1 - |diff|/2). Actually speed isn't scaled by move value? move ∈ [-1,1] presumably scales speed: tankSpeed * move (maybe *terrain). So move=0.6 gives 63px/s. Fine.

Stuck detection: store in memory a ring of positions; if displacement over last 40 ticks < 25px while we intended to move, set stuckUntil = tick+30 and choose reverse / random direction. Also separation 0.56 constant relates to collision resolution. Let's implement: `memory.hist` array of [tick,x,y]; every frame push; keep last 45. If oldest exists and dist(current, oldest) < 20 and tick-oldest.tick>30 → stuck: force move=-1 for ~25 ticks and pick direction away from nearest wall. Add to scoring a "stuck" override.

Actually simpler: if stuck, set `h = wrap(self.angle + π)` (reverse) and turn=0, move=-1 for 25 frames. Let's do that.

Fire gating:
```
cd = rules.cooldown * (self.rapid>0 ? constants.rapidCooldownScale : 1)  // or 0.5
ready = (tick - memory.lastFireTick) * dt >= cd - 0.02  // also check self.cooldown if numeric
```
self.cooldown might be remaining cooldown seconds. Use: `ready = (self.cooldown === undefined || self.cooldown <= 0.03) && tick - lastFire >= cd/dt - 1`. To be robust: rely primarily on memory tracker, but if self.cooldown > 0.1, don't fire. Actually if self.cooldown is the configured cooldown value (0.82) rather than remaining, gating would never fire. Hmm. Field list: `rapid,cooldown` — ambiguous. I'll gate on memory only, and set lastFireTick when we return fire=true. That's safest. But if engine has spawnCooldownSec 0.35 and our memory tick tracking is fine, good. Also if fire=true but cooldown not ready, engine ignores it — no harm except our lastFireTick would be wrong (we'd think we fired). To mitigate: only set lastFireTick if we believe cooldown ready; and additionally track `self.hit`, `self.recoil` maybe indicates a shot was fired (recoilSec 0.14, `recoil` field = recoil strength). We could detect actual fire by recoil > 0 and update lastFireTick. Let's do: if self.recoil > 0 (or flash/hit?), set memory.lastFireTick = tick - ... hmm recoil lasts 0.14s ≈ 8 frames; would set lastFireTick repeatedly to recent ticks, delaying our next fire by 0.82s from last recoil frame → total ~0.96s. Acceptable but slightly slower. Better: detect rising edge of recoil: if recoil>0 && !memory.wasRecoil → memory.lastFireTick = tick; memory.wasRecoil = true/false. That's elegant and robust. But if recoil field semantics differ (e.g., 0 always), fallback to memory on our fire command. Let's combine: on fire command, set lastFireTick; on recoil rising edge, also set lastFireTick (authoritative). Good.

Bullet count also could confirm: bullets with owner==self.id — snapshot might show our bullet. Could check new bullet appears with owner self.id and set lastFireTick. Optional; skip.

Also avoid firing when out of bullets? no ammo limit.

`say`: The response's "赛后发言" is text; the controller may also emit say. Let's include tiny logic: on kill count increase, say "收一个" (or "漂亮"), limited to once every few seconds. Keep under 24 chars. Actually the AGENTS says "每次最多 24 字" and "赢得漂亮就夸自己一手". Let's implement: if kills increased, say "一发入魂" (4 chars); else if tick < 60 and first frame, say "开局稳住" maybe. Keep minimal. Let's just do kill-based taunts with a small rotating list, and gate on memory.lastSayTick and 24-char limit. Careful: say field on self is current speech; setting say every frame might spam. Only set when event.

Note: `say` in return is optional; if omitted, no speech. Good.

Now the "战术笔记" (notes.md) — full text private memo. Should contain actionable design notes: parameters, priorities, known unknowns, what to check next round. Since first round, write notes about the plan and open questions.

"复盘与思考" should say: this version changes what (from nothing) and why, and how to validate next match. No measured results yet — don't fabricate. Mention one decisive thing: e.g., 把「活到缩圈结束」放在击杀之上, 因为首名按存活/击杀/血量排序且圈外每帧扣血; 战报里查 开火数/命中数、圈外掉血、存活名次. Should be concise but substantive.

Let me now write the code in full.

```javascript
function think(state, memory) {
  const dt = state.dt || 1/60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize;
  const cols = arena.cols, rows = arena.rows;
  const grid = arena.grid;
  const T = arena.tiles || {empty:0,steel:1,brick:2,mud:3,boost:4};
  const mx = s.x, my = s.y;
  const PI = Math.PI, TAU = 2*PI;

  // ---- helpers ----
  const clamp = (v,a,b) => v<a?a:(v>b?b:v);
  const wrap = a => { while(a>PI) a-=TAU; while(a<-PI) a+=TAU; return a; };
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
  const tileAt = (x,y) => {
    if (x<0||y<0||x>=arena.width||y>=arena.height) return T.steel;
    const c = (x/ts)|0, r = (y/ts)|0;
    return grid[r][c];
  };
  const blocks = t => t===T.steel || t===T.brick;

  // ray march, returns first blocking hit
  function cast(x0,y0,x1,y1,step) {
    step = step||5;
    const dx=x1-x0, dy=y1-y0, len=Math.hypot(dx,dy);
    if (len<1e-6) return {clear:true, len:0};
    const ux=dx/len, uy=dy/len;
    let px=x0, py=y0;
    for (let d=step; d<=len; d+=step) {
      px = x0+ux*d; py = y0+uy*d;
      const t = tileAt(px,py);
      if (blocks(t)) return {clear:false, len:d, x:px, y:py, tile:t,
                            col:(px/ts)|0, row:(py/ts)|0, fromX:x0+ux*(d-step), fromY:y0+uy*(d-step), ux, uy};
    }
    return {clear:true, len:len};
  }
```
Careful when px<0 → col negative; tileAt returns steel early, fine.

```
  // ---- init / rules version ----
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -999;
    memory.lastSayTick = -999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.pref = {x:0,y:0};
    memory.mapIndex = state.scenario ? state.scenario.mapIndex : -1;
    // rebuild derived constants & wall index
    const cd = rules.cooldown;
    const bs = rules.bulletSpeed;
    memory.der = {
      cd: cd,
      range: bs * (C.bulletLifeSec || 5),
      leadStep: 1/bs,
      turnPerFrame: (C.chassisTurnRate||3.8)*dt,
      turretPerFrame: (C.turretTurnRate||6.5)*dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 6,
      mudScale: (T.mudSpeedScale!==undefined? T.mudSpeedScale : 0.55),
      boostScale: (T.boostSpeedScale!==undefined? T.boostSpeedScale : 1.45)
    };
    memory.steelCells = [];
    for (let r=0;r<rows;r++) for(let c=0;c<cols;c++)
      if (grid[r][c]===T.steel) memory.steelCells.push([c,r]);
    memory.clearPath = true;
  }
```
Note `arena.tiles` includes mudSpeedScale etc. Also constants might include mudSpeedScale default 0.55. Fine.

Also note `rules.bulletSpeed` maybe not in state.rules (rules has maxHp,tankSpeed,bulletSpeed,cooldown,damage,bounces,shrinking,vision,autoPickups,friendlyFire,timeout) — yes bulletSpeed present.

Actually `state.rules` from the brief: "rules 有 maxHp,tankSpeed,bulletSpeed,cooldown,damage,bounces,shrinking,vision(0全图),autoPickups,friendlyFire(同模型友伤),timeout(单帧毫秒)" — yes.

Now enemy list / allies:
```
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {active:false,x:560,y:360,radius:665.7};
  const hill = state.hill;
```
Note zone.active might be false during first frames? shrinking true from frame 1. If zone.active false, use center & initial radius for safety anyway (harmless). Let's compute `zr = zone.active ? zone.radius : (665.7 - (zoneRate*tick*dt))`. Actually if active false but shrinking true, still compute. Let's just use `zone.radius` if >0 else fallback.

Threat bullets:
```
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx=b.vx, vy=b.vy;
    const v2 = vx*vx+vy*vy;
    if (v2 < 1) continue;
    const rx = b.x-mx, ry = b.y-my;
    const tc = -(rx*vx+ry*vy)/v2;
    const life = b.life || 5;
    if (tc < 0 || tc > Math.min(life, 1.1)) continue;
    const cx = rx+vx*tc, cy = ry+vy*tc;
    const miss = Math.hypot(cx,cy);
    if (miss > (C.tankRadius||18)+(C.bulletRadius||3)+22) continue;
    // dodge direction: perpendicular to bullet velocity, choose side away from closest approach
    const nv = Math.sqrt(v2);
    let dx = -vy/nv, dy = vx/nv;
    // side selection: if our offset from bullet line has positive dot with d, flip
    if (rx*dx + ry*dy < 0) { dx=-dx; dy=-dy; }
    threats.push({b, tc, miss, dx, dy, ux:vx/nv, uy:vy/nv});
  }
```
Hmm: `rx*dx+ry*dy` is our signed distance from bullet's line along d; choosing d in the same direction as our current offset means moving further away — good.

Also need to consider bullets that will bounce off steel — ignoring that is fine for v1.

Target selection and aim:
```
  const bs = rules.bulletSpeed;
  const cd = memory.der.cd;
  const rapidOn = (s.rapid||0) > 0;   // if rapid is seconds remaining
  const cdEff = cd * (rapidOn ? (C.rapidCooldownScale||0.5) : 1);
  const readyFire = (tick - memory.lastFireTick)*dt >= cdEff - 0.03;
```
If `s.rapid` is boolean true, `(s.rapid||0)>0` → true works (true>0 is true). If it's seconds, fine.

Lead:
```
  function lead(e) {
    const vx = clamp(e.vx||0, -rules.tankSpeed, rules.tankSpeed);
    const vy = clamp(e.vy||0, -rules.tankSpeed, rules.tankSpeed);
    let px=e.x, py=e.y;
    for (let k=0;k<3;k++) {
      const t = dist(mx,my,px,py)/bs;
      px = e.x + vx*t; py = e.y + vy*t;
    }
    return {x:px,y:py,t:dist(mx,my,px,py)/bs};
  }
```
Careful: if e.vx,vy are actually px per frame rather than px/s... probably px/s (standard). We'll note as unknown to check.

Direct shot evaluation:
```
  let best = null;
  const muzzle = (C.tankRadius||18) + (C.muzzleInset||1);
  for (const e of enemies) {
    if (e.hp<=0) continue;
    const L = lead(e);
    const d = dist(mx,my,L.x,L.y);
    if (d > memory.der.range*0.85) continue; // too far
    const ang = Math.atan2(L.y-my, L.x-mx);
    const castRes = cast(mx+Math.cos(ang)*muzzle, my+Math.sin(ang)*muzzle, L.x, L.y, 5);
    const blocked = !castRes.clear;
    // enemy aiming at me?
    ...
    let sc = 100 - d*0.12 + (100-e.hp)*0.35;
    if (blocked) sc -= 1000;
    ...
  }
```
Compute threat bonus: if |wrap(e.turretAngle - angle from e to me)| < 0.25 → +40 (they're aiming at me). Also if e is very low hp → finish bonus.

Pick best by sc; only consider blocked ones for ricochet.

Ricochet:
```
  function ricochet(e) {
    if ((rules.bounces||0) < 1) return null;
    const L = lead(e);
    const cells = memory.steelCells;
    // candidates sorted by distance from shooter+midpoint, cap
    const cands = [];
    const midX=(mx+L.x)/2, midY=(my+L.y)/2;
    for (const [c,r] of cells) {
      const cx=(c+0.5)*ts, cy=(r+0.5)*ts;
      const dc = Math.hypot(cx-midX, cy-midY);
      if (dc > 420) continue;
      cands.push([dc,c,r]);
    }
    cands.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cands.length, 24);
    for (let i=0;i<lim;i++) {
      const [,c,r] = cands[i];
      const faces = [[c*ts, r*ts, (c+1)*ts, r*ts, 'h'], ...] // messy
    }
  }
```
Let me define faces as line + normal:
- top face: y=r*ts, x∈[c*ts,(c+1)*ts], normal (0,-1)
- bottom: y=(r+1)*ts, normal (0,1)
- left: x=c*ts, y∈[r*ts,(r+1)*ts], normal (-1,0)
- right: x=(c+1)*ts, normal (1,0)

Mirror target across face:
- horizontal (y=yf): my' = 2*yf - L.y, mx' = L.x.
- vertical (x=xf): mx' = 2*xf - L.x, my' = L.y.

Aim from shooter to mirror point. Ray cast from muzzle; find first blocking hit; require it's the candidate steel cell and the hit lies near that face (within 6px) and within face extents. Then compute bounce point (x,y) = first hit (snap to face coordinate). Outgoing direction = reflect incoming direction across normal: for horizontal face, vy flips; vertical face, vx flips. Then cast from bounce point + normal*2 toward L (target predicted), require clear. Also incidence check: |dot(incident dir, normal)| > 0.2 (not too grazing).

Return {aimX: mx', aimY: my', ang, distToMirror}.

Let's implement:
```
  function ricochetAim(e) {
    if ((rules.bounces||0) < 1) return null;
    const L = lead(e);
    const cand = [];
    for (let i=0;i<memory.steelCells.length;i++) {
      const c=memory.steelCells[i][0], r=memory.steelCells[i][1];
      const cx=(c+0.5)*ts, cy=(r+0.5)*ts;
      const dc = Math.hypot(cx-(mx+L.x)/2, cy-(my+L.y)/2);
      if (dc<430) cand.push([dc,c,r]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cand.length, 20);
    for (let i=0;i<lim;i++) {
      const c=cand[i][1], r=cand[i][2];
      const faces = [
        {hor:true, v:r*ts, a:c*ts, b:(c+1)*ts, nx:0, ny:-1},
        {hor:true, v:(r+1)*ts, a:c*ts, b:(c+1)*ts, nx:0, ny:1},
        {hor:false,v:c*ts, a:r*ts, b:(r+1)*ts, nx:-1, ny:0},
        {hor:false,v:(c+1)*ts,a:r*ts,b:(r+1)*ts,nx:1,ny:0}
      ];
      for (const f of faces) {
        const aimX = f.hor ? L.x : 2*f.v - L.x;
        const aimY = f.hor ? 2*f.v - L.y : L.y;
        const ang = Math.atan2(aimY-my, aimX-mx);
        const ux=Math.cos(ang), uy=Math.sin(ang);
        const incid = Math.abs(ux*f.nx + uy*f.ny);
        if (incid < 0.25) continue;
        const hit = cast(mx+ux*muzzle, my+uy*muzzle, aimX, aimY, 5);
        if (hit.clear) continue;
        if (hit.tile !== T.steel) continue;
        if (hit.col !== c || hit.row !== r) continue;
        // hit must be near the chosen face
        const along = f.hor ? hit.x : hit.y;
        const fv = f.hor ? hit.y : hit.x;
        if (Math.abs(fv - f.v) > 8 || along < f.a+2 || along > f.b-2) continue;
        // bounce point snapped to face
        const bx = f.hor ? hit.x : f.v;
        const by = f.hor ? f.v : hit.y;
        // reflected direction
        const ou = f.hor ? ux : -ux;
        const ov = f.hor ? -uy : uy;
        // verify outgoing ray reaches target area
        const outLen = dist(bx,by,L.x,L.y);
        const out = cast(bx+f.nx*2, by+f.ny*2, bx+ou*outLen, by+ov*outLen, 6);
        // note: reflected ray should go to L; using (bx+ou*outLen) equals L if geometry sound
        if (!out.clear) continue;
        // also avoid hitting ourselves? not applicable
        return {ang, aimX, aimY, score: 60 - hit.len*0.05};
      }
    }
    return null;
  }
```
Check: reflected direction to L: for horizontal face mirror across y, incoming direction (ux,uy) toward mirror point; after reflecting across horizontal plane, vy flips → (ux,-uy). Starting at bounce point, does (ux,-uy) point toward L? Mirror geometry: mirror point = (L.x, 2*yf - L.y). Direction from shooter to mirror point is (ux,uy). Reflection of that direction across horizontal plane is (ux,-uy), and from bounce point this heads to L (since mirror construction). Yes. For vertical face, mirror across x: (-ux, uy). Correct.

But our `out` cast goes toward `bx+ou*outLen` where outLen = dist to L; if geometry consistent that's ≈ L. Good. Starting 2px outside the wall along normal — but f.nx points outward from steel cell (top face normal (0,-1) outward = up). Good. However `cast` starting point might still be in steel if face at boundary and normal outward is another steel cell — then immediately blocked, so no ricochet. Fine.

Note: bullet bounces=1 means maxBounces 1; our bullet has bounces=0 initially so one bounce allowed. Good.

One issue: `cast` from muzzle to mirror point might first hit a different steel/brick before our candidate cell → then `hit.col !== c` → skip. Good.

Also must ensure the shot isn't going to hit an ally (friendlyFire). Let's add check: if rules.friendlyFire and any ally along ray within ~25px → skip. Actually friendlyFire false in given rules; skip entirely.

Now choose final aim:
```
  let aim = null;
  let bestEnemy=null, bestScore=-Infinity;
  for (const e of enemies) { ... compute score ... }
  if (bestEnemy && bestScore > -500) {
     aim = {ang: bestAng, ...};
  }
  if (!aim && bestEnemy) { const rc = ricochetAim(bestEnemy); if (rc) aim = rc; }
  // if no enemies visible, aim toward center or last known
  if (!aim) aimAngle = wrap(self.turretAngle) ... // keep turret pointing at center? 
```
Actually return aimAngle always; if no target, point turret toward zone center or toward most likely enemy direction. Let's set default aimAngle = angle toward zone center (or toward nearest enemy if any). Simpler: if no aim, aimAngle = Math.atan2(zone.y-my, zone.x-mx).

Fire decision:
```
  const tol = Math.max(0.045, memory.der.turretPerFrame*0.7);
  const aligned = Math.abs(wrap(s.turretAngle - aim.ang)) <= tol;
  let fire = false;
  if (aim && readyFire && aligned) {
    // final LOS sanity: cast along actual turret angle
    const fa = s.turretAngle;
    const hit = cast(mx+Math.cos(fa)*muzzle, my+Math.sin(fa)*muzzle,
                     mx+Math.cos(fa)*Math.min(memory.der.range,700), my+Math.sin(fa)*Math.min(memory.der.range,700), 6);
    if (aim.ric) fire = true;  // ricochet verified
    else if (hit.clear || hit.len >= aim.targetDist - 25) fire = true;
  }
```
Hmm for direct shots, we verified cast from muzzle to predicted target was clear at aim time; the turret is aligned so essentially same direction. Simpler: fire = aligned && readyFire && aim != null. But if aim was ricochet and turret alignment fine, fire. Let's keep a sanity cast along turret angle to avoid firing into a wall due to turret lag: if first block distance is less than distance to target minus ~30, don't fire (unless ricochet). Good.

On fire: memory.lastFireTick = tick; memory.lastDir? no. Also set recoil edge detection.

Recoil edge:
```
  const recoilNow = (s.recoil||0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
```
Careful: this runs even if we didn't fire (e.g., someone else's shot? recoil is own field). Fine.

Movement scoring (as described). Let me write it concretely.

```
  const Zn = zone.active ? zone : {x:560,y:360,radius:665.7 - memory.der.zoneRate*tick*dt};
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const outNow = dZone > zr - 18;
```
Zone penalty weight higher when out.

Candidate dirs: 24 evenly spaced + maybe 8 more around pref. Let's use 24.

```
  const probe = 60;
  let bestH = 0, bestScore = -Infinity;
  const H = 24;
  for (let k=0;k<H;k++) {
    const h = -PI + k*TAU/H;
    const ux=Math.cos(h), uy=Math.sin(h);
    const px=mx+ux*probe, py=my+uy*probe;
    let sc = 0;
    // zone
    const dz = dist(px,py,Zn.x,Zn.y);
    if (dz > safeR) sc -= (dz-safeR) * (outNow?2.2:1.1);
    if (dZone > zr) sc -= (dZone-zr)*2.0*Math.max(0, -dotToCenter); // hmm
    // simpler: bonus toward center when outside
    if (dZone > zr - 40) {
      const toC = Math.atan2(Zn.y-my, Zn.x-mx);
      sc += 90*Math.cos(wrap(h-toC));
    }
```
That's fine — a gradient toward center.

Wall/path:
```
    let wallPen = 0;
    for (let j=1;j<=4;j++) {
      const d = j*15;
      const t = tileAt(mx+ux*d, my+uy*d);
      if (blocks(t)) { wallPen += (j<=2? 700 : 260); break; }
    }
    // side clearance at 30px
    const sx=-uy, sy=ux;
    for (const sg of [-1,1]) {
      const t = tileAt(mx+ux*30+sx*sg*20, my+uy*30+sy*sg*20);
      if (blocks(t)) wallPen += 90;
    }
    sc -= wallPen;
```
Also boundary: tileAt returns steel for out-of-bounds → handled.

Terrain:
```
    const tp = tileAt(px,py);
    if (tp===T.mud) sc -= 35;
    else if (tp===T.boost) sc += 25;
```
Bullets:
```
    for (const th of threats) {
      sc += 130*(ux*th.dx + uy*th.dy)/Math.max(1,threats.length*0.6);  // hmm normalize
      const bx = th.b.x + th.b.vx*0.35, by = th.b.y + th.b.vy*0.35;
      if (dist(px,py,bx,by) < 55) sc -= 90;
    }
```
Let's do `sc += 150*(ux*th.dx+uy*th.dy)` without dividing (threats usually 0-2). Fine.

Enemies:
```
    for (const e of enemies) {
      const de = dist(px,py,e.x,e.y);
      if (de < 140) sc -= (140-de)*0.7;
      else if (de > 480) sc -= (de-480)*0.06;
    }
```
Also avoid driving straight at an enemy whose turret points at us:
```
      const aimToMe = Math.atan2(my-e.y, mx-e.x);
      if (e.turretAngle!==undefined && Math.abs(wrap(e.turretAngle-aimToMe))<0.3 && dist(mx,my,e.x,e.y)<450) {
        // prefer perpendicular movement
        sc += 40*Math.abs(ux*Math.cos(aimToMe+PI/2)+uy*Math.sin(aimToMe+PI/2));
      }
```
Optional; adds complexity. Let's include mild.

Pickups:
```
    for (const p of pickups) {
      const dp = dist(mx,my,p.x,p.y);
      let val = 0;
      if (p.type==='heal') val = s.hp < s.maxHp*0.8 ? 55 + (s.maxHp-s.hp)*0.6 : 8;
      else if (p.type==='shield') val = (s.shield||0) < 1 ? 70 : 12;
      else if (p.type==='rapid') val = rapidOn ? 12 : 60;
      if (val<=0 || dp>620) continue;
      const a = Math.atan2(p.y-my, p.x-mx);
      const align = Math.cos(wrap(h-a));
      sc += val*align*(1 - dp/700);
      // discourage pickups outside zone
      if (dist(p.x,p.y,Zn.x,Zn.y) > zr - 20) sc -= 40*align;
    }
```
Hill:
```
    if (hill && hill.active) {
      const dh = dist(px,py,hill.x,hill.y);
      const a = Math.atan2(hill.y-my, hill.x-mx);
      sc += 45*Math.cos(wrap(h-a));
      if (dh < hill.radius*0.8) sc += 20;
    }
```
Persistence:
```
    sc += 18*(ux*memory.pref.x + uy*memory.pref.y);
```
Stuck override:
```
  if (tick < memory.stuckUntil) { bestH = wrap(s.angle + PI); ... }
```
And set memory.pref = {x:cos(bestH), y:sin(bestH)}.

Stuck detection:
```
  memory.hist.push([tick,mx,my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length>20) {
    const o = memory.hist[0];
    if (tick-o[0]>=35 && dist(mx,my,o[1],o[2]) < 18 && tick > memory.stuckUntil) {
      memory.stuckUntil = tick + 24;
    }
  }
```
Careful: if we're intentionally stationary (camping), this triggers reversal — small risk. But camping in shrinking zone + FFA isn't great anyway. Acceptable.

Movement output:
```
  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1; turn = clamp(wrap(bestH - PI - s.angle)/(memory.der.turnPerFrame), -1, 1)*0.3; // reverse away
  } else {
    const diff = wrap(bestH - s.angle);
    const ad = Math.abs(diff);
    turn = clamp(diff/memory.der.turnPerFrame, -1, 1);
    if (ad < 0.5) move = 1;
    else if (ad > PI-0.5) { move = -1; turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame,-1,1); }
    else move = ad < 1.5 ? 0.45*(1-ad/2) : 0;
  }
```
When ad>PI-0.5, reverse: moving backward along s.angle+π, and we should turn chassis so s.angle+π aligns with bestH → turn toward bestH-π. Good.

Let's also cap move by terrain? engine applies terrain scale. Fine.

Say:
```
  let say;
  if ((s.kills||0) > (memory.kills||0) && tick - memory.lastSayTick > 120) {
    say = "一发入魂，收一个";  // 8 chars
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills||0;
```
24-char limit: fine. Let's use shorter: "收一个，稳住" . Eh. Use "一发入魂" (4). Add variety maybe not needed.

Return:
```
  return {move, turn, aimAngle: aim ? aim.ang : defaultAngle, fire, ...(say?{say}:{})};
```
Careful: aimAngle should be world angle; engine expects radians. Good.

One more consideration: `aimAngle` if omitted uses turretTurn; we always provide.

Also note: if turret slews at 6.5 rad/s and we change aim every frame as targets move, it can lag. Our alignment gate handles that.

Potential issue: `cast` uses step from d=step; starting point is muzzle (19px out). If our tank is adjacent to a wall, first sample at 5px could be inside steel → correct (blocked). Fine.

Another: `tileAt` returns `grid[r][c]` which might be undefined if r/c out of range due to x>=arena.width handling earlier; we check bounds first. Good. But when px<0, `(x/ts)|0` could be negative — we already returned steel. Good.

Let me double check `grid` indexing and `durability`: not needed.

Let's also consider autoPickups true → pickups auto-collected when within radius+12; our attraction handles it.

Also `state.hill` might be undefined for ffa — guard with `hill && hill.active`.

Also `modeConfig` zoneShrinkRate 6 — but zone.radius comes from state each frame, best. Use state's radius primarily.

Now, what about `enemies[]` being "视野内存活敌人" (living enemies within vision) — vision 0 = full map, so all living enemies. Good.

What about `self.shield` — "shield 抵挡一发且不叠加" — shield charges (0/1). Use `(s.shield||0)<1`.

Let me also add: avoid firing if a wall is very close in front (we handle with cast). Also avoid firing when there's an ally in line if rules.friendlyFire is true. Let's add:
```
  if (rules.friendlyFire) {
    for (const a of allies) {
      const da = dist(mx,my,a.x,a.y);
      const aa = Math.atan2(a.y-my,a.x-mx);
      if (da < 500 && Math.abs(wrap(aa - (aim?aim.ang:0))) < Math.atan2((C.tankRadius||18)+ (C.bulletRadius||3), da)+0.05) { fire=false; }
    }
  }
```
Fine, low cost.

Now let me write the 复盘与思考 text:

Since Round 0, no battle data. Must "写清准备怎么打、打完看什么". Pick one decisive thing: 缩圈从开局就 6px/s、圈外每帧 8/s 且无视护盾 → 存活排序优先，所以这版把「留在圈内 + 躲弹」放在击杀之前，火控只在有干净射线且有提前量时开火，不赌穿砖墙/钢墙。验证：下轮拿战报里的开火数与命中数（打了几发才命中）、圈外掉血、最终名次与击杀数对照；若命中率不低但名次靠后，说明走位/避险不够；若圈外掉血高，说明缩圈压力权重太低；反弹一发都没打出来就先别加反弹。

Mention plan details: 24-direction potential field, lead prediction, bullet perpendicular dodge, ricochet fallback (verify with mirror geometry), stuck reverse.

"上回猜错就认，没把握的留作猜想" — no prior guesses; note unknowns as 猜想: enemy vx/vy 是否 px/s、rapid 字段是剩余秒数还是布尔、aimAngle 是否被炮塔转速限制 — these are 猜想, will verify next round. Good, that's honest.

"战绩只报实测结果，省掉介绍助手身份的开场白" → don't say "我是 HY4...". Fine.

战术笔记 full text: private notes.md — write practical notes with parameters and todo list. Notes should be for myself next round. Include:
- 规则要点 (values)
- 这版控制器结构
- 参数权重
- 待验证猜想
- 下轮要查的战报数字
- 已知弱点

赛后发言: one or two sentences, can be empty. Since no match yet, maybe "首轮先稳圈，别急着换血。" That's 11 chars (but 赛后发言 is text, not limited? The say in controller limited 24 chars; the 赛后发言 section is radio text presumably also ≤24 chars per AGENTS: "车载无线电 say 会飘在炮塔上，每次最多 24 字"). Keep ≤24 chars: "首轮先稳圈，不急换血。" (11 chars). Good.

Now let's write the final answer. Must be complete controller in ```javascript block, no patch, no external deps, no tools.

Let me carefully review code once more for syntax/logic errors.

Full code assembly:

```javascript
function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize;
  const grid = arena.grid;
  const T = arena.tiles || {empty:0, steel:1, brick:2, mud:3, boost:4};
  const mx = s.x, my = s.y;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
  const tileAt = (x,y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y/ts)|0][(x/ts)|0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  function cast(x0,y0,x1,y1,step) {
    step = step || 5;
    const dx = x1-x0, dy = y1-y0, len = Math.hypot(dx,dy);
    if (len < 1e-6) return {clear:true, len:0};
    const ux = dx/len, uy = dy/len;
    for (let d = step; d <= len; d += step) {
      const px = x0+ux*d, py = y0+uy*d;
      const t = tileAt(px,py);
      if (blocks(t)) return {clear:false, len:d, x:px, y:py, tile:t,
        col:(px/ts)|0, row:(py/ts)|0};
    }
    return {clear:true, len:len};
  }

  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.pref = {x:0,y:0};
    memory.der = {
      cd: rules.cooldown,
      range: rules.bulletSpeed * (C.bulletLifeSec || 5),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 6,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1)
    };
    memory.steelCells = [];
    for (let r=0; r<arena.rows; r++) for (let c=0; c<arena.cols; c++)
      if (grid[r][c] === T.steel) memory.steelCells.push([c,r]);
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {active:false};
  const hill = state.hill;
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - memory.der.zoneRate*tick*dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const bs = rules.bulletSpeed;
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = memory.der.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);

  // recoil rising edge = authoritative shot timestamp
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.04;

  function lead(e) {
    const vx = clamp(e.vx || 0, -rules.tankSpeed, rules.tankSpeed);
    const vy = clamp(e.vy || 0, -rules.tankSpeed, rules.tankSpeed);
    let px = e.x, py = e.y;
    for (let k=0;k<3;k++) {
      const t = dist(mx,my,px,py) / bs;
      px = e.x + vx*t; py = e.y + vy*t;
    }
    return {x:px, y:py, t:dist(mx,my,px,py)/bs};
  }

  const muzzle = memory.der.muzzle;
  let bestEnemy = null, bestScore = -Infinity, bestAng = 0, bestDist = 0;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const L = lead(e);
    const d = dist(mx,my,L.x,L.y);
    if (d > memory.der.range * 0.8) continue;
    const ang = Math.atan2(L.y-my, L.x-mx);
    const hit = cast(mx+Math.cos(ang)*muzzle, my+Math.sin(ang)*muzzle, L.x, L.y, 5);
    const clear = hit.clear || hit.len >= d - 30;
    let sc = 100 - d*0.12 + (100 - e.hp)*0.35;
    if (!clear) sc -= 1000;
    const aimToMe = Math.atan2(my-e.y, mx-e.x);
    if (Math.abs(wrap((e.turretAngle||0) - aimToMe)) < 0.3 && dist(mx,my,e.x,e.y) < 480) sc += 45;
    if (e.hp <= rules.damage*2) sc += 40;
    if (sc > bestScore) { bestScore = sc; bestEnemy = e; bestAng = ang; bestDist = d; }
  }

  function ricochetAim(e) {
    if ((rules.bounces || 0) < 1) return null;
    const L = lead(e);
    const cand = [];
    const midX = (mx+L.x)/2, midY = (my+L.y)/2;
    for (let i=0;i<memory.steelCells.length;i++) {
      const c = memory.steelCells[i][0], r = memory.steelCells[i][1];
      const dc = Math.hypot((c+0.5)*ts-midX, (r+0.5)*ts-midY);
      if (dc < 430) cand.push([dc,c,r]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cand.length, 20);
    for (let i=0;i<lim;i++) {
      const c = cand[i][1], r = cand[i][2];
      const faces = [
        {hor:true,  v:r*ts,     a:c*ts, b:(c+1)*ts, nx:0,  ny:-1},
        {hor:true,  v:(r+1)*ts, a:c*ts, b:(c+1)*ts, nx:0,  ny:1},
        {hor:false, v:c*ts,     a:r*ts, b:(r+1)*ts, nx:-1, ny:0},
        {hor:false, v:(c+1)*ts, a:r*ts, b:(r+1)*ts, nx:1,  ny:0}
      ];
      for (const f of faces) {
        const aimX = f.hor ? L.x : 2*f.v - L.x;
        const aimY = f.hor ? 2*f.v - L.y : L.y;
        const ang = Math.atan2(aimY-my, aimX-mx);
        const ux = Math.cos(ang), uy = Math.sin(ang);
        if (Math.abs(ux*f.nx + uy*f.ny) < 0.25) continue;
        const hit = cast(mx+ux*muzzle, my+uy*muzzle, aimX, aimY, 5);
        if (hit.clear || hit.tile !== T.steel) continue;
        if (hit.col !== c || hit.row !== r) continue;
        const along = f.hor ? hit.x : hit.y;
        const fv = f.hor ? hit.y : hit.x;
        if (Math.abs(fv - f.v) > 9 || along < f.a+2 || along > f.b-2) continue;
        const bx = f.hor ? hit.x : f.v;
        const by = f.hor ? f.v : hit.y;
        const ou = f.hor ? ux : -ux;
        const ov = f.hor ? -uy : uy;
        const outLen = dist(bx,by,L.x,L.y);
        const out = cast(bx+f.nx*2, by+f.ny*2, bx+ou*outLen, by+ov*outLen, 6);
        if (!out.clear) continue;
        return {ang:ang, ric:true};
      }
    }
    return null;
  }

  let aim = null;
  if (bestEnemy && bestScore > -500) aim = {ang:bestAng, ric:false};
  else if (bestEnemy) aim = ricochetAim(bestEnemy);
  const aimAngle = aim ? aim.ang : Math.atan2(Zn.y-my, Zn.x-mx);

  let fire = false;
  const tol = Math.max(0.045, memory.der.turretPerFrame * 0.7);
  if (aim && readyFire && Math.abs(wrap((s.turretAngle||0) - aim.ang)) <= tol) {
    const fa = s.turretAngle || 0;
    const fx = Math.cos(fa), fy = Math.sin(fa);
    const far = Math.min(memory.der.range, 750);
    const hit = cast(mx+fx*muzzle, my+fy*muzzle, mx+fx*far, my+fy*far, 6);
    if (aim.ric || hit.clear || (!aim.ric && hit.len >= bestDist - 35)) fire = true;
    if (fire && rules.friendlyFire) {
      for (const a of allies) {
        const da = dist(mx,my,a.x,a.y);
        const aa = Math.atan2(a.y-my, a.x-mx);
        if (da < 500 && Math.abs(wrap(aa-fa)) < Math.atan2((C.tankRadius||18)+(C.bulletRadius||3), da)+0.06) { fire=false; break; }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // ---- threats ----
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx*vx+vy*vy;
    if (v2 < 1) continue;
    const rx = b.x-mx, ry = b.y-my;
    const tc = -(rx*vx+ry*vy)/v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 1.1)) continue;
    const cx = rx+vx*tc, cy = ry+vy*tc;
    if (Math.hypot(cx,cy) > (C.tankRadius||18)+(C.bulletRadius||3)+22) continue;
    const nv = Math.sqrt(v2);
    let dx = -vy/nv, dy = vx/nv;
    if (rx*dx + ry*dy < 0) { dx = -dx; dy = -dy; }
    threats.push({b:b, dx:dx, dy:dy});
  }

  // ---- stuck detection ----
  memory.hist.push([tick,mx,my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick-o[0] >= 35 && dist(mx,my,o[1],o[2]) < 18) memory.stuckUntil = tick + 24;
  }

  // ---- steering: 24-direction potential field ----
  const probe = 60, H = 24;
  let bestH = 0, bsScore = -Infinity;
  for (let k=0;k<H;k++) {
    const h = -PI + k*TAU/H;
    const ux = Math.cos(h), uy = Math.sin(h);
    const px = mx+ux*probe, py = my+uy*probe;
    let sc = 0;
    const dz = dist(px,py,Zn.x,Zn.y);
    if (dz > safeR) sc -= (dz-safeR)*(dZone > zr ? 2.2 : 1.1);
    if (dZone > zr-40) sc += 90*Math.cos(wrap(h - Math.atan2(Zn.y-my,Zn.x-mx)));
    let wall = 0;
    for (let j=1;j<=4;j++) {
      if (blocks(tileAt(mx+ux*j*15, my+uy*j*15))) { wall += (j<=2 ? 700 : 260); break; }
    }
    const sx = -uy, sy = ux;
    for (const sg of [-1,1])
      if (blocks(tileAt(mx+ux*30+sx*sg*20, my+uy*30+sy*sg*20))) wall += 90;
    sc -= wall;
    const tp = tileAt(px,py);
    if (tp === T.mud) sc -= 35;
    else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 150*(ux*th.dx + uy*th.dy);
      if (dist(px,py,th.b.x+th.b.vx*0.35, th.b.y+th.b.vy*0.35) < 55) sc -= 90;
    }
    for (const e of enemies) {
      const de = dist(px,py,e.x,e.y);
      if (de < 140) sc -= (140-de)*0.7;
      else if (de > 480) sc -= (de-480)*0.06;
      const am = Math.atan2(my-e.y, mx-e.x);
      if (Math.abs(wrap((e.turretAngle||0)-am)) < 0.3 && dist(mx,my,e.x,e.y) < 450)
        sc += 40*Math.abs(ux*Math.cos(am+PI/2)+uy*Math.sin(am+PI/2));
    }
    for (const p of pickups) {
      const dp = dist(mx,my,p.x,p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp*0.8 ? 55+(s.maxHp-s.hp)*0.6 : 8;
      else if (p.type === 'shield') val = (s.shield||0) < 1 ? 70 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 12 : 60;
      if (val <= 0 || dp > 620) continue;
      const al = Math.cos(wrap(h - Math.atan2(p.y-my,p.x-mx)));
      sc += val*al*(1-dp/700);
      if (dist(p.x,p.y,Zn.x,Zn.y) > zr-20) sc -= 40*al;
    }
    if (hill && hill.active) {
      sc += 45*Math.cos(wrap(h - Math.atan2(hill.y-my,hill.x-mx)));
      if (dist(px,py,hill.x,hill.y) < hill.radius*0.8) sc += 20;
    }
    sc += 18*(ux*memory.pref.x + uy*memory.pref.y);
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.pref = {x:Math.cos(bestH), y:Math.sin(bestH)};

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1)*0.3;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > PI-0.5) {
      move = -1;
      turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff/memory.der.turnPerFrame, -1, 1);
      move = ad < 0.5 ? 1 : (ad < 1.5 ? 0.45*(1-ad/2) : 0);
    }
  }

  let say;
  if ((s.kills||0) > (memory.kills||0) && tick - memory.lastSayTick > 120) {
    say = '一发入魂，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return {move:clamp(move,-1,1), turn:clamp(turn,-1,1), aimAngle:aimAngle, fire:fire, ...(say ? {say:say} : {})};
}
```

Wait — `wrap` with `a %= TAU` then adjust: if a = 3π → 3π % 2π = π → fine (π leads to -π... actually π > PI? π equals PI, not >, so stays π; wrap(-π) stays -π since a< -PI false for equal). Fine.

Potential issue in `cast` for ricochet: `hit.col` computed as `(px/ts)|0` where px might be slightly outside due to boundary; but tileAt returned steel for out-of-bounds with tile T.steel, and col could be negative → won't match c. Fine.

Another issue: `bestDist` is distance to predicted target for the best (possibly blocked) enemy; in fire sanity check for direct shots we use `hit.len >= bestDist - 35`. If aim is direct (bestScore > -500 means clear), fine. If aim is ricochet, we skip that check. But `aim.ric` check is first in OR; then `hit.clear` might be true for ricochet aim if the ray to mirror point isn't blocked (shouldn't happen since ricochetAim verified first hit). Actually for ricochet aim, cast from muzzle along turret angle to 750px will hit the steel wall at some distance → hit.clear false, hit.len maybe < bestDist-35, but `aim.ric` true → fire. Good. However we fire along current turret angle `fa`, which is aligned with `aim.ang` within tol (0.045-0.076 rad). At 300px that's up to 23px deviation — could miss the intended face or hit a different one. Acceptable risk.

`tol = max(0.045, turretPerFrame*0.7) = max(0.045, 6.5/60*0.7=0.0758) = 0.0758`. At 400px → 30px error. Hmm, that's larger than target radius 18+3=21. Risky. But lead prediction also has error. Let's tighten to `max(0.035, turretPerFrame*0.45)` = max(0.035, 0.0488) = 0.0488 → at 400px ~19.5px, within hit radius 21. Good. But if turret slews 0.108 rad/frame, can we ever get within 0.0488? Rotating toward target, step 0.108: starting error e.g. 0.2 → 0.092 → 0.016 → within. Yes, might take 2 frames. Fine. Let's use 0.05.

Actually if the engine snaps turret instantly to aimAngle, no issue at all.

One more: `readyFire` uses cdEff - 0.04; with cd=0.82, frames = (0.78)/(1/60) ≈ 47 frames. Fine.

Also note `s.cooldown` might be remaining; we ignore it. If engine ignores fire when cooldown not ready, our memory.lastFireTick still updates on fire=true → we'd wait 0.82s from that attempt; could cause one wasted cycle but not catastrophic. Recoil edge detection fixes the authoritative timing.

Now about `say`: `memory.lastSayTick > 120` frames (2s) fine.

Edge case: `s.turretAngle` could be undefined → `|| 0`. Fine.

Also `state.rulesVersion` might be undefined on first frame; memory.rulesVersion set to undefined; next frame same → no re-init. Fine.

Performance: cast loops up to 750/6 = 125 steps; enemies up to 12 → 12*80 steps ≈ 1000 tile lookups for target eval; ricochet up to 20 cells ×4 faces ×2 casts × ~100 steps = 16000 lookups worst case; steering 24 dirs × ~10 lookups + threats/enemies/pickups loops = small. Total well under 16ms.

Actually one concern: ricochetAim is called only when bestScore <= -500 (all enemies blocked). On a wall-heavy map like 十字要塞 that might be every frame → 16000 tile lookups/frame, fine in JS (~0.5ms).

Let me also double check `cast` returns `clear:true` when the target lies beyond a wall but we stop at `len` (distance to target) — yes loop `d <= len`. Good. For direct shot evaluation, if first blocking hit is at len >= d-30 (i.e., wall essentially at target), we treat as clear — that means shooting at an enemy hugging a wall; bullet might hit wall instead of enemy, minor waste. Fine.

Now about `durability` — brick with durability 3 absorbs 3 shots. Our `cast` treats brick as blocking always. Fine for v1; note in 战术笔记 as future idea (打砖墙开路).

Let me finalize the prose sections.

复盘与思考:
- 一件影响输赢的事: 缩圈从第 1 帧开始、6 px/s 连续缩到 215.7，圈外每帧 8/s 且无视护盾；胜负先比存活、再比击杀、再比血量。所以第一轮不赌换血。
- 这版做什么: 独立控制器从零写：每帧重算（只在首帧/规则版本变化时重建钢墙索引与派生常量），24 向势场走位（圈内优先、避墙/泥地、垂直子弹线躲弹、道具与据点吸引、卡住倒车脱困），火控用三步迭代提前量 + 网格射线判净空，只在炮塔对齐且冷却好时开火；全被墙挡住时用镜像法试一发钢墙反弹（bounces=1）。
- 为什么: 100 血 / 14 伤 / 0.82s 冷却 → 打死一辆要 8 发命中，乱开枪只会暴露；14 辆车混战，活到缩圈结束比早换血划算。
- 下场怎么验证: 战报里查 开火数 vs 命中数（打几发才命中）、圈外扣血合计、最终名次/击杀/剩余血量。命中率低 → 提前量或炮塔对齐有问题；圈外掉血高 → 缩圈权重加；反弹命中 0 → 先别加码反弹；名次高但击杀 0 → 可以把交战距离从 260–420 往前压。
- 没把握的留作猜想: 敌人 vx/vy 是否为 px/s、rapid 是剩余秒数还是布尔、aimAngle 是否受炮塔转速限制、self.recoil 是否真能标志开火——都是猜的，下轮用战报对齐。

战术笔记: full notes.md text with structure. Keep reasonably concise but useful.

赛后发言: "首轮先稳圈，不急换血。" Let's keep 12 chars.

Need to ensure no tool calls. Also no mention of assistant identity.

Let me write it out. I'll keep prose tight since CLI output, but the user explicitly wants these sections with substance. I'll be moderately detailed but not bloated.

One thing: AGENTS says "复盘挑一件真影响输赢的事" - pick ONE thing that really affects win/lose. So focus on the zone/survival ordering point. I'll lead with that and keep other parts as plan/validation. Good.

Let me produce final answer.

## 完整回复

## 复盘与思考

**一件真影响输赢的事**：缩圈从第 1 帧就以 6 px/s 连续收缩到 215.7，圈外每帧 8 点/秒且无视护盾；名次判定是「存活优先 → 击杀 → 剩余血量」。100 血、单发 14、冷却 0.82s，打死一辆要 8 发命中。所以第一轮不赌贴脸换血，把「留在圈内 + 别吃弹」放在开火之上。

**这版从零写什么**：首帧/规则版本变化时重建钢墙索引与派生常量（冷却、射程、转向速率、缩圈率）；走位用 24 向势场——圈内梯度、路径避墙、泥地惩罚/加速带奖励、垂直于来袭弹道的躲弹向量、道具与据点吸引、方向惯性、卡住判定后倒车脱困；火控三步迭代提前量，网格射线判净空，只在炮塔对齐且冷却就绪时开火；全被墙挡住时用镜像法试一发钢墙反弹（bounces=1），验证入射面与出射射线后才允许开火。

**下场看什么（拿战报的数说话）**：开火数对命中数（打了几发才命中）、圈外扣血合计、最终名次/击杀/剩余血量。命中率低查提前量与对齐阈值；圈外掉血高就加缩圈权重；反弹一发没中就先别加码反弹；名次高但零击杀再把理想交战距离从 260–420 往前压。

**没把握的，留作猜想**：敌人 `vx/vy` 是否为 px/s、`rapid` 是剩余秒数还是布尔、`aimAngle` 是否受炮塔转速限制、`self.recoil` 能否当开火时间戳——都是猜的，下轮用战报对齐再改。

## 战术笔记

```
# notes.md · HY 4 · 第 0 轮

## 规则要点
- ffa，4 局，4500 帧/局。地图序：#0 十字要塞 / #1 砖墙迷宫 / #2 空旷狙击场 / #3 四象限据点。
- 1120x720，格 40，28x18。steel=1 反弹、brick=2 中弹减 1（3 次消失）、mud=3 ×0.55、boost=4 ×1.45。
- 车 105 px/s，弹 360 px/s，冷却 0.82s，伤 14，反弹 1 次，炮塔 6.5 rad/s，底盘 3.8 rad/s，车半径 18，弹半径 3，弹寿命 5s。
- 圈心 (560,360)，初始 665.7，开局即 6 px/s 缩，最小 55，打满 215.7；出圈 8 hp/s，无视护盾。
- 开局道具：heal(560,360)、shield(220,360)、rapid(900,360)；之后每 7s 随机 1 个。heal +40% 最大血，shield 挡一发不叠加，rapid 冷却 ×0.5 持续 8s。
- 拾取距离 = 车半径 + 12。单帧 16ms。

## 本版结构
- 势场 24 向，probe 60px：圈 (safeR=r-55)、避墙 (15px×4 采样 + 侧向 ±20)、地形、子弹垂直躲、敌距 140/480、道具估值、hill、惯性 18。
- 卡住：45 帧历史位移 <18px → 倒车 24 帧。
- 火控：3 次迭代 lead；cast 步长 5；净空才打分；否则镜像法反弹（最多 20 个近钢墙格 ×4 面）。
- 冷却靠 memory.lastFireTick，并用 recoil 上升沿作权威校正。
- 对齐阈值 0.05 rad；开火前再沿炮塔实际角 cast 一次兜底。

## 待验证
1. 敌人 vx/vy 单位。若非 px/s，lead 会系统性偏。
2. rapid / cooldown / recoil 字段语义。
3. aimAngle 是瞬移还是按 6.5 rad/s 转。
4. 反弹几何：镜像面、出射射线、1 次反弹上限是否如预期。
5. 砖墙耐久是否值得主动拆（3 发开路），本版一律当障碍。

## 下轮动作
先看战报四个数：开火/命中比、圈外扣血、名次、击杀。再决定加反弹、压交战距离还是改缩圈权重。
```

## 赛后发言

首轮先稳圈，不急换血。

```javascript
function think(state, memory) {
  const PI = Math.PI, TAU = 2 * PI;
  const dt = state.dt || 1 / 60;
  const tick = state.tick;
  const s = state.self;
  const rules = state.rules;
  const C = state.constants || {};
  const arena = state.arena;
  const ts = arena.tileSize;
  const grid = arena.grid;
  const T = arena.tiles || {empty:0, steel:1, brick:2, mud:3, boost:4};
  const mx = s.x, my = s.y;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const wrap = a => { a %= TAU; if (a > PI) a -= TAU; if (a < -PI) a += TAU; return a; };
  const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
  const tileAt = (x,y) => {
    if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return T.steel;
    return grid[(y/ts)|0][(x/ts)|0];
  };
  const blocks = t => t === T.steel || t === T.brick;

  function cast(x0,y0,x1,y1,step) {
    step = step || 5;
    const dx = x1-x0, dy = y1-y0, len = Math.hypot(dx,dy);
    if (len < 1e-6) return {clear:true, len:0};
    const ux = dx/len, uy = dy/len;
    for (let d = step; d <= len; d += step) {
      const px = x0+ux*d, py = y0+uy*d;
      const t = tileAt(px,py);
      if (blocks(t)) return {clear:false, len:d, x:px, y:py, tile:t,
        col:(px/ts)|0, row:(py/ts)|0};
    }
    return {clear:true, len:len};
  }

  // 首帧与规则版本变化：重算派生量与地形索引，清掉过期路径
  if (!memory.init || memory.rulesVersion !== state.rulesVersion) {
    memory.init = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastFireTick = -9999;
    memory.lastSayTick = -9999;
    memory.kills = s.kills || 0;
    memory.wasRecoil = false;
    memory.hist = [];
    memory.stuckUntil = -1;
    memory.pref = {x:0, y:0};
    memory.der = {
      cd: rules.cooldown,
      range: rules.bulletSpeed * (C.bulletLifeSec || 5),
      turnPerFrame: (C.chassisTurnRate || 3.8) * dt,
      turretPerFrame: (C.turretTurnRate || 6.5) * dt,
      zoneRate: (state.modeConfig && state.modeConfig.zoneShrinkRate) || 6,
      muzzle: (C.tankRadius || 18) + (C.muzzleInset || 1)
    };
    memory.steelCells = [];
    for (let r=0; r<arena.rows; r++) for (let c=0; c<arena.cols; c++)
      if (grid[r][c] === T.steel) memory.steelCells.push([c,r]);
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const zone = state.zone || {active:false};
  const hill = state.hill;
  const Zn = {
    x: zone.x !== undefined ? zone.x : 560,
    y: zone.y !== undefined ? zone.y : 360,
    radius: zone.radius > 0 ? zone.radius : 665.7 - memory.der.zoneRate*tick*dt
  };
  const zr = Zn.radius;
  const safeR = Math.max(40, zr - 55);
  const dZone = dist(mx,my,Zn.x,Zn.y);
  const bs = rules.bulletSpeed;
  const rapidOn = (s.rapid || 0) > 0;
  const cdEff = memory.der.cd * (rapidOn ? (C.rapidCooldownScale || 0.5) : 1);
  const muzzle = memory.der.muzzle;

  // 后坐力上升沿作为真实开火时刻
  const recoilNow = (s.recoil || 0) > 0;
  if (recoilNow && !memory.wasRecoil) memory.lastFireTick = tick;
  memory.wasRecoil = recoilNow;
  const readyFire = (tick - memory.lastFireTick) * dt >= cdEff - 0.04;

  function lead(e) {
    const vx = clamp(e.vx || 0, -rules.tankSpeed, rules.tankSpeed);
    const vy = clamp(e.vy || 0, -rules.tankSpeed, rules.tankSpeed);
    let px = e.x, py = e.y;
    for (let k=0;k<3;k++) {
      const t = dist(mx,my,px,py) / bs;
      px = e.x + vx*t; py = e.y + vy*t;
    }
    return {x:px, y:py, t:dist(mx,my,px,py)/bs};
  }

  // 目标打分：净空优先，残血与瞄准我的敌人加权
  let bestEnemy = null, bestScore = -Infinity, bestAng = 0, bestDist = 0;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const L = lead(e);
    const d = dist(mx,my,L.x,L.y);
    if (d > memory.der.range * 0.8) continue;
    const ang = Math.atan2(L.y-my, L.x-mx);
    const hit = cast(mx+Math.cos(ang)*muzzle, my+Math.sin(ang)*muzzle, L.x, L.y, 5);
    const clear = hit.clear || hit.len >= d - 30;
    let sc = 100 - d*0.12 + (100 - e.hp)*0.35;
    if (!clear) sc -= 1000;
    const aimToMe = Math.atan2(my-e.y, mx-e.x);
    if (Math.abs(wrap((e.turretAngle||0) - aimToMe)) < 0.3 && dist(mx,my,e.x,e.y) < 480) sc += 45;
    if (e.hp <= rules.damage*2) sc += 40;
    if (sc > bestScore) { bestScore = sc; bestEnemy = e; bestAng = ang; bestDist = d; }
  }

  // 镜像法一发反弹：入射面 + 出射射线都要验过
  function ricochetAim(e) {
    if ((rules.bounces || 0) < 1) return null;
    const L = lead(e);
    const cand = [];
    const midX = (mx+L.x)/2, midY = (my+L.y)/2;
    for (let i=0;i<memory.steelCells.length;i++) {
      const c = memory.steelCells[i][0], r = memory.steelCells[i][1];
      const dc = Math.hypot((c+0.5)*ts-midX, (r+0.5)*ts-midY);
      if (dc < 430) cand.push([dc,c,r]);
    }
    cand.sort((a,b)=>a[0]-b[0]);
    const lim = Math.min(cand.length, 20);
    for (let i=0;i<lim;i++) {
      const c = cand[i][1], r = cand[i][2];
      const faces = [
        {hor:true,  v:r*ts,     a:c*ts, b:(c+1)*ts, nx:0,  ny:-1},
        {hor:true,  v:(r+1)*ts, a:c*ts, b:(c+1)*ts, nx:0,  ny:1},
        {hor:false, v:c*ts,     a:r*ts, b:(r+1)*ts, nx:-1, ny:0},
        {hor:false, v:(c+1)*ts, a:r*ts, b:(r+1)*ts, nx:1,  ny:0}
      ];
      for (const f of faces) {
        const aimX = f.hor ? L.x : 2*f.v - L.x;
        const aimY = f.hor ? 2*f.v - L.y : L.y;
        const ang = Math.atan2(aimY-my, aimX-mx);
        const ux = Math.cos(ang), uy = Math.sin(ang);
        if (Math.abs(ux*f.nx + uy*f.ny) < 0.25) continue;
        const hit = cast(mx+ux*muzzle, my+uy*muzzle, aimX, aimY, 5);
        if (hit.clear || hit.tile !== T.steel) continue;
        if (hit.col !== c || hit.row !== r) continue;
        const along = f.hor ? hit.x : hit.y;
        const fv = f.hor ? hit.y : hit.x;
        if (Math.abs(fv - f.v) > 9 || along < f.a+2 || along > f.b-2) continue;
        const bx = f.hor ? hit.x : f.v;
        const by = f.hor ? f.v : hit.y;
        const ou = f.hor ? ux : -ux;
        const ov = f.hor ? -uy : uy;
        const outLen = dist(bx,by,L.x,L.y);
        const out = cast(bx+f.nx*2, by+f.ny*2, bx+ou*outLen, by+ov*outLen, 6);
        if (!out.clear) continue;
        return {ang:ang, ric:true};
      }
    }
    return null;
  }

  let aim = null;
  if (bestEnemy && bestScore > -500) aim = {ang:bestAng, ric:false};
  else if (bestEnemy) aim = ricochetAim(bestEnemy);
  const aimAngle = aim ? aim.ang : Math.atan2(Zn.y-my, Zn.x-mx);

  let fire = false;
  const tol = Math.max(0.035, memory.der.turretPerFrame * 0.45);
  if (aim && readyFire && Math.abs(wrap((s.turretAngle||0) - aim.ang)) <= tol) {
    const fa = s.turretAngle || 0;
    const fx = Math.cos(fa), fy = Math.sin(fa);
    const far = Math.min(memory.der.range, 750);
    const hit = cast(mx+fx*muzzle, my+fy*muzzle, mx+fx*far, my+fy*far, 6);
    if (aim.ric || hit.clear || hit.len >= bestDist - 35) fire = true;
    if (fire && rules.friendlyFire) {
      for (const a of allies) {
        const da = dist(mx,my,a.x,a.y);
        const aa = Math.atan2(a.y-my, a.x-mx);
        if (da < 500 && Math.abs(wrap(aa-fa)) < Math.atan2((C.tankRadius||18)+(C.bulletRadius||3), da)+0.06) {
          fire = false; break;
        }
      }
    }
  }
  if (fire) memory.lastFireTick = tick;

  // 来袭弹：最近接近时间 + 垂直躲避方向
  const threats = [];
  for (const b of bullets) {
    if (b.owner === s.id) continue;
    const vx = b.vx, vy = b.vy, v2 = vx*vx+vy*vy;
    if (v2 < 1) continue;
    const rx = b.x-mx, ry = b.y-my;
    const tc = -(rx*vx+ry*vy)/v2;
    if (tc < 0 || tc > Math.min(b.life || 5, 1.1)) continue;
    const cx = rx+vx*tc, cy = ry+vy*tc;
    if (Math.hypot(cx,cy) > (C.tankRadius||18)+(C.bulletRadius||3)+22) continue;
    const nv = Math.sqrt(v2);
    let dx = -vy/nv, dy = vx/nv;
    if (rx*dx + ry*dy < 0) { dx = -dx; dy = -dy; }
    threats.push({b:b, dx:dx, dy:dy});
  }

  // 卡住检测
  memory.hist.push([tick,mx,my]);
  while (memory.hist.length && tick - memory.hist[0][0] > 45) memory.hist.shift();
  if (memory.hist.length > 20 && tick > memory.stuckUntil) {
    const o = memory.hist[0];
    if (tick-o[0] >= 35 && dist(mx,my,o[1],o[2]) < 18) memory.stuckUntil = tick + 24;
  }

  // 24 向势场走位
  const probe = 60, H = 24;
  let bestH = 0, bsScore = -Infinity;
  for (let k=0;k<H;k++) {
    const h = -PI + k*TAU/H;
    const ux = Math.cos(h), uy = Math.sin(h);
    const px = mx+ux*probe, py = my+uy*probe;
    let sc = 0;
    const dz = dist(px,py,Zn.x,Zn.y);
    if (dz > safeR) sc -= (dz-safeR)*(dZone > zr ? 2.2 : 1.1);
    if (dZone > zr-40) sc += 90*Math.cos(wrap(h - Math.atan2(Zn.y-my,Zn.x-mx)));
    let wall = 0;
    for (let j=1;j<=4;j++) {
      if (blocks(tileAt(mx+ux*j*15, my+uy*j*15))) { wall += (j<=2 ? 700 : 260); break; }
    }
    const sx = -uy, sy = ux;
    for (const sg of [-1,1])
      if (blocks(tileAt(mx+ux*30+sx*sg*20, my+uy*30+sy*sg*20))) wall += 90;
    sc -= wall;
    const tp = tileAt(px,py);
    if (tp === T.mud) sc -= 35;
    else if (tp === T.boost) sc += 25;
    for (const th of threats) {
      sc += 150*(ux*th.dx + uy*th.dy);
      if (dist(px,py,th.b.x+th.b.vx*0.35, th.b.y+th.b.vy*0.35) < 55) sc -= 90;
    }
    for (const e of enemies) {
      const de = dist(px,py,e.x,e.y);
      if (de < 140) sc -= (140-de)*0.7;
      else if (de > 480) sc -= (de-480)*0.06;
      const am = Math.atan2(my-e.y, mx-e.x);
      if (Math.abs(wrap((e.turretAngle||0)-am)) < 0.3 && dist(mx,my,e.x,e.y) < 450)
        sc += 40*Math.abs(ux*Math.cos(am+PI/2)+uy*Math.sin(am+PI/2));
    }
    for (const p of pickups) {
      const dp = dist(mx,my,p.x,p.y);
      let val = 0;
      if (p.type === 'heal') val = s.hp < s.maxHp*0.8 ? 55+(s.maxHp-s.hp)*0.6 : 8;
      else if (p.type === 'shield') val = (s.shield||0) < 1 ? 70 : 12;
      else if (p.type === 'rapid') val = rapidOn ? 12 : 60;
      if (val <= 0 || dp > 620) continue;
      const al = Math.cos(wrap(h - Math.atan2(p.y-my,p.x-mx)));
      sc += val*al*(1-dp/700);
      if (dist(p.x,p.y,Zn.x,Zn.y) > zr-20) sc -= 40*al;
    }
    if (hill && hill.active) {
      sc += 45*Math.cos(wrap(h - Math.atan2(hill.y-my,hill.x-mx)));
      if (dist(px,py,hill.x,hill.y) < hill.radius*0.8) sc += 20;
    }
    sc += 18*(ux*memory.pref.x + uy*memory.pref.y);
    if (sc > bsScore) { bsScore = sc; bestH = h; }
  }
  memory.pref = {x:Math.cos(bestH), y:Math.sin(bestH)};

  let move, turn;
  if (tick < memory.stuckUntil) {
    move = -1;
    turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1)*0.3;
  } else {
    const diff = wrap(bestH - s.angle), ad = Math.abs(diff);
    if (ad > PI-0.5) {
      move = -1;
      turn = clamp(wrap(bestH-PI-s.angle)/memory.der.turnPerFrame, -1, 1);
    } else {
      turn = clamp(diff/memory.der.turnPerFrame, -1, 1);
      move = ad < 0.5 ? 1 : (ad < 1.5 ? 0.45*(1-ad/2) : 0);
    }
  }

  let say;
  if ((s.kills||0) > (memory.kills||0) && tick - memory.lastSayTick > 120) {
    say = '一发入魂，收一个';
    memory.lastSayTick = tick;
  }
  memory.kills = s.kills || 0;

  return {move:clamp(move,-1,1), turn:clamp(turn,-1,1), aimAngle:aimAngle, fire:fire, ...(say ? {say:say} : {})};
}
```