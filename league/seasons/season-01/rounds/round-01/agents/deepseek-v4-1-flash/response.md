## RAW COT 原始思考链

We need answer in Chinese, format required: "## 复盘与思考", optional "## 战术笔记", "## 赛后发言", then complete javascript controller code block. No tools. Need deeply analyze the prior performance and code, produce improved controller. We need be concise but thorough enough. The instructions say driver notes are private; post-race speech via radio max 24 chars, can leave blank. Need avoid empty? We can include witty short line.

We need actually improve bot. Let's understand game and prior failure.

Stats: rank 9, 7.7 points, 2 kills, 4 deaths, avg survival 8.97 sec! This is extremely low. In 4 matches: 649 ticks (~10.8s), 849 (~14.15s), 253 (~4.2s), 403 (~6.7s). Killed mostly by campers. Damage taken 400 vs dealt 170. Hit rate 28.9%. Death snapshots show bot moving backward with move=-1 for long periods, aim not firing, incoming bullets ignored. On match 3, at tick 105, speed 0, move 0, getting hit by multiple bullets. It seems movement logic spends a lot of time reversing/retreating, not dodging, and aiming at enemies with no line-of-sight? Let's inspect death snapshots:

Match 1 tick 510-649: move=-1 constantly, speed 57.75 then 105, going backwards from 765,252 toward 616,177 (upper-left), while hp drops from 72 to 0 over 139 ticks (~2.3 s). It gets hit by bullets from multiple enemies. Incoming bullets listed, but command always fire=false, aimAngle varying toward... nearest minimax-m4 distance 158 angle -1.74 (up), but aimAngle -1.65 (up) maybe direct? Yet fire false often because not ready or not aligned? It takes bullet after bullet. It is retreating generically.

Match 2 tick 705-849: hp 16 to 0, move 1 at speed 105, then reversal, near wall at death. Several bounces bullets from hy-4-flash and gemini-helium hounding it. Never fires. Stuck? At tick 849 nearWall true, speed 152.25 (boost? maybe hit boost), move=-1. Death by gemini-helium. Died at 849. Again no firing, no dodge.

Match 3 tick 105-253: hp 58→0 in 148 ticks. move 0 at tick105 turning -1; then mostly move=1, speed 105, moving up-left from (834,599) to (685,481). Enemy gemini-helium at 142 px; never fires. It looks like a path-following bot moving to zone/goal, while ignoring incoming fire except crude dodge. Match 4 tick 255-403: move=1 for many frames, nearWall true while pushing into wall for 90 ticks from y168→245. Never fires until tick390 fire true (last shot maybe hit?); dies 13 ticks later. At tick 330 turn=1, move=.42; stuck near wall? It moves along. No dodge. It's being shot by many and only fires once at the end.

Core problems:
1. Survival 8.97s: It plays passively, never returns fire/doesn't prioritize threats, and movement isn't evasive enough. In free-for-all, standing/retreating without shooting makes it a free kill. Need aggressive close-range brawling and constant fire while dodging.
2. Aiming/fire seems overly strict/unavailable: requires `ready` (cooldown <=.03), isAligned within tol, and direct line clear. It often fires false in snapshots because turretAngle lag? We need note command has aimAngle but engine turret rotates at 6.5 rad/s; fire only if aligned. The bot sets aim only at one target. In 45 shots / 4 matches = 11 shots per match, 5-11 sec each. Cooldown 0.82s so max ~7-13 shots/match if alive. 45 shots total over 4 matches = 11.25/match, actually near max possible for survival 9 sec (10.9 sec = ~13 shots). So it does fire about as often as possible alive. Hit rate 28.9% decent. Main issue dead too fast.
3. It moves backwards for long periods due to `revMode`: whenever desired heading is >1.9 rad and reverse heading diff <0.55, it reverses, often retreating. Reverse speed is 105? speed shows 57.75 during move -0.55? Wait in snapshot move=-1 but speed 57.75 possibly mud. Reversing is slow and doesn't help aim; it leads to head-on bullets and predictable linear retreat. Also path replanning every 8 frames with A* expensive (avgMs 0.83, max 9.7ms, under 16ms okay but close). Yet `dodge` only checks bullets approaching within 30px in 0.55s and scans only straight forward/back along heading, and overrides movement/turn to 0 causing bot to slide sideways unpredictably or not dodge. Also only checks current bullet velocities, no bounce prediction. Many death bullets are bounces (one or zero). Actually many bounces in snapshots after wall reflect; no bounce handling for danger/dodge.
4. Zone: no zone damage taken, so zone routing fine. First 10s zone still large (safeR near 650→? initial radius 665.7, shrinks 10 px/s; after 10s radius 565.7; safe radius in code safeR = zr - min(58,zr*.45)=507.7). So staying near center good. But in 4-14s death, enemies spawn around? Initial spawns unknown. Staying in center gets surrounded by 12 opponents, hence 4 deaths at 4-14 sec. The first match died at 10.8s; second 14.1s; third 4.2s; fourth 6.7s. Heavy crossfire in center. Yet passive "rat" play without shooting fails. Need active combat.

What could actually improve? Need design strong controller. We have complete visibility (vision 0 = full map). 13 tanks in FFA. Need be sole survivor. Escape early crossfire while racking kills, collecting pickups, and winning late game. But given 13 bots and bouncy bullets, survival is key. Kills add points, but placing high matters. For winning, need survive and kill.

Let's think game mechanics in detail:
- Tank radius 18. Bullet radius 3. Speed 360 px/s. Tank speed 105. Firing cooldown 0.82s. 14 damage per hit. 100 hp, plus shields. Heal pack 40% max hp = 40. Bullets bounce max 1; steel walls and arena boundary bounce, brick walls absorb and lose 1 durability (3 hp), mud slows speed to .55, boost speeds 1.45.
- Zone center (560,360), initial radius 665.7, shrinks 10 px/s from frame 1 to 55 at ~61.1s. Damage 14/s outside. 90s max.
- Auto pickups? "autoPickups": true likely pickup radius automatic? Actually you must drive over? The field description says when tank center distance to pickup <= radius+12, picked up. autoPickups might mean spawn? Whatever.

We need output a complete bot.js. We can rewrite substantially rather than patch old. Need incorporate:
- Better evasion against bullets, including bounces: bullets can bounce once off steel/boundary. Incoming bullet tracking already gives bullets and their current vel with bounces count. We can predict linear path with wall bounce maybe reflect once. Dodge in 2D, not just forward/back. Since movement is car-like: `move` ±1 or proportional, `turn` ∈ [-1,1] rotates chassis 3.8 rad/s. To dodge sideways, need turn then move. We can pick an escape point/direction and steer toward it, rather than only forward/back. At high bullet speed 360 vs tank 105, moving sideways only helps if bullet not aimed; at close range, need perpendicular velocity >? If bullet is aimed at current position, moving perpendicular 18+3 px over bullet flight time 0.1s only ~10px at 100px distance; need start dodging when bullet fired, at 200px distance 0.55s gives 58px. So detecting bullet at range and turning perpendicular early is critical. The old dodge only when TCA within 0.55s and closest approach <30, and only checks forward/back; also overrides turn=0, which means dodge direction is along current heading, often straight backward/forward—bad! It never turns to dodge. We can compute a desired evade direction (e.g., perpendicular to bullet velocity, away from projected impact) and steer toward it, while continuing to navigate. Or simpler: compute candidate directions around circle (e.g., 12 headings) and choose direction that minimizes threat over 0.6s, then steer/move toward it. We can blend with zone/path.

- Aim and fire faster: While moving/dodging, turret independently aims at best target. Keep continuous fire at any valid target, including bank shots. Need not stop to shoot. Old code moves and aims independently, good, but target choice overly defensive. It didn't fire while `directOk` false if bank not found. In open sniper map no walls, direct should work. Yet it didn't fire in snapshots because it was not within alignment? Let's inspect match 3: tick 105 enemy glm distance 142 at angle -0.29, aimAngle -0.40; fire false. Maybe cooldown >0.03? It had fired at tick? qwen etc. Could be cooldown. Snapshot only command, not cooldown. It likely fires every 0.82s. Hit rate 40% in sniper map. Still no kills due to low damage total 28 in match 3 over 4 sec. Dead 4.2s. So survival is primary.

- Pathfinding: old A* every 8 frames (7.5 times/s) over 18x28 grid; avg 0.83 ms, max 9.7. Fine, but full A* may be heavy. Could do local steering instead of grid A* to simplify, but obstacles need navigation. Use grid-based A* or flow field. Since we want robust indoor and maze, retain A* but optimize with cached path. Every 8 frames acceptable. Must ensure no timeouts (max 9.67 < 16). We can improve planning and movement.

- The map names: cross fortress (#0), brick maze (#1), open sniper field (#2), four quadrant stronghold (#3). Need handle walls, mud. We don't know maps layouts, but grid given. Our bot can adapt.

- 13 tanks, FFA. Early spawn likely around arena positions. In match 1 died at 10.8s, match 4 6.7s, match 3 4.2s. The bot gets focused at spawn because it sits center or moves predictably. Maybe spawn around perimeter? Initial pickups: heal (560,360) center, shield (220,360) left middle, boost (900,360) right middle. Old code prioritized pickups only if within value; likely rushes center heal? It picks heal value ~40 at full? At full hp, missing 0 so value 0. So probably goes for shield/boost; but path to shield/boost at (220,360)/(900,360), near center horizontally. It might run into fray. Average speed 81.78. A lot of times reversing or stuck.

Let's inspect match 4 snapshot tick 255: x=860,y=168 nearWall, moving down along wall? It was at x860, y168 and y increases to 250 with speed 105, nearWall, aimAngle changes 1.44→2.43 rad (down-left) while target glm angle 1.13 (down-right from bot? angle from bot to glm is 1.13 i.e. down-right), wait aim should point toward target; nearest glm distance 83 angle 1.13; aimAngle 1.44→2.49 diverges, meaning it might be aiming at other enemy or not aligned. It doesn't fire. It moves down while hugging wall at x860. Possibly path following. At tick 390 fires, only one shot before death. It was tunnel-vision retreating.

So new strategy: Be aggressive. At all times when cooldown ready and a target is reachable (direct or bank or brick), fire. Prefer close, low-hp enemies. Move to maintain good firing position / avoid shots. Stay in zone. Prioritize pickups when useful. Avoid center pile-up? Hmm.

We should design robust controller within 16ms. Need return move, turn, aimAngle, fire. Let's plan architecture:

1. Parse state, constants, rules, terrain, blocked (steel and bricks with durability >0). Compute grid cell terrain costs. Detect rulesVersion changes and invalidate caches.
2. Danger/evasion:
   - For each enemy bullet (owner != me, team? FFA friendlyFire false so ignore all owner's own; each bot separate team), predict trajectory over next ~0.8s including one bounce off steel/boundary (optional). Determine closest approach to me and time. Also danger map for path planning.
   - Threat scoring: if projected closest approach < 30px and time < 0.7s -> emergency evasive steering. Choose desired movement direction from 12 or 16 headings that maximizes clearance from bullet paths and stays in zone and unblocked. Full 360 steering with car turn rate: we can compute desired heading; steer with turn=clamp(angDiff*3.5) and move = 1 when |angDiff| < 1.2 else 0 (or use reverse if target behind). Since we need immediate dodge when bullets come, car may not turn fast enough; 3.8 rad/s = 180° in 0.83s, so if target 180° behind, reverse is faster. But for perpendicular dodge, 90° turn takes 0.41s, while bullet travel time from 150px = 0.42s, marginally possible. Better to preemptively keep moving and not sit still; steer to a "safe" direction early for bullets even at 1.0s TTC. Old code only 0.55s. Use 0.9s horizon, threat threshold 30-40px, and choose dodge direction. However continuous dodge could disrupt navigation badly. Separate into alert levels: danger if predicted hit within 0.65s and miss distance <24 (or 0.35s <30). Choose evasive move.
   - Actually bullets can be dodged more reliably by moving perpendicular to bullet velocity at the last moment or preemptively? Bullet aimed via lead; if we move unpredictably, they miss. Since aim turret computes lead from current velocity; if we change velocity direction after they fire, their lead is off. Old bot reverses unpredictably when threatened. Keeping motion non-linear helps. We can include lateral bias/varying dodge.
   - For each threat, compute perpendicular avoidance vector: from bullet's predicted position at TCA to me; but if TCA small, choose perpendicular to bullet velocity in direction away from bullet's line (or away from projected point). We can sample candidate headings (16 directions) and simulate me moving at speed 105 (or with mud factor) for 0.7s in straight line; for each bullet, compute minimum distance between moving me and bullet trajectory; penalize distance < 30. Choose heading with max min clearance and good zone. This handles all threats. Then steer toward chosen heading, overriding path if improvement significant.
   - Also dodge enemy tanks? Collision separation. Need avoid colliding (separation 0.56 maybe soft). Not critical.
   - Threat from multiple bullets: sample 16 headings; for each, calculate min clearance over bullets and ensure not blocked. Score = minClearance weighted + zone; choose. If current movement direction is already safe, keep it. If no safe heading, pick max clearance. Use when any bullet predicted close < 26 within 0.75s. Note bullet bounce: need predict actual path including reflection. We can write function to advance bullet with bounce at grid tiles. Steel walls and boundary reflect; brick absorbs. Simpler: step bullet in 4px increments, bounce once if bounces < maxBounces (default 1) when next point blocked by steel/boundary. However we have grid and could reflect. For dodging, approximate: without bounce, many death bullets came with bounces=1 already; those bullets currently flying straight post-bounce, old code treats current vx,vy linear—fine. Bullets with bounces=0 may bounce soon; we can simulate with wall reflection using grid. Let's implement fast approximate ray cast for bullet trajectory: step 0.04s increments along velocity; on hitting blocked cell, if steel (t=1) or border, reflect and increment bounce if allowed; if brick, stop (absorbed). Then check distance to future me positions. Do for each bullet up to 0.8s. This allows warning for bank shots too. Number bullets maybe dozens, 16 headings x bullets x 20 steps = fine (< few ms).
   - Also danger map for A*: project bullets straight (and one bounce?) mark cells, lower weight for avoidance.

3. Movement / navigation:
   - Goals: survival first? For FFA winning, need kills and safe positioning. Pickups valuable. The old bot went for tactical position via scanning ring. We can improve.
   - Need avoid early crossfire. Position target: Prefer mid-ring (safe radius*0.65-0.85) with cover (near walls/bricks? Steel walls give cover except bounce; brick can be shot through after 3 hits). In open sniper map cover none, so keep moving erratically and outrange? Actually bullet speed > tank, no range limit, so open map is pure aim/trade. Use distance moderate, strafe.
   - Since full vision, we can know all enemies. Choose tactical position away from nearest enemies, preferably within zone, with line-of-sight to an isolated enemy for kills. The old tacticalScore rewards LOS which may draw fire from many; better to limit exposure. In FFA, being near multiple enemies is fatal. We want isolate 1v1s: prefer positions where closest enemy is moderately far (>220) and avoid clusters. Also want pickups and health.
   - In first seconds, enemies spawn scattered; pickups at left/right center. If we rush center heal while full, no value. Shield and rapid are at (220,360)/(900,360). Old bot probably picks rapid/shield if close. Which side is better? Spawn position may be near one side. Need adapt: choose nearest high-value pickup if reachable safely and not contested. With 13 tanks, center items are contested heavily; maybe avoid first pickups unless close and safe, focus on not being surrounded, set up in zone.
   - Zone shrinking: always stay within safeR = zr - margin; in early game safe large, so not big constraint. We can stay around inner ring (zr*0.55) to have room. By 61s safe radius 55, extreme close-quarters. Need survive until then. We should not go to center early if enemies cluster there. Choose positions based on enemies.
   - Path planning every 8 frames as before, maybe goal changes often. Better: plan path to tactical goal/pickup every 10 frames; but if goal close/stuck replan. Implement Dijkstra/A* over walkable cells with costs: terrain cost, hazard from bullets, proximity to enemies, zone penalty. Use 8-neighbor? 4-neighbor enough; but smoother path with line-of-sight simplifies. Since tank radius 18 < tile 40, can pass through cells center; line-of-sight smoothing with `segClear` radius 16. Avoid corners. A* with 4 neighbors yields Manhattan path, smoothPath shortcuts. Fine.
   - Reversing: old revMode when target behind. Reversing causes slow retreat and can get stuck. Better to turn around while continuing to move? But turning in place with move=0 at speed 0 is dangerous. We can use reverse only briefly for unstick or tight corners; otherwise rotate and move forward to dodge. For dodging, we can choose heading among 16 including reverse? Car can move backward at full speed too, so if the best evasive direction is behind, reverse with turn to align rear. That gives immediate escape. That's fine. We need decouple "desired velocity direction" and drive control: if angle diff |d| <= π/2+? drive forward; if target behind, reverse (rear heading = angle+π). For general path following, driving forward is preferred for aiming? Aim independent. Reverse speed same 105? It seems snapshots show reverse speed 57.75 in mud etc, normal 105? tankSpeed 105 regardless direction likely, mud slows both. In match 1 reverse at hp72 speed 57.75 with move=-1—probably mud. Then speed 105 later. So reverse not slower. Then reverse is fine for dodge and travel. However reversing into a wall is issue. `revMode` currently checks 30px behind clear but only at 180° align; okay. Could keep reverse when behind and clear 50px. But the death snapshots show long retreats; retreat isn't inherently wrong if movement is heading somewhere. The issue is target path. Maybe keep reverse only for short/evasion; normal path uses forward turning.
   - Actually when going backward and turning, the car rotates while moving in reverse; it's like a rear-drive car. Still can navigate. But facing direction determines turret baseline? Turret independent. No issue. I think allowing reverse for large angle diff improves escape response. But avoid oscillating. Use hysteresis: if |diff| >2.2 and rear clear and |revDiff|<0.7, reverse. In old code it kicks in at diff>1.9 even when not on path? It makes bot back away from goals, causing campy retreat. Could be okay if goals sensible, but I'd use forward turns for navigation and reserve reverse for emergency dodge/unstick only. Turn in place can be 0.8s 180°, exposing; but while moving forward on curved path that's typical. For dodging, reverse is key if bullet comes from front. We can implement drive-to-heading with forward by default, reverse when |diff|>2.1 and rear is clear and we are in evade mode. Good.

   - Path following should anticipate corners, not overshoot. Use target path node with lookahead 40-50px; steering angle to node; speed proportional to turn diff. Current uses node threshold 12 and stops if distT < 9. That can idle at goal. If goal reached and no pickup, replan; goal tactical may be cell center so 9px. We can just keep orbit/move. Replan often.
   - Stuck detection: old only after 17 frames, then reverse 14 frames then turn 16. It may take 0.5s. We can reduce threshold to 10 frames and robust unstick: if blocked ahead, rotate toward widest free direction and move. Use probe distances to choose. The old stuckRatio 0.09% negligible. Still improve.
   - Collision avoidance with walls: path smoothing should check circle radius 16, and steering to node might clip corners. Keep margin 16.5. Use lookahead with segClear from me to node.

4. Aiming/fire:
   - Shoot constantly when cooldown ready. Priority: make every shot count but don't be too picky. High hit probability direct shots; kill-steal low hp; threat target aiming at me. Old direct shots use constant velocity lead; good. But enemy may change velocity. Use intercept formula. For bouncing, current bank shot code only steel wall faces, runs for no-LOS targets. Could keep or improve.
   - Old direct LOS check uses `bulletClear` from me to predicted target ignoring tank radius of obstacle? bullet radius 2.5, fine. It doesn't account if target path behind brick; direct is straight ray, okay. It uses enemy velocity capped 180, but actual enemy speed max 105 unless boost 152. Cap 180 okay. Could simplify.
   - Fire decision uses `isAligned(aimAngle, tol)` where turretAngle lags. Need turretAngle updated at 6.5 rad/s; `aimAngle` set each frame. If target changes every frame, turret may lag. Keep target sticky (old memory.targetId +5 additive; but better sticky target bonus and hysteresis). To fire accurately, check alignment within angular tolerance such that bullet hits at target distance with enemy radius 18: tolerance = atan2(18, dist) * 0.8 maybe min 0.03. Old uses atan2(15, dist) max .085; for close dist 100, tol .085 rad = 8.5px lateral error at 100px, fine (tank radius 18). At 400px, tol .037 rad = 15px, still within radius. Good. But with moving targets and lead angle errors, maybe tighter. Use atan2(16,dist).
   - Cooldown ready check: `me.cooldown <= 0.03`; if cooldown decreases per frame fine. Fire boolean every frame when ready and aligned; engine fires once. Good.
   - If no direct target, bank shots off steel/boundary can hit enemies behind walls; tricky. Keep bank shot code but perhaps simplify and ensure it doesn't cause missed shots. Old ricochet hits 4, damage 56 (28% of damage). Actually 170 total dealt, 56 from ricochet, so ricochet helps. But sometimes direct target exists; it shoots direct. Keep.
   - Brick attack: shooting brick to break through can be useful in maze, but 3 shots for wall costs 2.46s; only if no other target. Old did that. Keep maybe.
   - Aiming while evading: turret independent, aim continues. Good.
   - Target selection should focus dangerous/close/low HP enemies; add kill bonus. Old base score fine, but it actually aimed at nearest? Death snapshots showed aim not tracking nearest exactly. In match 4 nearest glm 83px angle1.13, aim 1.44; maybe it was aiming at another target with higher score. That's fine.
   - However passive bot only fired 11 times; if continuously firing, should get more damage. Why did it fire only 45 shots total? Survival 9s, cooldown .82 = 10.9 shots max per match, so 45 across 4 is actually 11.25/match, max possible! Wait average survival 8.97s -> total alive 35.9s ≈ 2154 frames; cooldown 0.82 = 49.2 frames, max shots ~43.8. So 45 shots is max rate! Interesting. So it fired whenever ready nearly every cooldown; hit rate 29%; it wasn't passive in firing. Death snapshots only show 4-10 frames intervals, fire false could be cooldown. So firing isn't the issue; hitting and surviving are. With 13 enemies, spreading shots randomly reduces hit rate; focus fire and better lead improves kills.

   - Hit rate 28.9%; top bots 28-31%, so average. doubao 65% but low volume. We can't drastically improve hit rate beyond good lead. Main issue dying with only 170 damage dealt vs 400 taken. In FFA, target selection should prioritize enemies that are easiest to hit (close, not moving erratically) and focusing down one enemy (finish kills). Old slightly favors low hp, targetId. Need stronger focus fire and kill reward. Also use bounces maybe.
   - If many enemies, don't shoot one just because closest if another is lower hp/isolated. But any shot that hits is good. Target score should consider hit probability: dist? Alignment? Enemy velocity predictability. Direct line. Need avoid shooting target behind wall.
   - Because bullets are visible and can hit third parties? Friendly fire false; only enemies. Aim at isolated enemy? In 13-way FFA, everyone can hit everyone; bullets may hit other enemies accidentally. Not an issue.

5. Survival tactics:
   - Avoid being targeted: threats from any enemy aiming at me within angle 0.22. If enemy aims at me, they may fire. We can prioritize them and/or move. Old adds threat score to aim target; good. But if 3+ aim at me, dodge.
   - Keep moving, never stop (except maybe final). At match 3 tick 105 speed 0 (turn in place) got hit; standing still bad. Avoid move=0; even when turning, move slowly forward/back or orbit. Use move magnitude 0.4 while turning. Old only moved 0 for large turn diff. Use 0.35 when diff<1.5; if diff huge, still 0.2. For precise dodge, allow move=1. The speed shown 44.1 at tick 120 with move=0.42, so proportional speed 44.1 = 105*0.42. Good.
   - In death logs, bot got hit 3-4 times in 1-2s from multiple directions. It couldn't escape crossfire. Need position in areas with limited exposure and move unpredictably. The tactical goal selects ring points with open LOS to enemies (s += los*1.1), which actually exposes it to many! Bad. We should invert: prefer cover and fewer exposed lines of sight, while maintaining one good target. Use terrain walls as cover? Bullets bounce off steel, so steel cover has bank shots, but direct LOS blocked. Brick cover is temporary. Use cover relative to nearest threat. Also avoid center hot zone early.
   - Choose tactical position: within zone inner ring (safeR*0.7?), far from nearest enemies (>200), limited LOS to enemies, near wall/obstacle for cover, not in mud, not near multiple enemies. But open map has no cover; then kite. The old score has closePen for enemies <115 and <210, but `los` +1.1 per visible enemy up to 4; in open map sees 4 enemies, +4.4, so it seeks open central positions with line of sight to many—suicidal in FFA. Change to prefer fewer threatening LOS. Reward 0-1 LOS at mid distance? For shooting we need one LOS, but can shoot bank shots. Position should minimize total incoming exposure. Compute exposure: for each enemy within 500, if LOS and enemy not aiming elsewhere? Add penalty proportional to close and LOS. Reward cover: direct LOS blocked from nearest N enemies. In open map no cover, so focus on distance and movement.
   - Pickups: shield is powerful (blocks 1 hit = 14 damage). Heal 40hp if low. Rapid 8s double fire rate (cooldown 0.41) is huge. Old pickup values heal missing capped 40, shield 26, rapid 24; if full hp heal=0. Fine. But early game all pickups may be contested; still if near (within 200) worth grabbing. In average 0.5 pickups per match (heal0, rapid1, shield0), very low. Top bots picked 4-9. Picking up pickups increases survivability and damage. The old bot may ignore pickups due to tactical score? Let's check plan(): it evaluates pickups with score = val - ed*0.05 - zonePenalty - danger*0.5. Heal at full val0 skipped; shield val26 and ed say 300 => 11; rapid 24 => 9. Tactical goal score maybe: -dself*0.013 (small), -closePen, +los up to4.4, near etc, open; could be around 0-5. Pickup likely chosen. But it died too early to reach. Average pickup 0.25 per match? Stats total heal0 rapid1 shield0 = 1 pickup over 4 matches. Top bots 4-9. So pickup acquisition is weak. Need prioritize useful pickups strongly, especially early shield/rapid (at x220/900, y360). But if we die in 4-14s before reaching, need survive route.
   - Zone damage was 0, fine. Staying in zone not issue. But targeting ring points within safeR may keep it near center where all spawns converge. In 13 FFA, spawns likely around perimeter; center contested. Early game (0-15s) best move to a less crowded edge inside zone, grab safe pickup, hold cover. We can compute enemy clusters and choose positions in safe zone far from enemies, especially early. The old tactical score already penalizes close enemies, but LOS reward pulls to center. Another factor: pickups shield/rapid are on sides, contested. Hmm.
   - We need code robust and fast. Let's craft new controller carefully.

Let's think of actual map layouts. Cross fortress (#0): likely cross-shaped walls, steel/brick, open areas. Brick maze (#1): many brick walls maze. Open sniper (#2): probably mostly empty/mud/boost with few obstacles. Four quadrant stronghold (#3): four blocks of walls/corridors. We don't know. Our grid-based approach handles.

Let's decide whether to retain old code skeleton or rewrite. We need deliver complete controller. Better rewrite cleanly, perhaps borrowing useful functions (A*, bank shot, intercept). Need ensure no syntax errors. We can't test with tools, so carefully construct.

Let's design final bot step-by-step.

Constants and state:
```
function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return {move:0, turn:0, aimAngle:0, fire:false};
  const arena = state.arena || {};
  const W=..., H=..., tile=..., cols, rows, grid, dur;
  const rules = state.rules || {};
  const consts = state.constants || {};
  const dt = state.dt || 1/60;
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const speed = (rules.tankSpeed || 105);
  const bulletSpeed = rules.bulletSpeed || 360;
  const maxHP = me.maxHp || rules.maxHp || 100;
  const zone = state.zone || {};
  const zx = zone.x ?? W/2, zy = zone.y ?? H/2, zr = Math.max(1, zone.radius ?? ...);
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  ...
}
```
Note `??` supported? Node version likely modern; but safer use explicit undefined checks. Use ES6 let/const, arrow maybe okay. We'll use old-style functions to be safe.

Handle grid types dynamically from `arena.tiles`:
```
const TX_STEEL = (arena.tiles && arena.tiles.steel) || 1;
const TX_BRICK = ... 2; MUD=3; BOOST=4;
```
Terrain speed scale: rules? mudSpeedScale from arena.tiles.mudSpeedScale or modeConfig or default 0.55; boostSpeedScale default 1.45. Need get from `arena.tiles`. The prompt says arena.tiles includes these values. Use.
Durability may be `arena.durability` or current brick health; blocked for bricks if durability > 0. `durability` array. Build typed arrays:
- `blocked` Uint8Array (1 for steel, brick with dur>0)
- `isSteel`, `isBrick`, `terrainCost` Float32Array.
Cache map static unless rulesVersion or durability changes? Bricks break during game; rebuild each frame cheap 504 cells. Fine.
Blocked arrays used for collision.

RulesVersion invalidation: reset path, target, etc., memory.goal, lastPlan etc.

Precompute cells centers maybe not needed.

Danger map for path:
For each bullet, simulate for ~1.0s and mark cells along path with danger weight decaying. But bullets travel 360*1.0 = 360px = 9 cells. Do step each 0.05s. Use current vx,vy and bounce simulation. Also maybe mark near future tank trajectory? not necessary. Need avoid making map too expensive: bullets maybe up to 50, 20 steps -> 1000 steps, okay.
We'll create `bulletPaths`? For evasion we simulate against candidates. Could cache bullet future positions at time steps 0..0.8 in array for each bullet. Let's build `threats`: each bullet with array of positions every 0.05s up to 0.8s (16 points), respecting bounce. Bullets with bounces=0 can bounce; maxBounces = b.bounces? `b.maxBounces` known. We'll simulate:
```
function traceBullet(b, T, step) {
  let x=b.x,y=b.y,vx=b.vx,vy=b.vy;
  let bounces = b.bounces||0;
  const maxB = b.maxBounces !== undefined ? b.maxBounces : (rules.bounces || 0);
  pts=[{x,y}];
  const n=Math.ceil(T/step);
  for i...:
    nx=x+vx*step; ny=y+vy*step;
    // check collision at next point
    if outside:
      reflect x or y, clamp inside, bounces++; if bounces>maxB stop
    else cell:
      if steel -> reflect based on which axis crossed; simpler check x-only and y-only:
        cx = cell of (nx, y), cy = cell of (x, ny)
        blockedX = outside x or blocked cell (nx,y)
        blockedY = outside y or blocked cell (x,ny)
        if blockedX && !blockedY: vx=-vx; nx=x; ...
        elif blockedY && !blockedX: vy=-vy
        else: both -> vx=-vx, vy=-vy? Corner; or stop.
      if brick -> stop (absorbed).
```
We need know tile type at cell: grid[r][c] and durability. Bricks may break only when hit, but for a bullet in flight we can assume wall exists or is gone. Fine.
For collision prediction near walls, simpler reflect: check next x at y and next y at x separately. If cell blocked (steel or brick) handle. Boundary reflect. This is enough.

Actually, for evasion we can ignore future bounce if b.bounces >= maxB; otherwise trace. Mark positions every 0.05s. Tank movement candidate simulation: for heading angle, assume speed from terrain at current/target? approximate speed*0.8? Use speed (max) for worst-case or compute terrain factor at current cell. If in mud, speed lower. Use `v = speed * speedScaleAt(me.x,me.y)`. For 16 headings, positions at 0.05s. For each threat point at same time, compute distance. Threat clearance penalize < (tankR + bulletR + margin). We need account enemy bullets that are currently behind me or moving away—min distance high; fine.
Number of threats maybe 40, points 16, headings 16 -> 10k distance checks per frame; okay in JS <1ms. Could filter bullets predicted to come within 80px of me over 0.8s; compute once via rough distance to me trajectory or TCA; but all bullets fine.

Threat evaluation for current path direction: Need decide if evade override. We can evaluate safety of "current desired velocity direction" from path/steering vs candidate headings. If a threatening bullet has minimum distance to me (assuming standing still? or current motion) below 30 within 0.6s, then evade. We can compute for each heading a safety score and choose best. But if path heading is safe, stick with it. Let's define:
- Compute `candidateSafety(angle)` returns `minClear` over all threats (min distance between future me and future bullet points at each t) and zone penalty and wall clear.
- Base heading from navigation (`navHeading`). We only override when `minClear` for navHeading is below threshold or there are imminent threats (e.g., any bullet with continuous closest approach < 24 and t<0.55).
- Candidate headings: 16 evenly spaced. For each, check path clear for first 60px (circle radius tankR-2) to avoid walls; check zone for 0.8s trajectory (if outside margin penalize). Score = minClear (capped at 60) + zoneSafe*10 + wall margin maybe - small turn cost (ang diff *5) - reverse preference? Choose max.
- If best candidate has `minClear` significantly higher than nav's and nav minClear < 45 or imminent, override for a short hold (e.g., 6 frames) to avoid oscillation. But bullets change every frame, so recalc each frame. Turning toward best heading; if heading is behind and nav uses forward, could take too long. Our drive controller can reverse if |diff|>2.1 and rear clear. We'll use an `evade` flag to allow reverse.
- But heading sampling only picks direction to move (chassis orientation), and actual movement starts after turning. For immediate dodge when heading perpendicular requires 0.4s to turn; not enough at close range. Reverse can give immediate movement if chosen direction is near rear. For other directions, we can move forward while turning: actual initial velocity along current heading, not desired. The candidate scoring assumed instant. To improve, include turn lag? Complex. Could also compute candidates for actual possible next ~0.5s given turning. But simpler: choose desired heading and drive; old bot had turn=0 when dodging which was bad. New bot at least turns toward safe heading and moves. At close range, if bullet from front, best dodge is likely left/right requiring 90° turn; reverse is quicker if directly front. Candidate angle might be perpendicular; but if angle diff ~π/2, can reverse toward opposite direction (which may be another perpendicular option, equally safe). Since scoring considers all 16, both perpendiculars equally safe, so it may pick one 90° clockwise; if angle diff around +90°, forward turn takes .41s; reverse toward -90° requires rear heading -90°, i.e., car heading +90°, also .41s. Hmm neither immediate. If bullet from front, moving backward is directly away along bullet path (bad because bullet catches? Actually same speed lower than bullet, no). Perpendicular is best but turn lag. Can't avoid physics.
- The bot can also start dodging bullets early (0.8s), enough for turn if bullet is far. Use lookahead 0.85s and threat threshold 40px. At 360px/s, bullet from 300px away has 0.83s; good. By reacting earlier to all bullets, it will curve away.
- But path nav might conflict; evasive maneuvers early keep changing direction, reducing travel speed but increasing survival. Good.

Alternative robust approach: movement as local steering around enemies and bullets, no static tactical ring? We still need zone. Let's keep path.

Danger map: mark bullets' paths; A* avoids crossing bullet lanes, but since bullets move fast, a cell with danger may be transient; use low weight so it doesn't overreact.

Tactical goal selection:
- Pickups: choose if valuable and reachable; high priority when value > travel cost. Since survival early matters, maybe cap distance to ~300-400 px or require path not through hot zone. We'll compute pickup score = value*2.2 - dist*0.05 - zonePenalty - dangerAtCell*? - contest (nearest enemy dist). Value as old. Use actual path? Don't run A* for each. Use straight distance plus danger. Shield 30, rapid 32, heal missing capped 40 + low hp bonus. Scoring 2.2*value: shield 66 - dist*.08; at dist 400 =>34, still beats typical tactical scores (~0-10) so will go for it. Good, since top bots pick up. But contested? If enemy within 60px of pickup, subtract 25; within 120 subtract 10. Early center heal full hp skip. We might want to grab shield/rapid even if 400px away; takes 4s, danger. Maybe require within 500. Also only if in zone (pickups mostly in zone? outside pickups not useful if far). During shrink, pickups outside zone skip.
- Tactical position: sample ring(s) and grid cells? Old samples ring points every 30°, 12 points at radii fractions. We can sample 24 angles x 3 radii plus some cells, score. We need avoid local goal unreachable if inside wall; addCand uses cell center of nearest walkable only if target cell unblocked. Ring points may land inside wall, skipped rather than snapped; 72 candidates enough. Could also sample around me? Use angles16 x radii 4 =64.
  - radii: for early large safeR, use safeR*[0.45,0.65,0.82]; later [0.35,0.6,0.85]. Also zx,zy.
  - Candidate score:
    * Distance from me: small cost (-dist*0.008) and sticky bonus for prev goal within 60 (+2.5), to prevent oscillation.
    * Zone: candidates inside safeR. At rings safeR, okay. Require radial distance <= safeR; if zr small, still ring.
    * Enemy proximity: compute nearest enemy distance `near`. Penalize if <160 strongly, <260 moderate. Reward near 220-380 for attack? We want spacing. Use:
      ```
      if (near < 120) sc -= (120-near)*0.35;
      else if (near < 200) sc -= (200-near)*0.12;
      else if (near > 180 && near < 380) sc += 3;
      ```
    * Exposure: for each enemy within 420, if LOS from candidate to enemy, add penalty depending on enemy distance and whether enemy aiming toward candidate? But candidate isn't me; enemy turret direction relative to candidate could matter. We can compute enemy turret pointing near candidate. Simpler: penalty for LOS to close enemies: `if (d<350) sc -= 2.5 * (1 - d/350)` each. That discourages open areas with many LOS. But also we need target to shoot; we can shoot enemies visible from anywhere. If we hide too much, no kills. Yet FFA survival is key; our aim can bank off walls. Hmm.
      Let's measure: open sniper map everyone sees everyone; exposure penalty equal across ring, only distance matters. In maze, walls cover. Good. In cross fortress, cover helps.
      Reward LOS to exactly one isolated enemy for offense maybe: track `losCount` and `nearLos`; if losCount between 1 and 2 and min los distance >180, add 2. If 0 add 1 (safe). If >2 subtract. Could simplify: penalty `Math.min(losCount,4) * (something)` no reward. Let's give +1.5 for 1, +1 for 0, -1.5 each beyond 2. Fine.
    * Cover: count blocked cells in 8 directions at 40px (adjacent walls) maybe +0.1 each; not hug wall too tightly. Old open count rewards open cells to avoid stuck; that's about mobility, keep mild. If all 8 open +1; if <3 open subtract.
    * Pickup proximity: if candidate near valuable pickup, maybe bonus? Path goal will be pickup separately.
    * Enemy crowds: count enemies <200; penalize.
    * Danger map at cell: subtract danger[idx]*0.2.
    * Terrain: mud at candidate cell subtract 1.5, boost add 1? Cell terrain accessible.
  - Also early game (tick < 600? 10s) prefer outer-safe ring (0.7-0.85) away from center? The ring sampling includes 0.82; enemy proximity handles. We could add a bonus for being away from center early? In FFA with 13, center is hot. At tick<600, add `+ 3 * Math.min(1, dc/(safeR*0.8))`? That pushes outward. But zone shrinks; later rings. Could simply include larger radii and weight? Enemy proximity likely keeps away from clusters. Not needed.
  - Goal sticky: prev tactical within 70px add 2.2; avoids jitter. Replan every 8 frames anyway.
  - If none, nearest walkable to zone center.

- Path planning:
  We can adapt old A*. Use 4-neighbor, terrain cost + hazard. Hazard per cell: danger weighted, enemy proximity near (for cells <45 of enemy), zone outside penalty, maybe brick? Already blocked. If no path, nearest walkable fallback.
  - Path smoothing with segClear radius tankR-1.5. But smoothing from cx,cy and jumping to far raw[j] if clear; ensure line stays walkable and margin. Good. Use raw path every cell center; `segClear` with rad 17 checks circle; tile width 40, clearance 17 means center corridor 4px? Wait grid tiles 40, tank diameter 36, clearance 17 -> can pass through single-cell corridor (tile width 40 > 36) yes. Old uses tankR-0.5 =17.5. Use 17.
  - At start cell if blocked due collision, nearest walkable. Quite possible if tank overlaps corner? tank center shouldn't be inside blocked (physics prevents), but maybe.
  - Replan interval 9 frames; if force, etc. We can cache path and goal. Planning cost okay.
  - **Important**: path replanning every 8 frames can cause moving goal jitter; with sticky tactical bonus and same candidate offset? Old rotates candidate offset slightly each plan to explore; not needed. Deterministic and sticky. Good.

- Steering:
  After path and target node selection:
  - Get node at lookahead: from pathIdx, advance while within node radius 14; then target = current node or maybe further point? Use path[pathIdx], and if path next, maybe aim at point 28px ahead along segment. Simple: target node; if last node and close <12, force replan/goal pickups. Since ring goal cell centers often adjacent, fine.
  - desiredHeading = atan2(target.y-me.y, target.x-me.x); distT.
  - If pickup goal and distance < 10, force replan; pickups auto collect radius tankR+12? prompt says car center to item <= own radius + 12 = 30, so reaching within 20 enough. Use 12.
  - Drive: 
    ```
    diff = norm(desiredHeading - me.angle);
    const preferReverse = (Math.abs(diff) > 2.0) && rearClear(48) && !emergency? 
    ```
    I want to avoid long reverse retreat; but reverse useful for turn. Let's assess old bot's movement: it died while moving reverse 2s; likely goal was behind. With new goals, could still happen. To navigate, turning in place while still moving 0.35 may expose. Which is better? If desired heading is >2 rad away, reversing heads almost directly there immediately, which is faster than turning 0.6s. The issue was not reverse per se, but where it was heading. So allow reverse when diff>2.05 and rear clear 45px and |norm(desiredHeading-(me.angle+π))|<0.7. That gives nearly instant travel. Otherwise rotate and move forward. While turning large, move 0.25 to keep moving; when diff<0.7 move full; if diff<0.25 full. Use:
    ```
    if (Math.abs(diff) < 0.18) move=1;
    else if (Math.abs(diff) < 0.7) move=0.65;
    else move=0.25; // don't sit still
    ```
    But moving forward while turning 180° makes a U-turn of radius speed/(yawrate)=105/3.8=27.6px at full; at 0.25 speed radius 6.9px, tight turn. Good. This is actually nice: slow forward while rotating keeps moving and tight turn. No need reverse except evasion/unstick. That solves passive retreat and standing.
    - If extremely close target < 8 and not pickup, move could still 0.4 to orbit; we can just let replan pick another goal. When goal reached, avoid stopping: tactical goal reached -> mark forceReplan next? We can replan immediately (set planTick=-999) to new candidate; due sticky bonus, same goal still chosen though! Need avoid choosing current point if already there. Add penalty for candidates within 40 of me or tick goal arrival: if distSelf < 45, sc -= 6; if < 20 sc -= 10. That makes it move to adjacent ring point. Better for circle strafing. For pickup, when reached it disappears.
    - Hysteresis: if goal is tactical and I'm within 35, penalize but sticky bonus +2.2 may keep it if no better? Penalty -8 overcomes. Good.
  - Speed/throttle: use move directly signed. For reverse, turn sign? When reversing with rear heading `revDiff = norm(desiredHeading - (me.angle+π))`, to rotate rear toward desired while reversing, turn should be `-revDiff*3.2`? Let's derive: car heading angle θ, reverse velocity direction θ+π. Yaw rate dθ/dt = turn*3.8. We want θ+π → desired, so dθ → desired-π. Error = desired - (θ+π) = desired-θ-π. turn = +error*k? If θ increases, rear direction increases too (θ+π), so yes turn = +revDiff*k. Wait if reverse direction is θ+π, increasing θ increases reverse dir. So turn = clamp(revDiff*3.2). Good. Old did that. Fine. But prefer forward U-turn.
  - Actually tank movement in game might not allow direction reversal? move negative means reverse; turning while reversing still same yaw sign. Yes.

- Evasion integration:
  Let's define after nav steering we compute `evadeHeading`.
  Because steering toward a sampled heading might conflict; let's implement:
    ```
    const safety = analyzeThreats(); // returns threatInfo with per-heading clearance
    ```
  Threat trace arrays. For each bullet enemy, build `pts` times 0..0.8s every 0.05s, maybe filtered: only if bullet's path comes within 90px of me at any time; compute min distance to standing me; also times. If none, ignore.
  For each heading 16:
    - Check wall clearance: circleBlocked at me + dir*d for d=20,40,60? We need immediate 30px free. If blocked within 24px, penalize heavily/-100.
    - Compute future me positions at each time step t=0..0.8 with speed = current terrain speed (use speedScale at me). We can use actual speed*0.85? For dodging, actual speed may be lower in mud; use terrain scale. For candidate moving direction, tank center moves along heading immediately (idealized).
    - For each threat and each time point, compute distance me(t) vs bullet(t); track minClear and earliest close time. Also check zone: if predicted position outside zone radius - 4 at any t, add penalty. (During small final zone, moving 80px could exit; important.)
    - Score = minClear capped at 80, plus maybe closer future weighting: min over t<0.5 *1.2 + min over t<0.8 *0.8? Use minClear overall; plus average of clamp distance. To differentiate bullet miss distance, sum of closeness:
      ```
      clear = minDist
      expo = sum over points max(0, (40 - dist)) / ...
      ```
      If any bullet within 22px, huge penalty.
    - Simpler: `safe = minClear`; add bonus for zone staying inside; subtract turn cost.
    - Prefer continuing current nav direction if nearly as safe to avoid dithering: add +4 to nav direction candidate or check.
  Determine if evasion needed:
    - Compute navClearance = score for navHeading's minClear (not including turn). Actually navHeading not necessarily one of 16; compute `pathClearance` using same simulation.
    - If `minClearPath < 34` or any threat time < 0.45 with dist < 28 → evade. Also if multiple enemies aiming at me and bullets not yet? Maybe position goal handles.
    - Choose heading with best score; require bestClear > pathClear + 6 or pathClear < 24. Use chosen heading for steering (override desiredHeading), and hold it for maybe 4 frames (memory.evadeHeading, evadeUntil) unless a closer threat changes. Avoid planning path? We can still replan, but movement uses evade heading. When evading, don't use reverse? Steering function can use reverse if behind and rear clear; with evade, allow reverse immediately if behind because alternate direction ahead may be blocked. Maybe heading candidate includes all 16 so choose one reachable faster. We can evaluate turn cost: add bonus for headings near current forward or rear? Movement can start instantly forward or backward; rotate needed otherwise. If we add `-Math.abs(angDiffToForwardOrRear)*1.2` to score, might choose safe reachable heading. But forward/back along bullet line may be unsafe. Let's compute "reachability" penalty: heading error relative to current forward if moving forward, or rear if moving back; min(turnAngleForward, turnAngleRear) * 2.0. Since can move forward or reverse, the two immediate directions are θ and θ+π. This biases to continuing/opposite and reduces turn time. However turning 90° needs 0.41s; maybe forward now while turning. The simulation assumes instant direction, so reachability penalty reasonable. Yet if best safe is perpendicular, we should still turn. Use small penalty 1.5 per rad capped? At max π/2 ~2.35 penalty vs clear difference. Fine.
    - Actually we could simulate curved trajectories for turn, too complex.
  Evasion should also consider threat from bullets that bounce off steel. Our bullet trace handles.

  When evading, steering target heading = evadeHeading. Use drive controller with abs error and reverse if behind. Move full-ish. Hold if `abs(norm(evadeHeading - me.angle)) <0.2`? no.
  - If no threats, nav.

- Unstick:
  Detect movement. Old condition with lastMove >0.35 and turn error small but moved <0.22 for 17 frames. But if turning in place, direction error high, not counted. We can more directly check if commanded move |move| > .35 and actual displacement < .25 for 10 frames. That may trigger while rotating slowly; but that's fine, unstick helps. However if intentionally holding near goal? We avoid stopping. Use:
    ```
    if (Math.abs(move)>0.3 && moved < 0.25) stuckFrames++ else stuckFrames=0;
    if >10 -> unstickUntil=tick+24, side...
    ```
    But turning in place for 20 frames could be flagged; with move 0.25 (not >.3) not. Our turning move may be 0.25; if stuck with small move, eventually no trigger. Set threshold 0.18. Could include `moved <0.15 && tick - planTick >...`. Hmm.
    During unstick:
      - Try reverse if rear clear (move -1 for first 12 frames) else rotate toward free direction. Actually old logic: first 14 frames reverse (if rear clear), then rotate 16 frames. This is robust. We can do similar but adapt: find free direction among 8 probes and steer; move maybe -1 if rear free else turn to free. Simpler preserve old unstick with improvements: for first 14 frames, if behind 32px clear, move=-1, turn=0; else move=0.3 and turn=side (rotate). After, turn=side, move=0.35? Wait rotating while moving tight circle might break contact. Use turn=side*1, move=0.15. Clear path. Good.
    - Also detect "nearWall": death logs show stuck not high ratio, so fine.
  - Collision avoidance on path steering: if front 26px blocked and moving forward, reduce move and increase turn toward path or free side. Path smoothing would avoid; but if collision, circleBlocked ahead. We can test `circleBlocked(me.x + cos(angle)*24, me.y+sin(angle)*24, tankR-2)`. If blocked and |move|>0.2, set move*=0.5 and if forward blocked turn toward side? We can rely on path/replan. Add simple: if forward probe blocked and not reversing, reduce move and set turn toward wider side using 8-direction sampling? Could be overkill. Stuck handler covers.
  - Avoid enemy tanks: bullet collision? Tanks separate with soft force; not fatal. We can add repulsion from enemies within 55px in tactical scoring/danger, maybe also steering offset: if enemy within 45, treat as obstacle. Path A* hazard does. Movement might still collide; fine.

- Aiming details:
  Let's rewrite target evaluation with continuous shooting.
  ```
  function lineClearBullet(x1,y1,x2,y2) // sample 5px, check blocked cells with radius ~2. For direct shot, if target is adjacent to wall (center 18 from wall), ray to target center is clear.
  ```
  We should check bullet collision at target? engine hit radius tankR + bulletR maybe 21. Aim lead.
  Compute intercept for moving target with speed S:
    Solve |e + v*t - me| = S*t. Use quadratic. Take smallest positive t (we want first interception). If target moving >? Enemy speed max 152, < S=360, so one positive root, one negative generally. Use formula robust.
    For target with rapid / boosted velocity? vx,vy from state. Good.
    We should add small prediction of target acceleration? Not needed.
    Check predicted point not outside arena/walls; `lineClearBullet(me, tx,ty)`.
    Hit probability factor: distance and target perpendicular speed? Lead solves if constant velocity. If target changing direction (like bots), harder. Could prefer closer/easier targets. We can estimate jitter from memory per enemy? Too complex. Use distance and low HP.
  Turret aiming: The turret can rotate at 6.5 rad/s, 106°/s. Cooldown 0.82s, turret can cover ~1.7 rad between shots. Target selection should consider turret angle to avoid wasted cooldown spin. Old subtracts 4*angle error. Good. Also for firing, engine checks alignment; we set aimAngle to target and fire when aligned. But if we switch targets, aimAngle changes; turret tracks; our fire check uses me.turretAngle. Note the command aimAngle is desired turret angle; engine may rotate turret toward it at turretTurnRate. Good.
  Sticky target bonus: +8 if same id to prevent flip-flopping; if target dead/not hittable, switch.
  Target scoring:
    base = 70 - dist*0.09 + missingHp*0.5? Enemy missing hp from max.
    If enemy hp <= 14*(?) maybe kill bonus 18; if hp<=28 bonus 10; if hp<=42 bonus 5. (Because 14 per hit; if hp<=14 next hit kills.) But damage might be 14, rapid no change; yes.
    If shield >0 subtract 6 (first hit blocked).
    If enemy rapid >0 subtract 3? Rapid makes them dangerous, actually prioritize? Maybe target rapid enemy to kill/disable; but survival suggests avoid. Add +2 threat? Hmm.
    Threat if enemy turret aimed at me within 0.25 rad: +10, more if cooldown ready? Enemy cooldown values. Add if cooldown <0.15 +5. This prioritizes self-defense.
    If dist<80: avoid? Close shot is easy and dangerous. Old penalized close targets -15 because risk; but in brawl need shoot. Add +6 instead of penalty? Close enemies are deadly; shoot them. But aiming at closer maybe easy. Keep base +10 for dist<100? Actually if enemy is close and aiming elsewhere, they can still body-block. Let's score close favorable for hit chance: +8 for dist<120, +3 for <180. But avoid being close via movement. So target selection shoot close.
    LOS alignment: directOk; if not direct, only for bank/brick scoring separately.
    turret error penalty: -6*abs(angle error) maybe.
    Player target memory: +6.
    Hit time: prefer targets whose intercept t <1.2; penalty -4*t.
  Select highest direct shot. Fire if ready and aligned within tolerance based on effective radius:
    tol = atan2(15, max(60, dist)) maybe 0.05 at 300. Also account enemy moving? lead computed.
    Use `Math.abs(norm(aimAngle - turretA)) < tol`.
  If no direct:
    - Bank shot for top 3 noLOS targets. Keep old bank detection? Need faces computed from steel walls and boundaries. The old bank algorithm searches 4 faces? It computes faces list from all steel tiles every plan; uses boundary + steel. For bank shot geometry, target must be on same side as shooter of a steel face; bullet travels to wall then reflects to target. It checks path clear before/after. That is correct for specular reflection. It iterates t 4 times. We can reuse, maybe optimize:
      - Build faces only for steel tile edges adjacent to empty, plus boundary. Same as old.
      - For each face, require shooter and enemy on same side and bounce point within face segment. Solve mirror target. Compute bounce point and total path. Check clear.
      - To hit moving target, old iterates t using current enemy pos+vel*t; good. Up to 4 iterations. It checks tt<=1.28. Might produce long shots; still okay.
      - Fire if aligned tol 0.05.
    - Brick break: if no direct/bank, target behind brick within 420px; aim at brick edge; fire until breaks. Old returns first blocked cell along ray within len-18 and if type brick. But if steel returns null. Good. However shooting brick consumes 3 shots; in maze, could help. Only fire if aligned and cooldown ready. It may also hit enemies behind after wall breaks; fine.
    - If no target at all, keep aim forward (me.angle) and no fire. Could fire randomly? No.
  Potential issue: aiming at bank/brick target while enemy may become direct; each frame direct evaluation supersedes. Good.
  - Shooting while no direct but bank exists: old prioritized bank if t<.92 and total<520 else brick. Keep similar.
  - Need faces built only when planning? They depend only on map/durability; build once per plan. If map changes via brick destruction mid-cycle, faces outdated max 9 frames; fine. Or build when needed. Store memory.faces.
  - Need bullet clear for bank path uses grid block (brick included) good.

- Aim while evading: unaffected; but if turret aiming and target selected, fire. Good.

- Predict enemy bullets from bank: trace for danger uses steel reflection, so covers.

- Pickup logic and auto pickups: Ensure path goal to pickup if within zone. If pickup outside zone while shrinking, skip if zone distance > safeR+? It might be worth taking damage? No, 14/s, item maybe 40 heal; early safe radius large. Use zonePenalty in pickup score; skip if pickup cell outside zr - 8 maybe; pickup still might be collected at boundary. Since shrink pushes pickups inside (补刷只落在当前安全区内), initial ones at center/220/360/900/360 all likely inside until very late; fine.

- Tactical goal around zone: `safeR`. Old `safeR = max(0, zr - min(58, zr*0.45))`. At initial zr=665.7 -> safeR=607.7. At 75s zr≈? initial 665.7 - 10*61.1=55 at 61s. safeR for 55 = 55 - 24.75 = 30.25. Good margin. At final zone radius 55, tank radius 18, safeR 30 leaves enough. Our ring min radius maybe safeR*0.45 = 13.6 around center; good. Ensure candidate cell centers may not fall within safeR when safeR small (55 radius; tile centers around center 560,360: cell col14 (center 580), row9 (center 380) distance 28.3; cell col13/row9 distance 20; col14/row8 distance 20; col13/row8 = (540,340) dist 28.3; 0.5 offsets). With safeR=30, ring points radius 30 might lie in cells not centered; `addCand` snaps to cell center and checks dCz <= safeR + tile*0.6 = 54, might allow cell center 28.3, okay. Goal reachable. Zone final radius 55; center of cell 580,380 distance 28.3 < 55-? safeR 30.2. Fine. Use margin safeR = max(0, zr - min(50, zr*0.35))? At final 55-19.25=35.75, cell center 28.3 fits. Better. But old safeR 30, still okay. At zr=55, safeR=30.25; cell center 28.28 within. Good.
  - When zone radius shrinks, many enemies converge; evasive movement within 110px circle very hard. We'll deal with survivability. At least path respects zone.

- Danger map cell weights might make A* avoid bullets; but bullets move, and path planning every 9 frames. Fine.

- Performance: Need ensure <16ms. Old A* measured max 9.67ms, avg 0.83ms. Our added threat eval and path maybe similar. Need optimize:
  - Grid n = 504 cells. A* with typed arrays and binary heap cheap.
  - Danger tracing per frame for bullets 20 steps; fine.
  - Evasion candidate 16 headings x 17 time points x active bullets (~10-40) = ~10k, fine.
  - Bank shot loops faces (~steel edges maybe 100) x 3 targets x iterations = 1200; segClear calls sampling ~70 points each could be heavy but only when no direct target. Old did 2 targets. We can cap. Max 16ms; keep bank candidates 2 and faces maybe. In maze no direct targets often, bank search could be expensive. Old max 9.67 likely from A* + bank + danger. We can reduce faces scanning and path planning frequency to 10 frames. Good.
  - Path smoothing segClear repeatedly; fine.
  - We need avoid using heavy allocations every frame? okay.
  - `buildFaces` only during planning (every 9 frames) and only if needed for no direct? We can build in plan like old. Faces from steel walls. Fine.

- Detection of bullets owned by me vs enemies: `b.owner === me.id`, or botId equal? In FFA, teammate none. But if friendly fire false, ignore own. If same team bots? In FFA each team is own. We can ignore bullets with `b.owner === me.id` or `b.botId === me.botId`? Old ignored same botId. That matches. Good. For threats, should ignore bullets that can't hurt us (friendlyFire false; same team?) Enemies[] defined "视野内存活敌人" so only enemies matter, but bullets list includes all. Use `b.owner === me.id || b.team && me.team && b.team === me.team` (unless friendlyFire). In FFA unique team. Better:
    ```
    function isHostileBullet(b) {
      if (!b || b.owner === me.id) return false;
      if (me.team !== undefined && b.team === me.team) return false; // friendlyFire false
      if (b.botId && me.botId && b.botId === me.botId) return false; // own bot
      return true;
    }
    ```
    Actually bullets from the same bot impossible except self. Fine.
  - Note bullets fired by enemies that are now dead still exist and can hit; all listed. Fine.

- Wait, "shield 抵挡一发且不叠加", `me.shield` >0. Our pickup value handles.

- "autoPickups": maybe pickup radius automatic when within 30. Fine.

Let's scrutinize old death causes to target fixes:
Match 1: Bot was in upper-right area around (766,252) moving back to (616,177) while enemies fire from multiple directions. It took 5 hits over ~1.7s (hp72→2→0 plus prior hp loss). Its dodge never triggered well because bullets from sides. Our new evasion will trace bullets, detect within ~0.8s; with 16 headings pick clearance; likely better. Aiming/fire still active; might kill minimax earlier. It was probably in a hot zone; new tactical goal avoids LOS clusters.
Match 2: hp16 from early; got hounded by hy-4-flash bank shots from behind/above, moved along top lane, pinned against top wall. New cover-aware evasive should move away from top wall? Actually near boundary bullets bounce; danger map traces bounces? We should ensure evasive movement doesn't choose a heading that drives into wall; circleBlocked check for 24px only; candidate heading with wall at 24 gets -100. It might still hug wall because path; tactical scoring penalizes open? Hmm.
Match 3: died in 4.2s; spawned in open, turned slowly with move=0 at start while 3 enemies fired. New bot starts moving immediately? At tick 0 path plan; steering maybe turning; with our `move=0.25` even when turning, it moves. At tick 105 (1.75s) it was already down 42 hp; six enemies in open. In open field, aggressive evasion crucial. Also maybe spawn selection? Is spawn controlled by bot? State.self initial position set by engine; no spawn choice. We can't avoid spawn. Need immediate evasive movement and shoot back. Spending first 1.75s turning/aiming while under fire cost health. With open map, path to tactical ring might expose; maybe hold? No, standing is worse. Our evasion starts at tick0: check bullets; when no bullets, navigate to tactical. Enemy bullets appear quickly; dodge. Meanwhile return fire.
Match 4: got cornered near wall at x860 y168; pushed into wall and couldn't align. New path planner with lookahead/turn, stuck handling; evasion candidate won't choose blocked directions. Also tactical avoids walls? We mention "nearWall" while moving along wall. One issue: old `circleBlocked` for path smoothing with radius 17.5 maybe rejects corridors? Tile 40; corridors width 40; radius 17.5 okay, center line clearance 20, good. Not stuck.
  In match 4 it moves at x=860 for 90 ticks along wall, that's a vertical corridor maybe. It's not stuck. Died from crossfire around corner.

Thus the main fix is evasion + positioning (less exposure, more pickups) + staying mobile + finish kills. Stronger evasion is key. Let's make evasion robust and tested mentally.

Let's detail threat trace and evasion implementation.

```
function traceBullet(b, maxT, step) {
  const pts = [];
  let x=b.x, y=b.y, vx=b.vx||0, vy=b.vy||0;
  let left = b.maxBounces !== undefined ? (b.maxBounces - (b.bounces||0)) : 0;
  let alive = true;
  const n = Math.ceil(maxT/step);
  pts.push({x:x,y:y});
  for (let i=1;i<=n;i++) {
    if (!alive) { pts.push(null); continue; } // or last
    let nx = x + vx*step, ny = y + vy*step;
    // handle collisions
    // boundary
    if (nx < 0 || nx > W) { vx = -vx; nx = x + vx*step; if (left<=0) alive=false; else left--; }
    if (ny < 0 || ny > H) { vy = -vy; ny = y + vy*step; if (left<=0) alive=false; else left--; }
    ...
  }
}
```
Careful decrement left once per bounce, not each axis; boundary corner both axes maybe decrement once. Let's implement function stepBullet returning alive:
```
function stepBullet(st, dt) {
  if (!st.alive) return;
  let nx = st.x + st.vx*dt, ny = st.y + st.vy*dt;
  let hitX = false, hitY = false, hitBrick=false;
  if (nx < 0 || nx >= W) hitX=true;
  else { cell at nx,st.y; if blocked cell -> hitX=true; if brick hitBrick=true; }
  if (ny < 0 || ny >= H) hitY=true;
  else { cell at st.x,ny; if blocked -> hitY=true; if brick hitBrick=true; }
  // also diagonal corner cell?
  if (hitBrick) { st.alive=false; return; } // absorbed
  if (hitX || hitY) {
    if (st.left > 0) {
      if (hitX) st.vx=-st.vx;
      if (hitY) st.vy=-st.vy;
      st.left -= 1;
      // clamp inside and position at current x,y; next step moves away
    } else { st.alive=false; return; }
  } else { st.x=nx; st.y=ny; }
}
```
But bullet radius 3 and tank radius; for hit detection ignoring radius fine. For boundary bounce, if nx<0 reflect and x stays inside. For steel cell detection: grid cell type =1; if brick type=2 and durability>0 -> absorbed (so alive=false). If cell is blocked steel, reflect. Need if both hitX and hitY at corner: decrement left once and reflect both. Fine.
However bullet trajectory starts inside a cell; collision with wall when center enters blocked cell. Real bullet radius 3 hits earlier by 3px; negligible for evasion margin (we use clearance > 25).
`left` = max bounces (rules.bounces) minus b.bounces; for bullet already bounced 1, left=0, next wall kills. Good.
Point array length 17, each 0.05s up to 0.8s. If dead, fill rest with null or break; use `pts[i]` undefined and skip.
Important: the threat's trajectory depends only on state; bullet won't hit wall before reaching us? If brick wall between us and bullet, bullet absorbed and no threat; simulation stops, correct. If bullet would bounce at t=0.3 and then hit us at 0.7, simulation catches.
At each step we should record positions including start. Good.

Standing proximity filter:
- For each bullet hostile, trace up to 0.85s (step 0.05, 17 pts). Find min distance from me (static) over pts. If minDist < 100 and bullet moving roughly toward me? Include if minDist<100. For candidate eval we need only threats that could pass near; if static minDist > 90 and our speed 105*0.8=84, a bullet passing 90px away can't hit even if we move toward it? Could, if we move toward; candidates that move toward bullet might reduce clear. Better include bullets if minDist to me < 140. Keep at most all hostile, usually ~10-20. We can include all if total <= 40; fine. For scoring, min clearance computed against all hostile bullets; bullets far won't affect minimum under cap 80. Cap at 80; if no bullets, 80. Good.
- For path danger, mark traj cells if minDist to me < 300? We can mark all hostile bullets; okay.

Evasion candidate scoring:
```
const HEADINGS = 16;
const EVADE_T = 0.85;
const tankSpeedHere = speed * terrainScaleAt(me.x,me.y); // if on mud/boost
// me trajectory for each heading: t_i = i*0.05
function headingSafety(ang) {
  let minClear = 999;
  let zoneOut = 0;
  let wallBad = 0;
  const dx = cos(ang), dy=sin(ang);
  // immediate path clear for 30px
  for (d=12; d<=36; d+=12) if (circleBlocked(me.x+dx*d, me.y+dy*d, tankR-2)) wallBad=1;
  if (wallBad) return {score:-999,minClear:-1};
  for i=1..17:
    t=i*0.05;
    px=me.x+dx*tankSpeedHere*t; py=...
    // zone check
    zd = hypot(px-zx, py-zy);
    if (zd > zr - tankR*0.5) zoneOut += (zd - (zr-tankR*0.5));
    // wall check every 3 steps? ensure not moving into wall
    if (circleBlocked(px,py,tankR-2)) { minClear = -50; break; }
    for each threat:
       const bp = threat.pts[i]; if (!bp) continue;
       const dd = hypot(px-bp.x, py-bp.y);
       if (dd<minClear) minClear=dd;
  }
  // Score: minClear capped at 80; but a single close encounter at t=0.8 matters less than t=0.2? Future close bullets likely miss? Actually if bullet passes 20px at 0.8s, it's dangerous, need dodge now. So weight all equally.
  let score = Math.min(minClear, 80);
  score += zoneOut ? -zoneOut*4 : 8; // reward staying in zone? If no zone issue +6
```
Wait zoneOut accumulates per step; if outside by 10px for many steps, huge. Maybe just track maxOut and penalize `maxOut*6`. And bonus for staying within safeR? We should keep inside zr - 12; use `zoneOut = max(0, zd - (zr - 12))`; penalty 3*maxOut. At final zone radius 55, candidate straight line 85px could exit; penalty prevents. But if all headings exit final circle (at center 55, moving 85px always exits), must curve/turn, not simulated. We need avoid final circle trap. In final circle, if at center, moving straight exits; best heading any direction yields exit at 67px after 0.64s. We should keep movement but avoid exit. Our nav uses ring movement; evasion candidate for bullet might drive out. We can reduce movement horizon in small zone: if zr < 140, simulate speed*0.6? Because actual path steering turns around circle. Candidate scoring with zoneOut will penalize all directions equally, and minClear decides. It may choose heading that leaves zone; steering will turn at center and circle, maybe exits slightly. Let's not overcomplicate. Add zone penalty in candidate score and when nav heading inside circle. If all headings penalized, choose based on safety; can then clamp move when near edge? We can detect if current radial distance > zr - 40 and heading points outward; nav path should keep in. Evasion should favor inward/tangential.
Let's use candidate zone evaluation: compute max distance from center over trajectory; penalty `max(0, maxD - (zr - 16)) * 5`. Since all headings from center will exceed at 0.85s if zr=55, but those with smaller exit (tangent) win. Good. Maybe reduce trajectory time when zr small to 0.5s? Evasion horizon must still cover bullet. We can score zone separately with 0.85s positions; okay. At final, safe radius 30; moving 85px always exits; but actual bot will turn in circles with U-turn radius 27px, might fit. We can make small-zone behavior later.

Turn reachability:
```
const df = Math.abs(normAng(ang - me.angle));
const dr = Math.abs(normAng(ang - (me.angle+Math.PI)));
const turnErr = Math.min(df, dr); // radians to align either forward or backward
score -= turnErr * 1.2;
```
But if candidate is 90° off, moving forward while turning means we don't move along candidate; penalty biases toward current heading and rear. Good.
Add continuity bonus if memory.evadeHeading close to ang and evadeUntil>tick: +2 if same. But if threat changes, not necessary. Could cause dithering. Use `evadeHold`: when we pick heading, store; while hold active and its score within 6 of best, keep. Simpler: add +3 to previous evade heading if still active and safe. Might be fine. But recompute each frame; we can just pick max without hold; because scores vary smoothly with bullets, headings might oscillate between adjacent. We can test best vs previous heading and keep previous if its minClear >= bestClear - 5 and not wallBad. Let's implement inside selection.
Also include nav heading candidate: compute its score; if best among headings and navClear etc. But we don't need nav as candidate; evade triggers only if nav unsafe.
Nav safety: compute `navSafe = headingSafety(navHeading)` only when any bullet has static minDist < 110. If no imminent bullets, skip (save time).
Condition to evade:
```
let needEvade = false;
for each threat: if (threat.minDist < 60 && threat.firstTime < 0.9) needEvade = true;
```
Actually static minDist: bullet passes within 60px of current position within 0.85s. That might be a lot; we can still check navClear. We want evade if nav trajectory clearance < 42 or any bullet within 26 of current static path in <0.45s. Let's compute navClear = headingSafety(navHeading).minClear. If navClear < 38 (tank radius 18 + bullet 3 + 17 margin) → evade. If nav heading blocked etc.
But headingSafety nav trajectory may collide with wall (returns -999) when turning is needed anyway; then we're steering forward while turning. Shouldn't interpret as bullet threat. For trigger, compute navClear bullets only ignoring wall maybe. Let's separate: `evaluateHeading(ang, checkWall)`. For nav, wall may be blocked because desired heading points into wall while we're still turning; treat wallBlock as no. Trigger evasion only if bullet clearance low, i.e., need `navBulletClear < 38`. We'll add `minClear` even if wall blocked? If path heading is into wall, it won't move there; not a bullet issue. So in eval, don't return -999 for wall? We can set `blocked=1` and still compute clearance, but for candidate selection penalize wall. For nav, use clearance. Good.
Candidate score:
```
score = Math.min(minClear, 80)
score -= blocked ? 500 : 0
score -= zonePen*5
score -= turnErr*1.2
score += continuity
```
Since minClear capped 80, a blocked heading can't win. If all blocked (trapped), choose one with max free direction? `blocked` immediate 36px; corners maybe all blocked? then fallback turn in place or reverse. There is always some free direction if inside arena; but tank near corner maybe headings into walls all but along diagonal. Our candidate headings 16 incl diagonal, so some free.
`minClear` at t=0? If a bullet already very close, t=0 points; can't dodge. At t=0.05 etc. okay.
Tank future speed: if sample assumes moving direction but actual car turns slowly, might overestimate. Could reduce effective speed to 70% for candidate positions to model turn lag? For bullet dodge, speed matters; overestimating dodges could choose wrong. Use `tankSpeedHere * 0.85`. Immediate dodge along current direction is full speed; others slower. Alternately incorporate radius of turn into simulation. Maybe compute actual future positions for each candidate heading given car turning toward it with turn rate 3.8 rad/s and speed 105, for 0.85s. That would be more accurate and not too complex, and account for reverse. Let's consider implementing `simulateTank(heading, t, reverse?)`.

Car kinematics: angle θ, command turn = clamp(angleDiff*3.2, -1,1). Yaw rate = turn * 3.8 rad/s. Move speed = 105 * moveFactor? For evasion, move=1 (or -1 if reverse). If heading chosen, drive controller may choose reverse if |diff|>2.1; then it rotates rear. Simulate:
- Determine target heading `a`. Options: forward mode (target chassis angle a) or reverse mode (target chassis angle a-π, move=-1). Choose mode with smaller angle difference to current θ; both can reach target movement direction. Wait moving reverse while steering toward a means chassis target a+π; the car moves opposite chassis facing direction. Let `desiredChassis = a` (forward) or `a - π` (reverse). Choose the one closer to current θ (difference ≤ π/2? Actually min of |norm(a-θ)|, |norm(a+π-θ)| ≤ π/2). So movement can always begin in the chosen direction? At t=0 actual velocity direction is either θ (forward) or θ+π (reverse), not a, unless aligned. If we simulate, at t=0 it starts along current heading in the chosen mode, while yawing toward a. This accounts for turn lag. At close range, reverse immediately moves opposite current facing if chosen. Good.
- Simulate for 0.05s steps: each step compute diff=norm(targetChassis - θ); turn=clamp(diff*3.5,-1,1); θ += turn*3.8*dt; speedMag = tankSpeed*terrainScaleApprox; x += cos(θ)*speedMag*dt*sign (sign=+1 forward,-1 reverse). Position update order approximate.
- But if chassis target is `a` for forward or `a+π` for reverse. Choose mode: whichever targetChassis has smaller |diff| from current θ. That minimizes time to achieve desired movement direction. At t=0, if a is 90°, forward mode drives forward while turning toward a; reverse mode drives backward while turning chassis toward a+π. Both take 0.41s to align, but the movement path during turning differs, leading to different final positions. Could simulate both modes and take best? For each of 16 headings, choose better of forward/reverse; that's 32 trajectories x 17 points = 544 positions per frame, times bullets. Fine. But our drive controller doesn't exactly use turn rate cap? It sets turn=clamp(diff*3.2). If |diff|<0.3125, turn<1, yaw slower. We can simulate same controller. At the end, command uses same. That yields very accurate safety. Let's do it! This is a strong improvement over old dodge.

Let's define `simulateMove(desiredHeading, tSteps)` returning array of positions for both modes? We need evaluate candidate heading with best drive mode. For each candidate:
  - Option forward: chassisTarget=desiredHeading, sign=+1
  - Option reverse: chassisTarget=normalize(desiredHeading + Math.PI), sign=-1
  Choose the option whose first-step actual movement direction is closer to desiredHeading? Wait reverse mode with chassisTarget = desiredHeading+π, at convergence chassis faces opposite desired, moving backward along desired. At start it moves backward along -currentθ while rotating. We can simulate both and pick the higher safety score. But drive controller also can choose mode. Let's set drive controller after choosing to use whichever mode was simulated as best (store `evadeReverse` flag). For each candidate, simulate both modes, compute score; choose best. That doubles but accurate.
  - However simulation needs consider walls: if the path curves into wall, candidate blocked; tank collision stops, safety maybe lower/higher. We can mark `blocked` if any predicted position circleBlocked. In real game it slides/blocked, but we should avoid.
  - Speed on mud/boost changes along path; can approximate with speedScaleAt cells interpolated? We can compute terrain factor per step using cell type at position: blocked would stop; mud 0.55, boost 1.45. Multiply speed. That's easy.
  - If terrain boost/mud; good.
  - Command turn factor in controller is 3.4? We'll use same constant `TURN_GAIN=3.2` and `CHASSIS_TURN=consts.chassisTurnRate || 3.8`. Simulate with `turn = clamp(diff*3.2,-1,1)` and `moveMag` we might set to 1 when evading. Drive controller when desired heading chosen could use move=1 or -1; if |diff| large, our nav controller normally slows (move 0.25) to turn tighter. For evasion, do we slow? Turning radius = speed / (turn*yawRate). At full speed 105/(3.8)=27.6px; slowing to 0.35 gives radius 9.7px, tighter but less displacement. For evading bullets, full speed displacement often needed; but turning tight may matter. Simulate with move = 1 if |diff| < 0.8 else 0.5? We can choose. Simpler: during evasion use full magnitude 1 (or -1) to maximize displacement; turning radius 27px; in tight zones might hit walls. Candidate simulation catches walls. In very confined space, full speed turning may be blocked; could reduce. We can also evaluate two move magnitudes? Too much. We'll simulate with `mag = |diff| < 1.2 ? 1 : 0.5`? Hmm.
    - In game, tank speed scales with |move|. If we command move=0.5 while turning, we move 52.5 px/s and circle radius 13.8; maybe better for tight dodging? The old bot used 0.42 while turning and reached 44 px/s. For open field, full speed is best to dodge; for tight corners, slow. Candidate simulation will use exact planned drive rule.
  - Let's define a unified drive function `commandForHeading(desiredHeading, mode, urgent)`:
    - If mode forward: diff=norm(desired - θ); turn=clamp(diff*3.2); move = 1 if |diff|<1.4 else 0.55? Old used 0.42 for 0.22<|diff|<0.55, 0 for larger. That stopped turning. We want always moving. Let's choose: |diff|<0.3 -> move=1; <0.9 -> 0.75; else 0.5. Total speed still 52.5 min. In evasion, maybe full 1 all times to maximize dodge. For evasion desiredHeading candidates, maybe use moveMag = 1 regardless of diff, because we want maximum displacement. But turning radius 27 means if near wall, blocked; candidate simulation excludes. When evading in tight zone, full speed may leave zone; candidate scoring penalizes. Could reduce movement magnitude when zone small. Let's not overcomplicate: evasion uses full magnitude (1 or -1), turn=clamp(diff*3.2). For non-evasion nav uses graduated move 0.5-1.0.
    - Simulation for evasion: at each step, compute diff to chassisTarget; turn=clamp(diff*3.2, -1,1); θ += turn*3.8*dt; move speed=105*terrainScale along sign. Full magnitude. Good. That matches our evasion command (move=sign*1).
  - For baseline nav heading safety when deciding whether to evade, simulate with forward mode and nav drive speeds? We can approximate same full speed; compare clearance. Trigger: if full-speed nav trajectory has low bullet clearance, maybe slowing/turning would avoid; our candidate selection will handle. We can just evaluate candidate safety for all headings and compare to safety of actively following nav via its simulated trajectory (with nav drive rules). If navClear < 36 (danger) and best candidate > navClear + 8, evade. This is robust.
  - What if nav heading currently points slightly off due to curve, but nav movement is turning toward path node at slower speed; simulate nav using drive rule. We need drive rule function used both simulation and command:
    ```
    function navDrive(desired, reverseAllowed) returns {turn, moveMag(float sign?), chassisTarget, sign}
    ```
    For nav, prefer forward. If |diff| > 2.3 and rearClear 40 and reverse allowed false? We decided no reverse for nav, just slow forward U-turn. Use forward only for nav; moveMag as above (1 if <0.25, .75 if <0.8, .4 otherwise). This keeps moving. But path might be behind; U-turn takes ~0.8s, okay. We can allow reverse in extreme if stuck. For evading, both forward/reverse modes evaluated; use full magnitude.
    ```
  - Simulation time 0.8s, steps 0.05 (16 steps) or 0.04 (20 steps). Bullets pts must align same times. Use `dtSim=0.05`, N=16 -> 0.8s. Evasion horizon 0.8. Bullet travel 288px; plus our movement 84px. Covers close threats. Could use 0.9s N=18. 18*2*16*threats; okay. Use 0.05, N=17 (0.85s).

  - Distance to bullets at same t: computed points. Bullet pts generated once at 0.05 steps for N=17.
  - Min clear = minimum over t and bullets of distance between our center and bullet center. Real hit threshold is tankRadius+bulletRadius = 21px. Clearance margin: >30 safe. We should use threshold: if minClear < 22 => collision; score strongly penalize; minClear up to 70.
    - `score = Math.min(minClear, 70)`. If any < 22, subtract (22-min)*20. If min between 22-32, subtract maybe. Use clear penalty.
    - Zone penalty: track max radial excess: `excess=max(0, hypot(x-zx,y-zy)-(zr - 14))` each step. Also penalize being outside safe? Use `zoneExcess` (max). Score -= zoneExcess*6. If excess >0, subtract 40 to prioritize staying in? We need balance with bullets. Zone damage 14/s equals one bullet hit per second; crossing outside briefly minor, but lingering outside bad. At final radius, staying inside is critical. Use penalty 4 per px max + 30 if any outside zr.
    - Wall penalty: if `circleBlocked(x,y,tankR-1)` at any step, invalidate (score -= 300 + step*10) because real tank would stop, but stopping might still be safe from bullet. We can compute bullet clearance if stopped? Too complex. Instead for candidate simulation, if hit wall at step i, clamp position and stop moving (set speed 0), continue checking bullets/zone. That models collision better and could still be safest if against wall. But our controller would still try to move into wall, stuck; that's bad unless momentary. We can penalize blocked but not -999. Let's set `blockedAt` step; once blocked, freeze positions for remaining steps and subtract `30 + blockedAt*20` (earlier blocked worse). Immediate wall block (step1) -200. This avoids selecting a heading that just grinds wall.
    - Also near wall proximity excess? okay.
    - Turn/continuity: simulation accounts turn lag, so no need turn penalty. Good.
    - Score bullet using min clear and maybe total hazard integral: `score = clear*2`? We want maximize minimum clearance primarily. If min clear both >40, prefer one with larger clearance? Any >35 is safe; then prefer zone/less wall. Use `score = Math.min(minClear, 55) * 1.0` + `avgClear*0.2` - zonePen - wallPen. Also add `+ 6` if staying in zone (no excess) maybe redundant.
    - For no threats, don't call evasion; nav used.
  - Candidate heading choices: 16 directions. But continuous steering could choose a direction between; 22.5° resolution fine. Also include navHeading if different maybe for continuity. We can include current forward heading angle (me.angle) as candidate? 16 includes approximate. For nav safety compare.
  - Previous evade heading hold: evaluate best; if `memory.evadeHeading` defined and `tick < memory.evadeUntil`, evaluate its best mode; if its score >= bestScore - 3, keep to prevent jitter. We already have scores per heading; store best per heading including both modes. Good.
  - Evasion trigger: compute nav simulation safety score/clearance. If navClear < 34 (bullet passes within 34 px of predicted nav path) OR current static threat (bullet within 28px at any t<0.5) → consider evade. Also if nav path predicted gets hit by bullet (clear < 24). If best candidate score/clear significantly better than nav (bestClear > navClear + 6 or navClear < 24 and bestClear>navClear), evade. We need compare using score including zone; but nav score maybe lower due to wall? nav is actual command; if blocked then stuck handler. Compare minClear primarily:
    - If `navClear < 36` and `bestClear > navClear + 5`, evade. Or `navClear < 24` and `bestClear > navClear + 1`.
    - If multiple bullets and max possible clear low, choose best.
  - When evading, set desired heading = best heading, mode forward or reverse, moveMag = 1, turn = clamp(diff*3.2). Store evadeUntil = tick+4 maybe; but recompute each frame if bullets present; can hold 2 frames? Recomputing every frame with continuity bonus better.
    - Post-decision we still need avoid wall if candidate was blocked? best has non-blocked ideally.
    - Apply `move = sign * 1`, `turn = clamp(angle diff to chassis target)*3.2`.
  - One subtlety: The simulation assumes we command movement along chosen heading immediately. If we choose forward/reverse mode, our command matches: chassis target = heading (forward) or heading+π (reverse), move=sign*1, turn=clamp(diff*3.2). Yes.
  - Actual game physics may update position before/after rotation; approximation okay.
  - If `evade` and distance to zone boundary; candidate score handles.
  - During evasions in final circle, candidate paths at full speed may all leave zone; zone penalty might favor turning circles; simulation with turn lag models circles, good! Nice.

  - Need make sure we don't evade into a wall or out of zone for a far bullet that can't actually hit due to wall. Bullet trace stops at walls, so no phantom threats. Great.

- Baseline nav heading safety simulation:
  Need simulate nav command for 0.85s under current `navDesired` using forward-only and speed schedule. Our nav controller command (non-evade) is:
    ```
    diff = norm(desired - me.angle)
    turn = clamp(diff*3.2)
    let mag;
    if (abs(diff) < 0.25) mag=1; else if (abs(diff)<0.8) mag=0.7; else mag=0.35;
    ```
    (if distT small maybe still 0.4? no stopping)
  Simulate with sign=+1 and mag schedule each step (diff changes as θ turns). Terrain factor per step. If predicted blocked, stop/freeze.
  For baseline, clear computed against bullets. If navClear low:
     Candidates all 16x2 modes full speed. We should include non-evade nav itself? If best candidate is much like nav at lower speed? Not in candidates. Evading with full speed maybe worse? We compare clear. If no candidate beats nav, don't evade. Good.
  - But trigger based on full nav clear might trigger for a bullet that would be avoided by our normal turning path? Simulation of nav includes turning toward desired node, so accurate.
  - If no active bullets, no evade. Build threats each frame regardless for danger map/path; okay.

- Aiming while evading: aim independent.

Let's think of final zone behavior: zr shrinks to 55 at ~61s and stays. At center, if our evasion candidates full speed simulate circular paths that exit zone radius 55 (tank radius 18, center must stay within 37 of center to be inside; tank center outside zone radius 55 triggers damage? "车心出圈后" yes center outside 55, not radius minus tank. So center can be anywhere within 55; tank body can stick out. So zone margin should be maybe 6px from boundary, not 14! I mistakenly used tank radius margin. The rule: "车心出圈后每帧持续扣血" so only center. So safe radius = zr - margin (say 8 or dynamic min(50, zr*0.35)). In old safeR large margin to stay inside as it shrinks; good. For evasion zone penalty use `zr - 4` not zr - 14. At final 55, moving 85px from center exits; but circle of radius 55, any heading from near boundary exits; simulation turning in circle radius 27 can stay inside if speed full? A full-speed circle with turn=1 has radius 27.6px, fits inside 55! Simulation model with turn rate 3.8 and speed 105 gives circle radius 27.6, so if currently at center, choosing target heading 90° off and holding turn yields circle within ~39px? Actually starting at center with yaw, after 0.85s path curves; max radius maybe ~30px, stays inside. Simulating actual command handles! Great. For full-speed forward with heading change, the car arcs, not straight line. So candidate simulation will find curved paths inside. Excellent.
  - But our dynamics update: at each step, update θ then move along new θ. Starting at center, θ rotates toward desired; if desired heading 90° away, it arcs. Radius ~27.6. Zone penalty evaluates actual arc. Good. Candidates with desired heading far from current (e.g., 90°) arc tightly inside, whereas heading aligned goes straight out. So at final circle it will favor turning, keeping inside, while also evading. Nice.
  - For nav in final circle, goal selection ring radius ~30 rotates; command turns toward next ring point, arcs inside. Good.
  - Need use tank yaw rate and turn gain matching command for simulation. If `turn = clamp(diff*3.2)`, at diff 90° (1.57), turn=1, yaw 3.8. As diff shrinks <0.3125, turn proportional. Good.

- Zone candidate safeR: Use `zr - Math.min(52, zr*0.38)` maybe. At initial 665 -> 613; at final 55 -> 55-20.9=34.1. Ring points radius 34 around center; cell centers 20/28; goal cell center check. Good. Actually if zr=55, safeR=34; path target may be cell center at radius 28 inside; good. Use margin = min(48, zr*0.36), safeR = max(0, zr - margin). At zr=55 -> 35.2. Fine.
  - Goal candidates `addCand` checks `dCz > safeR + tile*0.55` skip. cell center at 28 within 35.2+22=57; could allow outside zr if safeR small? dCz 28<55. At initial safeR 618+22, still inside zr-? up to 640 <zr 665; tank center within ring but 25 margin. During shrinking, candidate at 640 would be near boundary; safeR+cell tolerance 22 adds risk. Better require cell center distance <= zr - 6 (or safeR + 10) not safeR+22. Use `if (dCz > Math.max(safeR, zr - 18))`? At zr=55, zr-18=37, cell 28/40? Cell centers: around center, nearest is 28.28; so fine. At current zr large safeR 617, allow up to 637 (zr-28) maybe; safe. Let's define `goalMaxR = Math.min(safeR + 12, zr - 18)`, but if zr=55 then 37; cell 28 fine. If `safeR` = 35.2, max=37. Good. So use `dCz > zr - 18` skip; also for safeR ring, ensure <= safeR + tile*0.55. Good.
  - However when zone radius shrinks rapidly (10px/s), a goal near edge may become outside during travel; goal replanned every 9 frames (~0.15s, 1.5px) so updates. Fine.

- Tactical candidate positions might all be inside walls in maze/final cell; fallback center nearest walkable.
- Goal at center zx,zy: addCand may be blocked (center cell could be wall in some map? Initial pickup at center (560,360) sits at boundary of cells? x=560 is col14 boundary, y=360 row9 boundary. Center could be wall? Pickup at center implies likely empty; but maybe not in four quadrant? We'll handle nearest walkable.

- Pickups positions and cell: Some pickup may be in motion? pickups static. Use p.x,p.y. Compute reachable; if pickup inside wall? spawned on walkable.

- Path goal for pickup might be in cell center but if pickup is near wall, nearest walkable cell might differ by >12 but pickup radius 30 collects. Good. Path smoothing to exact p.x,p.y with circleClear radius 17 might fail if pickup lies near wall (within 17px), since target center near wall blocked by circle check! In old findPath, target cell snapped to walkable cell center if blocked, then appended exact tx,ty and smoothing checks `segClear(..., clearR, 0)` with clearR=17.5; if pickup 10px from wall, the final segment to exact pickup might fail and smoothing might stop at earlier cell center. Then bot goes to cell center, maybe within 30 of pickup? cell center up to 28px away; pickup radius 30 (18+12), so perhaps collects. But not guaranteed. Better for pickup goal, terminate path at a reachable point near pickup not requiring exact close to wall: if pickup is within 30 of tank center automatically; so aim at pickup cell center (or a point 20px from pickup). We can set path target cell center for all goals? Path ends at exact goal if freed; for pickups, when smoothing check fail, we can just use raw path ending at cell center; pickup may be within 30. We can also use path finding to pickup's cell center not exact, then steering target with final approach? Simpler: in `findPath`, if tx,ty is blocked or line final not; raw path includes cell center of target. Our steering target picks last path node; if path last is cell center, distance to pickup maybe < 29. Good. The old appended exact tx,ty and smoothing would maybe ignore. We can choose target: for pickup, set goal.x/y = pickup.x/y, but when generating raw path use cell center and optional exact; steering stops when within pickup. Because pickup trigger 30px, we don't need exact. We can set goal target to cell center? Pickup position could sit near cell center most. Let's store `goal.pickup=true`; findPath target exact but if final `segClear` fails smoothing, it doesn't include exact. We can rely on cell center. Let's adjust path target selection: if final path point within 34px of me → collected; else steer. Also if pet pickup and distance me→pickup <30, it should collect next frame. If path stops at cell center 28px away, pickup triggers automatically. Good. For goals near wall with center cell 28px away, triggers exactly at threshold; buoy. Could aim slightly toward pickup when near to ensure. We can add final approach: if goal kind pickup and distance to pickup <45 and straight line with tank radius maybe blocked; we can steer directly to pickup center with no tank-radius check? Collision could trap at wall; but pickup at least 18? Hmm pickups may be at 220,360 etc 20px from boundaries? left boundary x=0, pickup x=220 fine. In maps pickups maybe in open. Fine. We can ignore.
  - `findPath` target snapping: if target cell blocked, nearestWalkableCell and set tx,ty cell center. For pickup, target cell should be walkable. If pickup within a wall due to coordinate boundary? center on grid line; floor gives right/down cell maybe blocked even if open on left/up. Use nearest walkable if blocked; but exact pickup might still be reachable from adjacent cell within 30. Good.
  - Path smoothing should end at cell center; then optional exact point only if clear. For pickup we might skip appending exact if near wall. We'll implement: after raw cell centers, if last point to tx,ty distance >3, check `segClear(last.x,last.y,tx,ty,2.5)` for bullet? For tank movement, we need circleClear. For pickup exact, if circleClear fails, leave at cell center. For tactical goal, tx,ty are cell centers anyway. So we can simply not append exact for pickup unless circleClear with radius tankR-3 succeeds. Since auto-pickup radius 30, cell center should be okay.
    - In old findPath appends exact tx,ty even if final cell center and target exact; for tactical goals exact is cell center. For pickup exact is p.x,p.y; smoothing clearR test might fail and then path includes previous cell center only. Steering target stops there; if within 30, collected. If 32 away, bot reaches cell center and may stand. We can handle arrival: if goal pickup and within 40 of pickup but path end, force a direct move toward pickup? At 40px, one cell center away; actual tank can approach to 30. We can set steering desired heading directly toward pickup when within 50 and no wall issue; or adjust path target. Let's add: if goal.kind==='pickup', and dist(me,goal) < 48, use target = goal (direct) regardless path, but if circleBlocked ahead? Movement collision will prevent. With pickup radius 30, from 48 moving 18px toward it triggers. If a wall separates, pickup wouldn't be in adjacent open area? Could be pickup on other side of wall at 35px; direct would grind wall. Danger. Better compute if bulletClear? Tank circle check along to within 30; use `segClear(me.x,me.y,p.x,p.y, tankR-4, ...)`? If not clear, no. Let's not overdo; pickups not spawned inside walls, cell center likely within 28 so auto pickup.

- Danger map marking: Use traced bullet points for each bullet. For each point cell, add weight maybe 5 (decay with time). A* cell hazard adds danger[idx]. Avoid bullet lanes. But path may need to cross; still allowed. Weight 3-5 relative to terrain cost ~1 per cell (40px). A bullet lane cell penalty should be moderate: e.g., 3 for near-future, 1 for later. Marking 0.06s points 14 points; maybe duplicate cells. Old added 4.5*(1-k/15) to each cell over 12 steps and then tactical scores; A* adds hazard. Let's create `danger` Float32Array(504) each frame; for each hostile bullet trace 0.8s; for k=1..N if point alive and cell walkable: `danger[idx] += (3.2 * (1 - k/N))` maybe. Plus enemy sight lines? No.
  - Also mark static threat around enemies? A* hazard includes enemy proximity cells <46 with penalty.
  - Because danger computed every frame but plan only every 9 frames, plan uses current danger; fine.
  - Danger for tactical candidate uses danger[idx]*0.2. Note danger accumulates per bullet across 16 time steps; a lane with one bullet ~ up to 20. In A* adding 20 is huge (would avoid entire lane). Need scale: if we add 0.6 per point * 16 = 9.6 per lane cell; still large. Old added 4.5 at first step, decay to ~0.4, sum ~30 on cell if bullet loops? Actually each k moves 10.8px so same cell 3-4 times, sum maybe 10. A* used danger directly; moderate. Let's think: A* path cost per cell ~1; enemy hazard up to maybe 1; bullet lane +9 would strongly detour. That's okay; bullet lane is dangerous. But danger lanes move each frame; replanning causes path jitter. Use moderate: add 0.8*(1-k/N)*dt? At 16 steps, ~6 per bullet crossing a cell. With multiple bullets, huge. Maybe cap danger per cell at 8 using min? We'll accumulate and then cap at 6 during A*/tactical. Danger map in tactical `Math.min(danger[idx], 10)*0.3`. Let's define danger add 1.2*(1-k/N) per sample (16 samples -> max ~9 if same bullet sits? It moves 18px per sample, cell 40, ~2-3 samples per cell, total ~2-3 per bullet). Multiple bullets overlapping could 10. Cap at 8 for path. Good. That's reasonable.
  - Static enemy hazard in A*: add if cell center within 46px of enemy `(46-d)*0.08` maybe max 3.7; plus if within 90? Old only <46 *0.06. Keep similar but maybe 55px to avoid collision. Range 55, max 3.3. Since 13 enemies, lots. Paths detour slightly.

- Enemy aim threat: In danger map, should we mark cells in enemy firing lines (line of sight) as dangerous even before bullets fired? This could help avoid exposure. For path planning, expensive to raycast each enemy for every cell. Tactical score already exposure. We can add in path hazard: for cells within line of sight of enemies? Could compute bullet lanes from each enemy along turret angle, since they are likely to fire that way. For each enemy, ray along its turretAngle until wall (up to 500px) and mark danger cells with weight 3. That predicts where they are aiming! Very useful. Enemy turret angle tells where they aim; bullets fire along it. We should incorporate:
  - In per-frame danger map, after tracing live bullets, for each enemy, trace a ray along their turretAngle to first wall (max 600px), and mark cells along it with maybe 1.5 near enemy, 1.0. But turret may rotate; still predictive. Also if enemy's turret is aimed at me, we should evade even before bullet? Aims can rotate 6.5 rad/s. If threat and cooldown nearly ready, our movement should avoid line. Our tactical position avoids LOS; evasion responds to actual bullets. Add predictive threat lines to evade? Could be useful early in open field: if 3 enemies aim at me and are about to fire, preemptively move perpendicular. We can treat each enemy "aim line" as a virtual bullet with speed 360 starting at enemy position if cooldown ready soon? But their bullets lead moving targets, not aim at current pos. Still line direction approximates. We could simulate virtual bullet from enemy along turret angle and add to threat list (maybe weaker) to encourage moving out of crosshairs. This could reduce damage!
  - Let's consider: In death logs, enemies fire with lead; bot moving predictably (retreat straight) got hit. If enemies' turrets are aimed at me, moving unpredictable/perp is good. If we detect enemy turret aligned to me within e.g. 0.25 rad and cooldown <0.2s, add virtual bullet at enemy position with velocity 360 along turretAngle. This effectively tells evasion to dodge the line. But angle tolerance 0.25 rad at 200px = 50px, so could trigger unnecessary dodges. That's okay; dodging when aimed at is good. Filter by distance <450. Add virtual threat only for enemy threat line if their turret is close to me AND cooldown ready soon. However bullet will be aimed with lead at my current velocity, not at me; but if cooldown <=0, they may fire next frame. We can't know lead. Use virtual bullet along current turret angle; dodging it keeps us safe from no-lead but lead still might hit? Moving unpredictably helps. Let's include as low-priority "threat": points at times, but candidate scoring min distance to it would treat like real bullet. Could cause over-dodging. Maybe keep only actual bullets for evasion; tactical exposure handles aim lines.
  - Mark enemy aim rays in danger map for path planning and tactical scoring: compute a few cells along ray. This avoids standing in crosshairs. Let's do it lightly: for each enemy, ray from enemy position along `turretAngle` for 9 cells (360px) stepping 20px, if not blocked, add danger 0.8*(1-d/360). Also maybe enemy lines are only 1 cell wide; path cells center. Fine.
  - This adds cost but small.

- Enemy turret aim direction: e.turretAngle may be undefined; use e.angle.

- Tactical scoring exposure: Could use precomputed enemy aim rays? Maybe simply LOS penalty. We'll implement explicit penalty:
  ```
  let losCount=0, losClose=0;
  for enemies within 450:
     d=...
     if (d<230) closePen...
     if (d<450 && bulletClear(px,py,e.x,e.y,0)) {
        losCount++;
        if (d<260) losPen += (260-d)*0.015; // max 3.9
        // if enemy turret points near candidate, extra
        const aTo = atan2(e.y-py? wait from e to candidate) = atan2(py-e.y, px-e.x);
        if (abs(norm(eTurret - aTo)) < 0.25) aimedAt++;
     }
  ```
  - Candidate position exposure to enemy arm: if enemy aims at candidate, that's dangerous. But enemy is currently aiming somewhere else; our candidate could be out of crosshairs. Penalizing LOS to enemies enough. Could reward positions outside current enemy aim directions. Add `aimedAt` penalty *2.0. Good.
  - In open map, `bulletClear` runs often: 64 candidates * enemies up to 12 * sample ~length/6 = 64*12*30 = 23k point checks per plan (9 frames), fine.
  - `near` = nearest enemy distance.
  - Penalize proximity:
    ```
    if (near < 170) sc -= (170-near)*0.25; // at 50 -> -30
    else if (near < 260) sc -= (260-near)*0.08;
    else if (near > 260) sc += Math.min(6,(near-260)*0.02); // reward space, cap
    ```
  - Rewards LOS count? We don't need; we have bank shots; but to get kills, we need ability to hit. If hidden from all enemies, we can still bank or path might keep us passive. We want one target at mid distance. Add:
    ```
    if (losCount === 1) sc += 2.5;
    else if (losCount === 2) sc += 0.5;
    else if (losCount > 2) sc -= (losCount-2)*2.5;
    if (losCount === 0) sc += 1.0;
    ```
    This prefers exactly one visible enemy (duel) or none (safe), penalizes 3+.
  - But bulletClear from candidate to enemy doesn't check if candidate center inside wall (we skip blocked candidate); fine.
  - Enemy count 12; many far >450 ignored for LOS. Bullets can reach farther than 450 (life 5s, range 1800); distant enemies can still shoot us. Need consider LOS up to 600? Range effectively limited by bullets hitting walls; in open map all see all across 1000px. Enemy accuracy at long range is high with lead, but travel time 3s means easy to dodge. Close/mid range is most dangerous. Use 420 for LOS exposure; 400px bullet flight 1.1s, dodgeable. Fine.
  - Could include enemy `threat` or `rapid` / `cooldown`: enemies with rapid are more dangerous; not needed.
  - Avoid crowd: count enemies within 180; penalize each. The nearest penalty covers one; multiple at moderate distance still dangerous. Add `crowdPen = sum over enemies < 240 of (240-d)*0.06`; near penalty separate.
  - Cover/mobility: count open directions at 38px:
    ```
    open=0; for 8 dirs if !circleBlocked(px+cos*38, py+sin*38, 16) open++;
    if (open < 3) sc -= (3-open)*4; // dead-end dangerous
    else sc += Math.min(open,6)*0.15;
    ```
    Reward not-in-corner.
  - Wall hugging? `open` handles.
  - Terrain: if candidate cell mud, -1.5; boost +1.0.
  - Zone: ring inside safeR; center yes. Maybe also prefer moving toward zone center as it shrinks: ring fractions use safeR. Good.
  - Distance from me: `-dSelf*0.005`; close candidate cheaper to reach. Plus arrival penalties `if dSelf<45 sc -= 6; if dSelf<22 sc -= 8;` so we don't stall. Sticky prev goal `+2.5` if within 70 and not too close. 
  - Pickups near candidate: maybe bonus `+` if a pickup within 100, but pickup planner picks if valuable. Unnecessary.
  - Enemy-free ring? good.
  - Determinism: candidate offset should not rotate randomly; use fixed angles. Add angles every 22.5° = 16 angles * 3 radii = 48 candidates. Also add cell centers on ring? Ring points may not fall within clear cells but addCand snaps to cell center: map target `(x,y)` to `c=floor(x/tile), r=floor(y/tile)` and use that cell center. This quantizes ring; different angles may map to same cell, `seen[idx]` avoids duplicates. However snapping to cell containing point may land on the other side of a wall from intended radial direction; still within zone. Fine. We could also sample cells within zone directly: for every walkable cell with center within safeR, score; 504 cells max; but tacticalScore with LOS for 504*12 rays = expensive (504*12*30=181k point checks every 9 frames ~20k/frame; maybe okay but could be 2ms). Ring 48 candidates enough. In small zone, only 4 cells, seen dedups. Also add 8 cells adjacent around me? Ring covers.
  - Radii fractions: `[0.35, 0.62, 0.85]` times safeR? At initial safeR 617, outer ring 524 from center, leaving 142 to actual zone boundary; good. At final safeR 35, rings 12,22,30; cells centers 20 or 28; adds. Maybe use `[0.45,0.72,0.96]` so outer 590 early, 33.8 final. `safeR` already margin. Use [0.4,0.68,0.92]. In final zone radius 55, safeR 35, outer 32.2. Good. Old used 0.28/0.52/0.78. Let's include 4 radii [0.35, 0.58, 0.78, 0.94].
  - In early game, maybe safer at outer ring; in late, inner? The scoring decides. Could add radial penalty for being too close to boundary? Rings all inside safeR. Fine.
  - `memory.candOffset` rotation: not needed; maybe rotate by tick*0.01 to explore? Fixed 16 angles gives cell centers. Not rotating avoids dithering.

- Sticky goal: store memory.goal = {x,y,kind,ptype}. At next plan, `prevTac` if kind tactical. Bonus if within 60: +2.5. For pickup, bonus for same pickup maybe +3. Paths may change if enemy danger; okay.
- If goal pickup disappears (collected/other took), plan picks new; path still goes old location until next plan (9 frames =0.15s). Could detect in plan every frame? We call plan every maybe 8/9; okay. Also if goal is pickup and no pickup near that point within 35, force replan immediately. We can detect each frame cheaply: iterate pickups? We can simply replan every 8; fine.
- Path replanning triggers only every 9 frames; danger changes every frame causing path outdated a bit, okay. Evasion separate.

- Max tick / scenario: We can ignore.

- Return `say`? Not required for controller? Response says return {move,turn,aimAngle,fire,say} and say optional. Old bot didn't include say. We can omit or include? It's optional. We'll omit to keep code simple. Note "车载无线电 say 会飘在炮塔上" maybe engine supports say from bot, but not requested to implement? Could include occasional tactical lines? Not necessary. The "赛后发言" is separate response section. Return object with move turn aimAngle fire. Fine.

Now let's examine whether we should include some error handling. We must ensure no crashes if missing fields. Use defaults. Runtime errors would kill performance. Be careful with typed arrays sizes and indexes.

Let's write code mentally.

Pseudo:

```
function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return {move:0,turn:0,aimAngle:0,fire:false};

  const arena = state.arena || {};
  const W = arena.width || 1120, H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W/tile);
  const rows = arena.rows || Math.round(H/tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;
  const rules = state.rules || {};
  const consts = state.constants || {};
  const dt = state.dt || consts.dt || 1/60;
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const turretRate = consts.turretTurnRate || 6.5;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 1;
  const zone = state.zone || {};
  const zx = zone.x !== undefined ? zone.x : W/2;
  const zy = zone.y !== undefined ? zone.y : H/2;
  const zr = Math.max(1, zone.radius !== undefined ? zone.radius : Math.hypot(W,H));
  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;
  
  // arrays
  const blocked = new Uint8Array(n);
  const tileType = new Uint8Array(n);
  const terrain = new Float32Array(n);
  for (...) { ... }
```
For blocked cell: tile type stored raw. Bricks with durability 0 are unblocked and treat as empty terrain. If T_BRICK with dur >0 blocked; if dur undefined treat blocked; durability might be object? spec `durability 同坐标给出砖墙实时剩余耐久`, likely 2D array. Could maybe be array of numbers/flat; use `(dur[r] && dur[r][c] !== undefined) ? dur[r][c] : (Array.isArray(dur) ? ... )`. Old code uses dur[r][c]. Follow.
Steel blocked regardless durability. Bricks blocked if durability >0. Need if durability might be number 0; use `dVal = dur && dur[r] ? dur[r][c] : undefined`. Good.
Set terrain cost:
```
if blocked -> 99;
else if type===T_MUD -> 1/mudScale
else if type===T_BOOST -> 1/boostScale
else 1
```
When cell is brick with durability 0 -> empty, terrain 1.

Helpers use current arrays:
`cellBlocked(c,r)` checks boundaries outside => true? For pointBlocked. `pointBlocked(px,py)` true if outside or blocked. `circleBlocked(px,py,rad)` true if outside (strict? if px-rad<0 ...) or intersects blocked. Note actual arena boundaries bounce/stop; circleBlocked treats outside blocked. Good.
`segClear(x1,y1,x2,y2,rad,skipEnd)` as old. For bullet clear rad=2 maybe; for tank radius=17. Need not allocate. Fine.
`terrainAt(x,y)` returns 1 or 1/mudScale or 1/boostScale or 0 if blocked. Actually speed factor for mud/boost. Define `speedScaleAt(x,y)`: if out/blocked maybe 0; cell type -> mudScale / boostScale /1.

Rules version:
```
const rv = state.rulesVersion !== undefined ? state.rulesVersion : (rules.rulesVersion || 0);
if (memory.rulesVersion !== undefined && memory.rulesVersion !== rv) {
  memory.path = null; memory.goal = null; memory.planTick = -999; memory.faces = null; memory.forceReplan=true; memory.rulesVersion=rv;
  memory.targetId=null; memory.evadeHeading=null; memory.unstuckUntil=0; ...
}
memory.rulesVersion=rv;
```
Memory cleared each match. Good.

Bullet threat traces:
We need build `threats` before planning, for danger and evasion. Use grid arrays. Function `traceBullet(b, T, step)` uses blocked arrays. Let's code carefully.

```
function makeBulletTrace(b) {
  const N = 17, stp = 0.05;
  const vx0 = b.vx || 0, vy0 = b.vy || 0;
  if (vx0*vx0 + vy0*vy0 < 100) return null;
  let x = b.x, y = b.y, vx = vx0, vy = vy0;
  let bouncesLeft = maxBounces - (b.bounces || 0);
  if (b.maxBounces !== undefined) bouncesLeft = b.maxBounces - (b.bounces||0);
  let alive = true;
  const pts = new Array(N+1);
  pts[0] = {x:x, y:y, alive:true};
  for (let i=1; i<=N; i++) {
    if (!alive) { pts[i]=null; continue; }
    let nx = x + vx*stp, ny = y + vy*stp;
    let hitX=false, hitY=false, absorb=false;
    if (nx < 0 || nx >= W) hitX = true;
    else {
      const c = Math.floor(nx/tile), r = Math.floor(y/tile);
      if (c<0||c>=cols||r<0||r>=rows) hitX=true;
      else if (blocked[r*cols+c]) {
        if (tileType[r*cols+c] === T_BRICK) absorb=true;
        hitX=true;
      }
    }
    if (ny < 0 || ny >= H) hitY = true;
    else {
      const c = Math.floor(x/tile), r = Math.floor(ny/tile);
      if (c<0||c>=cols||r<0||r>=rows) hitY=true;
      else if (blocked[r*cols+c]) {
        if (tileType[r*cols+c] === T_BRICK) absorb=true;
        hitY=true;
      }
    }
    // Also check diagonal cell if both x and y change and neither hit? Bullet radius, ignore.
    if (absorb) {
      alive = false;
      pts[i] = {x:x, y:y, alive:false, hitBrick:true}; // bullet dies before entering; maybe record wall point
      continue;
    }
    if (hitX || hitY) {
      if (bouncesLeft > 0) {
        if (hitX) vx = -vx;
        if (hitY) vy = -vy;
        bouncesLeft -= 1;
        // remain at x,y for this step? Next step moves with new velocity. Could simulate partial, negligible.
        pts[i] = {x:x, y:y, alive:true, bounce:true};
        continue;
      } else {
        alive = false;
        pts[i] = {x:x, y:y, alive:false};
        continue;
      }
    }
    x = nx; y = ny;
    pts[i] = {x:x, y:y, alive:true};
  }
  return { pts: pts, b: b, N:N, step:stp, minStatic:0 };
}
```
Wait if bullet hits brick and is absorbed, real bullet stops at wall (not at previous point). Our recorded previous point maybe 18px before wall (step 18px) because step 0.05*360=18px. Still okay; threat doesn't continue behind wall. Good. For steel hit, we reflect and keep x=old (up to 18px before wall), next step travels reflected; path offset max 18px from actual bounce. For evasion clearance margin maybe 30; offset 18px could matter. Use smaller step 0.04s =14.4px with N=21 for 0.84s; 21 points. Offset <=14.4. Better. Use step 0.04, N=21. Simulation tank step also 0.04. Fine. Performance: 21* bullets.
   - For boundary hit with bouncesLeft, bullet could hit wall at nx=W-2 etc; keeping old x and reflecting is okay. We might want snap to boundary to reduce error:
     ```
     if (hitX && !hitY) { ... x = clamp? } 
     ```
     not necessary; error <14.
   - At corners both hitX & hitY could reflect; if bouncesLeft 1 decremented once. Fine.
   - If bullet starts inside a blocked cell? shouldn't.
   - Note bullet might pass through thin wall corner diagonally if x and y checked separately but diagonal cell not; use cell of nx,ny as well. Add:
     ```
     if (!hitX && !hitY) {
       c=floor(nx/tile), r=floor(ny/tile);
       if blocked and tileType brick -> absorb; else { hitX=true; hitY=true; }
     }
     ```
     But if nx,ny cell is blocked, reversing both velocity at corner is incorrect; better determine which axis enters. But rare. We can approximate reflect both, decrement once. Good.
   - Also bullet trajectories with bounces=1 currently: bouncesLeft=0, so next wall kills. Correct.

For each hostile bullet:
```
let minStatic = 999;
for pts: if pt alive, d=hypot(pt.x-me.x, pt.y-me.y); if d<minStatic...
tr.minStatic = minStatic;
```
Include all with minStatic < 170? For evasion, bullets far away don't matter over 0.84s unless our path moves toward them 88px; minStatic 170 could become 82 clear; still > threshold 36, not relevant. Include if minStatic < 110 + tankSpeed*0.84 ≈ 198? To simplify include all hostile bullets with minStatic < 220; otherwise minClear would be >? Actually if far, minClear >100; cap 70 so no effect. We can drop bullets minStatic > 150 to save. Scenario bullets maybe many; fine. Danger map should include bullets farther for planning? Path 9 frames; only next 0.8s matters; drop minStatic>260 for danger maybe. Let's keep threats with `minStatic < 200`. For danger map, process trace of all hostile bullets regardless? We already traced; use same traces but if minStatic > 200 skip marking; still might matter if moving toward but no. Plan ~0.15s; far bullets not immediate. Use <220. Good.
Wait for danger map, a bullet far from me but crossing my path later could matter; not within 0.8s if minStatic>220? It could cross path cells far from me, but I won't reach in 0.15s. fine.
- Total hostile bullets might be 50; tracing all each frame 50*21 = 1050 steps * checks okay. Memory allocations 50*21 objects per frame → GC. Could optimize by storing flat arrays, but old style allocates; 1000 objects/frame = 60k/s, okay for 4 matches. Still max 16ms. We can only trace bullets whose rough path could come within 250 of me: quick TCA using straight line? But bounces. Could still trace all bullets; bullet count likely <30. Fine. To reduce objects, store arrays `xs`, `ys`; but object arrays fine. Let's keep code manageable.
- Maybe filter bullets by distance: if distance from b to me > 360*0.84 + 200 = 502, could still bounce toward me? With one bounce travel path up to 302px in 0.84s, so if straight distance > 302+? Actually bullet path length in 0.84s = 302px. If min distance from me to bullet start > 302 + tank radius, it cannot reach me in 0.84s regardless of bounce. So skip bullets with `Math.hypot(b.x-me.x,b.y-me.y) > 302 + 20 = 322`. Good! That reduces. Use max travel = bulletSpd * 0.84 + tankSpeed*0.84; if dist > that + tankR, skip. Since our me can move 88px, bullet 302px, total 390px. Skip if dist > 390. This is safe for threat. For danger map maybe bullets passing through future path nearby also within similar. Use dist <= 400. For bullet walls, path length same. Good. Implement `if (Math.hypot(b.x-me.x, b.y-me.y) > bulletSpd*0.85 + tankSpeed*0.85 + 40) continue;`.
- For enemy aim rays, mark danger only? no tracing.

Danger map:
```
const danger = new Float32Array(n);
function addDangerAt(x,y,w) { c=floor(x/tile); ... if walkable danger[idx]+=w; }
for each trace:
  for i=1..N: pt=traces[i]; if pt&&pt.alive { addDangerAt(pt.x,pt.y, 1.4*(1-i/N)); }
for each enemy:
  // mark threat ray along turret for 0..360px
  const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
  for d=20..360 step 24:
     x=e.x+cos*d, y=e.y+sin*d; if pointBlocked break; addDangerAt(x,y, 0.5*(1-d/400));
```
Floating danger: A* may add fractional. Fine.
But danger at my current cell from live bullets might make path avoid current cell; that's okay since A* finds path around maybe impossible; cost just affects route. Need A* path from current cell even if blocked or danger high. Good.

Evasion & movement:
Let's define `simulate(desiredHeading, modeReverse, fullSpeed, steps)`? We'll define a generic function:
```
function simulateTrajectory(mode, targetChassis, magMode, N) {
  // mode: +1 forward, -1 reverse
  // targetChassis: desired chassis orientation
  let th = me.angle, x = me.x, y = me.y;
  const outX = [], outY = [];
  outX.push(x); outY.push(y);
  for (let i=1;i<=N;i++) {
    const diff = normAng(targetChassis - th);
    const turn = clamp(diff * 3.2, -1, 1);
    th += turn * turnRate * SIM_DT;
    let mag;
    if (magMode === 'full') mag = 1;
    else {
      const ad = Math.abs(diff);
      if (ad < 0.25) mag = 1; else if (ad < 0.8) mag = 0.72; else mag = 0.42;
    }
    // speed scale at current pos
    let sc = speedScaleAt(x,y);
    if (sc <= 0) sc = 1;
    const v = tankSpeed * sc * mag * mode;
    const nx = x + Math.cos(th)*v*SIM_DT;
    const ny = y + Math.sin(th)*v*SIM_DT;
    // collision: check circleBlocked at new position for tankR-3? Use circleBlocked(nx,ny,tankR-2)
    if (circleBlocked(nx, ny, tankR - 1.5)) {
      // check x-only and y-only sliding maybe; simpler freeze and mark wall
      outX.push(x); outY.push(y);
      // continue with same heading? car would turn further while stuck; freeze position, angle updates.
      wallHitAt = i (store external)
    } else {
      x = nx; y = ny; outX.push(x); outY.push(y);
    }
  }
  return {xs: outX, ys: outY, wallAt: ...};
}
```
Wait we need angle evolution continue even if blocked; simulation loop does; `x,y` frozen. Good. But need mark wallHit. Return object with `wallAt`. We can also just return arrays with `wallAt`.

Terrain speed at current cell: If position on boost, speed*1.45 =152.25 (matches snapshot); if mud 0.55 =57.75 (matches). Good. In simulation, use speedScaleAt cell. Must be careful if position at boundary; use cell. Fine.

`simulateTrajectory` for nav baseline:
- desiredHeading = navDesired
- targetChassis = navDesired (forward only), mode=+1, magMode='nav'
- Use same command as nav.
For evade candidates:
- We want full-speed mode, but if desired heading is far from current, full-speed circle radius 27 fits most maps; in tight maze, might wall. Could also evaluate 'nav' mag mode? To keep options, maybe evaluate full speed only; if wall collisions everywhere, evasion might prefer a nav-like slow turn? But our normal rule uses slow when diff large; if we choose full mag in evade always, then in tight corridors a 180 turn needs 55px diameter and hits walls. Could add mode option `magMode='full'` and `magMode='nav'` (slower turning). For each heading, simulate forward/reverse full; and maybe forward nav-mode. Too many (3*16=48 trajectories*21 steps=1000 steps + bullet checks each step*threats ~20k; fine). Then command must match chosen mag mode. Let's simplify: candidates forward/reverse with `full`, plus fallback nav-mode is always available as baseline; if no evade candidate beats nav, we don't evade. So no need. If nav unsafe and full-speed candidates all hit walls, best might still beat nav; in tight space maybe not. We'll check wall penalties. Good.
- For each heading, compute forward and reverse trajectories. But we can choose which mode to simulate based on shortest turn? Both paths could be safe differently. E.g., near wall in front, reverse may be better even if heading forward? Actually target movement direction is same, but reverse requires chassis rotate opposite, so path curves other way. Both reach same heading but different arcs. So evaluating both is valuable. 32 trajectories.
- For each trajectory, compute safety score:
  ```
  function scoreTrajectory(tr, N) {
    let minClear = 70; // cap
    let maxZoneExcess = 0;
    for i=0..N:
      px=tr.xs[i]; py=tr.ys[i];
      // zone: use center distance
      const zd = Math.hypot(px-zx, py-zy);
      if (zd > zr - 6) { const ex = zd - (zr - 6); if (ex > maxZoneExcess) maxZoneExcess = ex; }
      // wall? handled penalty
      for each threat:
        pt = threat.pts[i]; if pt && pt.alive:
          d = hypot(px-pt.x, py-pt.y); if (d<minClear) minClear=d;
    }
    let sc = minClear; // 0..70
    // stronger penalty if below collision threshold
    if (minClear < 34) sc -= (34 - minClear)*1.5; // makes it very negative for close
    if (tr.wallAt > 0) sc -= 60 - tr.wallAt*2; // early wall bad; at step 10 ~ -40
    sc -= maxZoneExcess * 7;
    if (maxZoneExcess > 0) sc -= 25;
    // small bonus for staying inside safeR? Maybe if inside zr-20 add +3
    // prefer not too close to boundary? not needed
    return {score: sc, clear: minClear, zoneExcess: maxZoneExcess, wallAt: tr.wallAt};
  }
  ```
  Wait minClear cap 70, score scale: wall penalty 60 could still be chosen if others terrible; okay. `zoneExcess` at final circle 50px *7 +25=375, so will avoid. Great. Bullet collision minClear<21: sc = 21 - 13*1.5 ≈1.5; actually `sc=21 - 19.5=1.5`; for clear 0 => -51; for clear 34 => 34; good. Wait clear 30 => 30 - 6 =24; clear 10 => 10 - 36 = -26. Good.
  - To prefer a trajectory with clearance 34 over one with 60? Both safe; we might want zone priority; scoring 34 vs 60 only 26 difference; zone penalty can tip. Fine.
  - Multiple bullets close: minClear only closest, not all. A path with two bullets at 40 vs one at 38 both similar; okay. Could sum exposure below 45 for multiple; add penalty `for each bullet min distance < 40: - (40-d)*0.5` to prefer paths avoiding multiple. Compute per-bullet min distance, min overall, and penalty for bullets passing within 45. Add:
    ```
    let expoPen = 0;
    for each threat: find minD over its points (same i positions); if minD < 45 && minD >? expoPen += (45-minD)*0.45;
    ```
    Then score = minClear - expoPen +... This encourages dodging all bullets. Implementation: For each trajectory, loop over threats, for each compute minD across N points (and simultaneously track global minClear). This loops N*threats; same as before but per-threat min. Good.
  - What about bullets that are not aiming at us, passing 40px away; expo penalty 2.25, okay.
  - cap clearance at 70; if no threats, score=70. But we only evaluate when threats exist; if no threats, return.
  - Compute `minClear` from pts including t=0; at t=0 bullet maybe close; unavoidable; all paths minClear same initial distance, fine.
  - Zone check: use `zr - 4`? We give 6px margin. If zone shrinks, fine. Outside threshold; penalty. Tank center must stay within zr. Use `zr - 5`.
  - Also should avoid entering zone if already outside? If currently outside, candidate moves inward; zone excess lowers score, so path toward center favored. Good.
  - Wall collision simulation: Using `circleBlocked` at tankR-1.5; but actual tank can touch walls and still move. If candidate grazes wall, mark wallAt; maybe too conservative. Use tankR-3 (15) for simulation to not over-penalize; but in game tank radius 18, circleBlocked with 15 may predict passable through 4px gap that isn't; choose 16.5. Let's use tankR-2 =16.0. In corridors width 40, center path allows 20; 16 fits. For curved turns, could clip wall; path smoothing handles nav; evasion near walls should avoid anyway. Use tankR - 2.
  - Terrain speed scale at position: if point blocked (not), fine.

- Baseline nav trajectory classification:
  - We need navDesired known before evasion. We compute path first. Yes. So order:
    1. Build traces & danger.
    2. Plan if needed (uses danger & memory.faces). Plan may return path; build faces maybe only when aiming no direct? We can build faces in plan or lazily during aim. We'll build faces in plan only if needed? Aiming no direct needs faces every frame; faces static. We can build lazily function getFaces() using memory.faces; invalidate null on rulesVersion or every plan? Brick walls destroyed reduce steel faces? Steel unaffected; boundary unaffected. Bank faces only steel walls. So faces are static for match (steel never destroyed). Boundary too. We can build once on first use and cache! Great. Bricks don't participate bank shots. So `memory.faces` stays valid entire match. Rule version reset. This reduces plan cost.
    3. Determine target path node, navDesiredHeading, navDist.
    4. Compute nav trajectory baseline maybe only if threats present; if navClear < threshold, evaluate evade.
    5. Compute command move/turn.
    6. Stuck/unstick override maybe before evasion? Stuck detection from previous frame; if unstick active, should we still evade? Yes, evasion should override unstick if bullets imminent; or unstick handles wall. Order: compute stuck detection from previous pos/command; if unstick active, set base move/turn; then evasion can override if stronger? If in unstick reverse because wall, evading may be needed. We can let unstick set nav command, and then evasion compares; baseline sim for unstick command maybe not. Simpler: if unstick active and no imminent bullets, use unstick. If imminent bullets, evasion overrides. Let's compute evasion after base command; for baseline clear of base, simulate baseline with our base command (turn, move) rather than desiredHeading? We can simulate from command? Our simulate function takes desired heading and mag mode. For unstick, baseline may be reverse; can use heading = me.angle + π, mag full? Maybe not needed. Let's sequence:
       - Determine navDesired, navMagMode from steering.
       - If unstick active: override navDesired to a free heading (behind if clear) and mag full? Then evasion still considers; if no bullets, unstick executes.
       - Compute base turn/move from driveMode (nav or unstick).
       - If any threats, simulate base trajectory (using actual desired heading & mode/magMode) and candidates; if evade needed, override.
     Because unstick logic may set move=0 turn=side (rotate in place) which simulation can't easily represent; we can still allow evasion override, else execute rotate. Fine.
  - Let's define `driveTo(desiredHeading, opts)` returns `{turn, move}` and simulation. For nav:
    - forward only; `diff = norm(desired - angle)`; turn=clamp(diff*3.2); if |diff|<0.25 move=1; <0.8 move=0.7; else move=0.4 (always >0). However when target is very close (distT < 12) and path last node, still 0.4; replan penalty moves ring. For pickup, if near, collected. At exact goal not pickup, will circle/overshoot; goal selection penalizes within 45 so next plan changes; for 9 frames it may circle, okay.
    - If target behind (|diff|>2.4) and spatially impossible to U-turn in corridor? It will curve and maybe wall; path smoothing yields nodes ahead usually. If path first node is behind? A* from current cell to adjacent cell should first node ahead within 180; so desired heading not behind unless I overshot. Fine. Allow reverse only if `distT < 20 && |diff| > 2.2`? Not needed.
    - Always forward. Good, no old revMode.
  - For nav baseline simulation: targetChassis=desiredHeading, mode=+1, magMode='nav'. Our `simulateTrajectory` uses same mag thresholds (1/.72/.42) to match. Use exact same thresholds. Let's define `NAV_MAGS = [0.25,0.8]`, values .42, .72, 1.0.
  - Candidate evade full speed: magMode='full'; command move=±1, turn=clamp(diff*3.2). `simulateTrajectory` uses diff each step and turn clamp; good.
  - Terrain speed in simulation and actual: actual speed comes from engine move value; our move magnitude 1 during evasion; in mud actual speed 57.75, sim uses 0.55. Good.

  - Evasion candidate headings: 16 or 24? 16 (22.5°) fine. Including current angle? 16 may differ by up to 11.25°; creating small inefficiency. Add current forward heading (me.angle) and rear heading? Target heading current forward = continuing straight. Include `me.angle` as 17th. Since desired heading equal current gives no turning, full straight. Also include nav desired heading? If nav is safe we don't evade. During evade, candidate headings could include exact nav? Not needed. Let's include 16 + me.angle; dedupe unnecessary.
  - For each heading, evaluate forward and reverse full trajectories. Choose best score. Store heading, mode, score, clear.
  - Compare with baseline nav result. Trigger:
    ```
    const navScore = scoreTrajectory(navTr);
    let best...
    let need = navScore.clear < 34 && best.clear > navScore.clear + 4;
    if (navScore.clear < 24 && best.clear > navScore.clear + 1) need = true;
    if (navScore.wallAt && best.clear >= navScore.clear - 2 && best.score > navScore.score + 10) maybe evade to avoid wall? no, unstick/nav handles.
    ```
    Also if baseline nav trajectory already collides with bullet (clear < 21) then definitely evade if best better.
    What about navClear=40 (safe margin) but 2 bullets passing 38px and 39px; expoPen makes navScore lower; still minClear>34 so no evade. That's okay.
    Clear threshold: tank radius 18 + bullet radius 3 =21; safety margin 34 means 13px miss. Good. If all candidates cannot get >34, choose best if improves by >6 or navClear<30. Use:
    ```
    if (navScore.clear < 36) {
      if (best.score > navScore.score + 4) need = true;
    }
    ```
    But scores include zone/wall; e.g., nav heading goes straight into zone boundary? Then navScore very low; best could beat by turning. That's good—evasion-like avoidance of zone exit when bullets around, maybe. But nav path should keep in zone. Fine.
    Use `score` comparison, not only clear. If nav clear 30 (score maybe 30) and best clear 40 (score40) => evade. If nav clear 20 (score ~-1) and best clear 22 (score2) => evade; good.
    What if nav trajectory has wallAt because path steering curves too close to wall even without bullets? In normal nav we don't simulate/care. With bullets present and nav wallAt, navScore penalized; best candidate maybe evade, which also avoids wall—fine.
  - When no threats near (traces length 0), skip all simulation, use nav. If bullet traces exist but none minStatic<...? We set filter minStatic < 120 + speed*0.85 ≈ 210. If a bullet passes 200px away, minClear 200 capped 70; simulation score 70; navClear 70>36 no evade. Still computed cost; fine. We can filter traces for evasion to `minStatic < 110` maybe; but bullet could pass within 36 only if static min <= 36+ our movement 88 =124. So set threat trace retention `minStatic <= 130`. For danger map, could use bullets farther? not needed. Let's use 150 for traces used both. Wait bullet might bounce and come at our path; trajectory includes that, minStatic computed over full path. So yes include if minStatic <= 140; if trajectory min dist to current me >140, our max movement 88px can't close under 52px? 140-88=52 >36, safe. So 150 safe. Use `minStatic < 155`. This reduces.
  - If multiple bullets, trace filter works.

- Evasion hold / oscillation:
  We compute trajectories each frame; the safest heading could flicker between two adjacent headings, causing car to turn back and forth, effectively not moving. Add continuity: if memory.evadeHeading valid and tick <= memory.evadeUntil+? Actually if bullets still threatened each frame, we set evadeUntil = tick+5. We can add a score bonus +2.5 to the previous heading's best mode if we re-evaluate. Simpler: after finding best candidate, if previous (heading/mode) exists and previous score >= bestScore - 3, choose previous. We already evaluate all headings, so store scores per heading/mode. We can compute prev by re-evaluating its trajectory? Or simply add bonus to score when `abs(norm(heading - memory.evadeHeading))<0.15 && mode===memory.evadeMode`: +3 to score before comparing. That may keep stable. But if previous is still lethal, +3 won't overcome big score difference. Do that. Update memory.evadeHeading/evadeMode when we evade; clear when not. If hold? no need separate tick, just direct heading each frame; but recomputing with bonus stabilizes.
  - When we apply evasion command, we should set move=±1 full. Does full speed risk overshooting zone? candidate simulation checked zone; hold heading for one frame; next frame recalc. Good.
  - When not evading, nav command uses forward only. If the best evasive heading is reverse mode, command move=-1 and turn=clamp(diff to heading+π)*3.2. Good.

- Stuck detection and unstick:
  - We'll track `memory.prevX/Y` each frame, `memory.lastMove`, `memory.lastTurn` maybe.
  - We know actual moved `Math.hypot(me.x - memory.prevX, me.y - memory.prevY)`.
  - If `Math.abs(memory.lastMove || 0) > 0.25` and moved < 0.2 and tick > ? increment stuck; else reset. However if the bot is intentionally circling at goal, moved should >0.2. If blocked by wall, triggers. During evasion if blocked, also. Need 10 frames threshold (0.167s) to react. Maybe 8 frames. Old 17; let's use 10. But actual speed 0.4*105*dt=.7px/frame; if corner sliding, moved maybe 0.1px for few frames; triggers. Good.
  - When `(memory.stuckFrames||0) >= 10` and not already unstick: `memory.unstickUntil = tick + 26; memory.unstickStart = tick; memory.unstickSide = -(memory.unstickSide||1); memory.stuckFrames=0; memory.forceReplan=true; memory.planTick=-999;`
  - During unstick (tick < unstickUntil):
    - Determine rear clear: sample at 34px behind and maybe 18 behind; if clear, move=-0.9, turn=0 for first 12 frames. But if evasion triggered by bullets, evasion overrides maybe; need check. Our base command from unstick; simulation for evasion trigger uses what heading? If unstick base is reverse straight, baselineDesired = me.angle+π, mode reverse full? For simplicity, if unstick active:
       - If first phase and rear clear: base move=-1, turn=0; baseDesiredHeading = me.angle + π; baseMode = 'reverse'? To allow evasion, we can still simulate as desired heading me.angle+π with reverse mode? That would mean chassis target = heading+π = me.angle (current), so reverse straight. Our `simulateTrajectory` with mode=-1, targetChassis=me.angle, full mag produces reverse straight. Good.
       - Else rotate: base move=0.25, turn=side. Hard to simulate; we can skip evasion comparison against rotate? But evasion should override if needed. Could just treat unstick as nav baseline with heading = free direction? Simpler: for unstick rotate phase, set baseDesiredHeading = me.angle (forward), mode forward, mag nav? But actual move=0.25 and turn=side; baseline sim not accurate. Maybe easier: during unstick, always if danger evaluate candidates; compute baseline clearance using actual straight reverse if rear clear or forward straight if not? We'll implement unstick as actual command but for evasion we can still compare best candidate against a synthetic "stand" safety? Hmm.
       - Perhaps don't complicate: run evasion normally regardless of unstick; if no evade, execute unstick command. For baseline safety threshold, we can simulate the unstick motion approximately or always consider evasion if any bullet predicted within 30 of straight curving? Could evaluate current evasive need by computing best candidate vs a "do nothing" safety (stand still). If unstick active and best candidate score high, we could override with evade always when baseline nav safety is low. The unstick phase lasts only 0.43s; during it, bullets might come. Evasion is more important. We can compute navDesired ignoring unstick, and if evasion triggers, override unstick; otherwise apply unstick. That is reasonable: nav baseline may not match unstick path, but if bullets would hit nav path, they might not hit unstick path (e.g., reversing away). Could over-evade, but evasion is generally good. Let's use that? Or compute unstick baseline when active. Let's design cleanly:
         - Base command variables:
           - `navDesired` and `navMode` and `navMagType` computed from steering normally.
           - Default baseMove/baseTurn from driveTo.
           - If unstick active: override baseMove/turn with unstick; set `baselineSpecial=true`.
         - If threats exist and baselineSpecial: we can still simulate the actual unstick motion:
             * If rear clear phase: base simulation: desiredHeading = me.angle + π, mode=-1? Wait `simulate` takes `moveDir` and drive mode? Let's define simulation parameters more generally: `chassisTarget`, `sign`, `magMode`. For actual command: chassisTarget = current angle (turn=0), sign=-1, mag=full → reverse straight. We can simulate that directly by passing `chassisTarget=me.angle`, `sign=-1`, `magMode='full'`.
             * Rotate phase: actual move=0.25, turn=side. Could simulate `chassisTarget = me.angle + side*π`, sign=+1, magMode='constant0.25'`. `simulate` with magMode 0.25. But our simulate magMode currently 'nav'/'full'; support numeric mag maybe. We can simplify unstick phases:
                - Unstick always tries to move backward if rear clear; else rotates in place while moving forward slowly? To get out of corners, rotate without moving? Old rotates with move=0. Imagine stuck in a corner, rotating in place is safe and effective. During rotate no movement. For baseline sim, stand still (sign=0). Evasion can override. We can support sim `sign=0` or mag=0. Fine.
                - If rear clear phase reverses, set baseline sim with chassisTarget=me.angle, sign=-1, mag='full' (turn=0). If rotate phase, baseline sim standStill (x,y fixed) and compare; if evading can override.
           - For code complexity, could delay unstick only when no active threats: if threats present, let normal evasion/nav handle; unstick waits until bullets gone. But if stuck during a bullet lane, bad. However stuck only temporary; maybe okay. Simpler: detect stuck, set unstick; during unstick, if any threat near, use evasion logic vs standing still? Might be fine.
       Let's not overengineer unstick-evasion interaction. We'll compute navigation including unstick as baseline command; for evasion baseline, simulate from current state using either:
          - if unstick reverse phase: reverse straight full (`chassisTarget=me.angle`, sign=-1, mag full)
          - if unstick rotate phase: stationary (sign=0)
          - else nav.
       Then if evade chosen, override; else use base command. Good.
  - Unstick actual behavior:
    - phase 1: first 12 frames: if rear clear 34px, move=-1, turn=0; else move=0, turn=side.
    - phase 2: remaining frames: move=0, turn=side (rotate in place) until aligned with a free direction? Old turns for 16 frames at full yaw 1.0 → rotates 60.8° (3.8*16/60=1.01 rad), enough to free. If still blocked, stuck repeats. Maybe better find nearest free heading and turn toward it; move slowly forward once free. Implement more intelligent unstick:
       - On trigger, compute free headings among 16 using circle probe at 34px; choose one requiring least turn from current heading (or behind) that is clear; store `unstickTarget = angle`; then during unstick, drive toward it: turn=clamp(diff*3.2); move= |diff|<0.4 ? 0.8 : 0.15? But if rotate moving forward might re-stick; set move=0 until |diff|<0.35 then move=0.8 to leave. That's clean. Also if rear free and target behind, reverse directly. We can implement:
         ```
         if (stuck) {
            // pick best free heading among 8 dirs, prefer near current or rear, prefer target direction
            find angle a among 8/16 with circleBlocked me+dir*45 rad16 false; choose min angular cost to current/rear
            memory.unstickHeading = a; memory.unstickUntil = tick+30; memory.unstickReverse = ...?
         }
         during unstick:
            target = memory.unstickHeading;
            // choose forward or reverse whichever diff smaller
            // turn toward chassis target, move magnitude .8 only when aligned else .15? If turning while moving forward might hit wall; since rear/front? We can stand rotate if blocked? Unstick heading probe path clear at 45px, so moving toward it while turning should be okay maybe. But if current forward points at wall, moving forward before aligned can hurt. Use move=0 while turning if immediate forward blocked; else move=0.3.
         ```
         This is more deterministic. However old simple reverse-then-turn worked with stuck ratio 0.09%; not critical. We can keep simple yet effective:
         - On stuck trigger: set `unstickUntil=tick+28`, `unstickSide = (me.angle diff to path >0 ? -1 : 1)`? Actually turn toward more open side. Choose free direction among 16 minimizing |diff from current| (with reverse allowed) using probes at 36px and 60px; store `unstickHeading`, `unstickMode` (forward/reverse). Then during unstick:
           - If mode forward: chassisTarget = unstickHeading, sign=+1; else chassisTarget=unstickHeading+π, sign=-1.
           - diff=norm(chassisTarget-me.angle); turn=clamp(diff*3.2, -1,1);
           - if |diff| < 0.45: move=sign*0.9 else move=sign*0.25 if immediate movement direction free? Hmm if reversing, immediate rear along current angle might be free? We picked unstickHeading maybe diagonal. Safer: if |diff|>0.45, move=0 (rotate in place) for first; once aligned move 1. That's only 0.2-0.5s stop; okay in unstick. Rotating in place is safe from wall. Use move=0 while turning, then 1 when aligned. This differs from sim baseline standing still; fine.
           - After 28 frames, normal nav; if still stuck repeat with new heading.
         - This avoids confusion with reverse old. For baseline simulation during unstick, use standStill; evasion compares against standing still (safe because it doesn't move into bullets, though if in bullet path it will evade). Good enough. If no bullets, unstick executes.
       - Candidate unstick heading selection: test 16 headings, score = angleCost (min turn forward/rear) + (blocked? huge). We want direction away from wall, maybe toward path goal? Could use goal direction as tiebreak: angular distance to navDesired minus 0.5. We want to actually leave. We can choose free direction with minimal turn; all free directions may be away from wall. Since tank stuck moving toward path, the free directions are sides/back. Choose one with smallest turn cost and good clearance 60px. We can probe 28, 48, 70px; require all clear? Use 36 and 64 with radius tankR-3. Choose first free. If none free at 36 due corner? At least along an open side. Fallback rotate side.
       - For unstick trigger detection: actual moved <0.25 for 10 frames when last commanded magnitude >0.3. During rotation in place, move=0 so not counted. Good.
       - Store unstickHeading and mode.
  - Note when we command movement toward target while turning nav, actual movement can be small during tight turn; stuck detection might false trigger if we rotate slowly at 0.4. But move path clearance. If |lastMove|>0.3 and moved<0.25 for 10 frames, likely actually blocked or in tight circle? Speed 42px/s gives moved 0.7px/frame, so not. Good.
  - During evasion full speed may be blocked by wall if candidate wall penalty chose it? Candidate avoids; but if all blocked, stuck detection. Fine.

- Path planning functions details:
  Let's port old A* with modifications. Need be careful with typed arrays and heap. Since we can't test, re-check heap implementation correctness.

Old heap code:
```
const heapI=[], heapF=[];
function hpush(idx, fv) {
  let i = heapI.length;
  heapI.push(idx); heapF.push(fv);
  while(i>0) { p=(i-1)>>1; if (heapF[p] <= fv) break; heapI[i]=heapI[p]; heapF[i]=heapF[p]; i=p; }
  heapI[i]=idx; heapF[i]=fv;
}
```
Wait after push, heapI has new element at index len; then loop moves parents down; finally assigns. This is correct, though heapI[i] assignments while heapF has fv. Fine.
```
function hpop() {
  const top=heapI[0];
  const li=heapI.pop(); const lf=heapF.pop();
  const len=heapI.length;
  if (len>0) {
    let i=0;
    while(true) {
      const l=i*2+1; if(l>=len) break;
      const r=l+1; let m=l;
      if(r<len && heapF[r] < heapF[l]) m=r;
      if(heapF[m] >= lf) break;
      heapI[i]=heapI[m]; heapF[i]=heapF[m]; i=m;
    }
    heapI[i]=li; heapF[i]=lf;
  }
  return top;
}
```
Correct.
A*:
- start cell `sc,sr` from me coordinates. If blocked, nearest walkable.
- goal cell from tx,ty. If blocked, nearest walkable.
- If same cell: route target should be exact goal if reachable. Return array with goal.x,y if not too close? For nav, we want target exact; but if target is in blocked cell snapped to cell center. We'll construct out = [{x:(sc+0.5)*tile, y:(sr+0.5)*tile}]; if goal was not blocked and tx,ty distinct, append {x:tx,y:ty}; else maybe append snapped center. For pickup exact point, if same cell, direct to pickup position (even if near wall) might risk; auto pickup radius 30; if pickup in same cell as me, it's already within? cell diagonal distance up to 56; pickup radius 30; maybe need move. Appending exact p.x,p.y is okay within same cell, no wall between; if p near cell edge maybe. Fine. For goal cell blocked, we snap to nearby walkable cell center; set tx,ty to that center.
- `tx,ty` adjust when goal cell blocked. Need return metadata adjusted? Not necessary for path; steering uses path target. Goal stored memory.goal remains original pickup position; arrival detection uses me vs goal. If path snapped due goal blocked, path ends at neighbor cell center; pickup within 30? maybe. Fine.
- A* hazard array: compute once per findPath, not per plan? findPath called once per plan. `findPath` creates hazard Float32Array(n) each call; fine. Could compute hazard in plan and pass; one call. We'll compute inside.
  ```
  function cellHazard(cx,cy,idx) {
    let h = 0;
    const zx...; const dc=...
    if (dc > safeR) h += (dc - safeR)*0.12 +0.3; // soft
    if (dc > zr - 4) h += 14 + (dc - zr)*0.8;
    h += Math.min(danger[idx], 8) * 0.9;
    for each enemy:
       d=...
       if (d < 58) h += (58-d)*0.07; // up to 4
       // maybe if enemy aims at cell? skip
    if (tileType[idx]===T_MUD) h += 1.5; // path step cost already terrain; extra? terrain cost 1.82 already. Could double penalty; no extra or small.
    if (tileType[idx]===T_BOOST) h -= 0.1? cost terrain .69 already; good.
    return h;
  }
  ```
  Terrain cost per cell: 1 for empty, 1/0.55=1.818 for mud (cost per same distance; because crossing mud slower; actually path cost should be time = distance/speed factor, so cost = 1/(speedScale) = 1/0.55=1.818 yes), boost cost=1/1.45=0.69. Good.
  For diagonal? 4-neighbor no diagonal; A* explores more but grid small. A* heuristic `0.69` per cell (boost speed cost) to be admissible. Good.
  - Danger cells with bullets: add to step cost of entering cell. `hazard[ni]`.
  - Enemy proximity: we loop enemies for each walkable cell (504*12) per path plan; ~6000, fine.
  - Zone penalty? Goal inside zone; but path may shortcut outside? A* hazard for cells outside `zr-4` penalizes heavily, so won't leave zone unless needed. Good. Hazard outside safeR small; but path can go outside safeR? "safeR" is chosen margin; we don't need avoid all safeR, just boundary. But path crossing toward center; fine. Use `if dc > zr-10 h += 8`. Good.
  - Goal reachable check. If no path, plan fallback. Old try nearest center. We should ensure path always returns something; fallback `[{x:me.x,y:me.y}]` would make nav dist 0 and move? We want avoid crashing. In plan, if path null, choose goal center; if still null, set path to [{x:me.x,y:me.y}]; and nav steering will stay? Could cause sitting; but rare. Provide fallback direct toward zx,zy with obstacle avoidance? Not necessary.
  - Smoothing function old uses `segClear(cx,cy,raw[j].x,raw[j].y, clearR,0)` checking circle radius 17 from start to node. `clearR = tankR - 1` (17). It doesn't account for extra margin of start or end? fine. It builds `out` and advances. We need ensure smoothed path doesn't cut too close to walls given tank radius 18 and clearance 17 (1px margin). Use tankR - 0.5? Old used 17.5. Since clearance test samples every 6px and circle intersection exact per cell, 17.5 might pass corners with 0.5 margin; safe enough. Use `tankR - 1` =17 to allow corridors. Movement steering may deviate by a few px; okay. Could use 16.5 for safety margin against collision. Let's use tankR - 1.5 =16.5.
  - In `circleBlocked`, boundary check `px - rad < 0 || px + rad > W`—that means circle can't touch boundary; tank center must be >= rad from boundary, correct physical. For path smoothing near boundary, 16.5 leaves 1.5px margin. Fine.
  - Steering path:
    ```
    let path = memory.path;
    let idx = memory.pathIdx||0;
    while (idx < path.length-1 && dist(me,path[idx]) < 16) idx++;
    let node=path[idx];
    if (idx === path.length-1 && dist<12) { /* at end */ memory.forceReplan=true; }
    ```
    Old threshold 12 for nodes. With lookahead, pick a point further along path to smooth steering? We could target path[idx] where idx is first node beyond 14px; if current segment passes, good. Let's keep:
    ```
    while (idx < path.length-1 && dist(me,path[idx]) < 18) idx++;
    memory.pathIdx=idx;
    target=path[idx];
    ```
    If path has only one node (goal) and we are closer than 18, then target is that node anyway; desired heading toward it; if dist<6, heading undefined -> keep current. But if goal reached, force replan; our goal selection avoids current cell. For pickup if dist<6 already collected; if not, maybe next frame auto pickup. Use if distT < 1 then desired = me.angle; move maybe still 0.4? old set move 0 when distT<3.5. For our "never stop" principle, if no target, use current heading and move 0.5? Could cause drifting into wall. Better if distT<2 and not pickup, replan immediate; since planTick -999 triggers plan, and goal penalizes arrival. But plan called at start of frame; arrival at end; next frame replan if condition `path end within 9` triggers. Add `memory.forceReplan = true` if distT<10 and goal tactical? Then next frame plan; but this frame still needs move. We can set desired = me.angle, move=0.2 (creep) or turn toward free? It's one frame, negligible. Set move=0 if distT<2; one frame won't hurt. Readjust.
    - Actually planning occurs at top only if tick - planTick >= 9 or force. If goal reached and we set forceReplan during steering, next frame plan. This frame moves toward target maybe overshoot; one frame okay.
  - Path node distance threshold: use 16px. When following corners, turning early? fine.
  - Path replan forcing: pickup gone? We can check if goal kind pickup and no pickup within 40 of goal → forceReplan. We can compute each frame or during plan. Let's do each frame small loop over pickups (max 6):
    ```
    if (memory.goal && memory.goal.kind==='pickup') {
       let found=false; for p in pickups if hypot(p.x-goal.x,p.y-goal.y)<25) found=true;
       if (!found) memory.forceReplan=true;
    }
    ```
    Good.
  - Plan when force or tick - planTick >= 8. Old 8; planning cost okay. Use 8 or 9. Let's use 8 for responsiveness to zone/hazard. A* maybe 0.8ms avg. Fine.

- Tactical scoring function implementation references `blocked`, `danger`, `zx`, etc. We'll write inline closures inside think to access me/enemies. Need avoid function definitions outside (we can define top-level pure helper functions for norm/clamp, but many closure functions okay).
  - Because code is complete controller, we can define helper functions at top-level outside think? The entry must be `think(state, memory)`; top-level helpers allowed. I can keep similar structure: top-level `_clamp`, `_normAng`, then `think` with inner helpers. Simpler for state access.
  - JS code length maybe ~700 lines. That's fine. Need ensure no accidental syntax errors. We'll write carefully.

Let's decide on faces/bank shot implementation. We can reuse old `buildFaces`, `bouncePoint`, `findBankShot`, `findBrickAttack` with minor changes:
- Faces should include steel tiles only (`tileType[idx]===T_STEEL`), plus boundaries. Use current blocked array. Boundary faces at x=0/W and y=0/H. For steel walls, adjacent cells unblocked; if adjacent is brick blocked, face not exposed; if brick later destroyed, new face emerges; but steel faces adjacent to brick when brick destroyed—rare; faces stale if brick destroyed! Could rebuild faces every 2 seconds or when bricks changed. Old built every plan. Since faces only steel; a brick adjacent to steel may be destroyed exposing steel face. We can cache with a durability version? Simpler build faces in plan every 8 frames like old; cost small (504 cells * 4 checks). That ensures updates. Then bank shot uses memory.faces. Fine, no need lazy. Path plan every 8 frames includes buildFaces, cost minor. Do that.
- `findBankShot(e)` old iterates all faces; in maze with many steel faces maybe 200; 2 targets per frame; could be heavy but old max 9.7ms. Our added sim cost only when bullets present in evade; bank search happens when no direct LOS. We should cap work:
  - Only consider faces within range (abs coordinate diff < 450? old 720). Use `Math.abs(sx - f.pos) > 480` skip, and target same side; total <= 620.
  - Check same side of face and target not at face. Bounce point computed iteratively for moving target. Verify pre/post segments clear. Use t up to 1.2s.
  - Could limit to faces where `(ex - f.pos)*side > 2`. Good.
  - We can only test faces whose pos is between sx/ex? Not necessarily after target move. Simpler keep loops.
  - Try up to 2 top no-LOS targets. Good.
- `findBrickAttack(e)`: as old, returns first blocked cell along direct line within len-18; if tile is brick. It should ensure distance maybe <500 and target not behind steel. It's for no-LOS targets; fine.

- Direct LOS & target scoring implementation:
  Let's write:
  ```
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.02;
  let aimAngle = me.angle;
  let fire = false;
  let bestDirect = null;
  const noLos = [];
  for (const e of enemies) { ... }
  ```
  - Need ensure enemy within reasonable range? Bullets life 5s -> 1800px, map diagonal 1330; all reachable if clear. Include all direct LOS; base score favors closer. If far >700, still can shoot if no one closer; but shots take >2s, target will move; lead prediction uncertain. We might still fire; wasting shots? Firing at far enemy could reveal position? No ammo limit. Could hit by chance. But hit probability low; maybe better no fire? In FFA, any target. Old includes all. Keep but penalize far distance heavily: base = 62 - dist*0.11 -> at 700 base -15; still direct and only target; it would fire. Could be fine. Maybe fire only if t<1.6 (dist<576) for direct; beyond that low hit chance. But 13 enemies, usually closer. In open map initial maybe far. Shooting keeps damage potential; enemy can dodge. Let's allow t<1.8 (dist<650). Bullet speed 360, 1.8s travel; moving target lead may be inaccurate. Use `if (t < 1.65)` for directOk. Old t<1.32 (475px). Top bots average firing distance 150-220, so they likely only fire closer. But stats "开火时距最近对手平均 185"; not target distance necessarily. Still close combat. If target far, better not waste? There's no ammo/penalty except cooldown; firing far could hit but delays shot at closer enemy that appears. Since cooldown 0.82s, firing at far target might waste a cooldown when close enemy emerges. But target selection prioritizes close; if no close target visible, firing far is free. Use t<1.6. Keep.
  - Hit probability estimate: `p = 1 - t/1.8` maybe; plus moving target speed reduces. Use directOk score bonus 20*p. Old p*28.
  - Base score:
    ```
    let base = 40 - dist*0.07; // at 100 33, at 400 12
    if (e.hp <= 14) base += 22; else if (e.hp <= 28) base += 12; else if (e.hp <= 42) base += 6;
    base += Math.max(0, (e.maxHp||maxHp) - (e.hp||maxHp)) * 0.35; // wounded target
    if (e.shield > 0) base -= 7;
    if (e.rapid > 0) base -= 2;
    if (threat) base += 12; if threat && cooldown <= .12) base += 6;
    if (memory.targetId === e.id) base += 7;
    if (dist < 130) base += 5; // can hit
    ```
    Wait if target hp low and shield >0, first hit removes shield; kill bonus still valid but requires extra shot. Base includes both; shield reduces. Good.
  - Threat definition: enemy turret aiming at me. `toMe = atan2(me.y - e.y, me.x - e.x); etA = e.turretAngle !== undefined ? e.turretAngle : e.angle; threat = abs(norm(etA - toMe)) < 0.22`. Note enemy might be rotating; okay.
  - Intercept:
    ```
    let evx = e.vx||0, evy=e.vy||0;
    const esp=Math.hypot(evx,evy);
    if (esp>170){ evx*=170/esp; evy*=170/esp; }
    let t = interceptTime(e.x,e.y,evx,evy,me.x,me.y);
    ```
    `interceptTime` using S=bulletSpd. Then predicted `tx = e.x + evx*t`, `ty = ...`. Need check predicted point within arena and line clear; `lineClearBullet` from me to predicted point. Also avoid the shot being blocked by the target moving behind brick between now and t? The ray endpoint is fine; if target moves behind a wall after t? irrelevant. We assume target continues.
    - Direct line check should ignore target's own body; yes.
    - Could account for bullet starting at muzzle offset; negligible.
    - If bullet would hit another enemy earlier, friendly fire false means friendly enemies? All others are enemies, so a bullet hitting another enemy still gives damage; target selection might be off. Fine.
  - Alignment error: `const err = Math.abs(_normAng(ang - turretA)); sc -= err * 7;`
  - `directOk` if t>0.02 && t<1.7 && lineClearBullet(...). Also if dist < 30? At very close target, t small, line clear; aim direct; firing might hit. Fine.
  - Push noLos items only if not directOk; but for bank/brick target scoring use their base scores maybe plus? We'll store item {e, score: base, dist, t, ...}. For direct items set score base + p*24 - err*7. For noLos direct line blocked, base without direct bonus and maybe subtract err? For bank aim, turret will rotate to bank angle; scoring should not include direct aiming error. Keep base only plus maybe distance. Sort.
  - `bestDirect` selection. If ready and aligned within `tol = atan2(15, max(70, dist))` maybe clamp [0.025,0.08]. At dist 70 tol .21 rad? atan2(15,70)=0.21; too loose? 15px at 70px is 12°, tank radius 18, hitting radius 21, okay; but bullet direction with 15px offset at 70 passes within hit radius. At 300 tol .05 rad = 15px. That's fine. Clamp max 0.1. Use `Math.min(0.1, Math.max(0.025, Math.atan2(14, Math.max(70, dist))))`. Wait `atan2(14,70)=0.197` clamps to .1; at 70px 0.1 rad error = 7px lateral, good. Old max .085. Use 0.09. Good.
  - If `bestDirect`, fire if ready && isAligned. Even if not ready, aim. If cooldown >0, turret tracks target.
  - If direct target exists but alignment error huge because turret spinning from previous target, scout: should we switch target to one better aligned? Score includes error penalty; target selection may pick one closer to turret. If all direct targets misaligned, still aim at best; fine.
  - `memory.targetId`: set to bestDirect.e.id if direct, else action target. Good.

- Bank/brick action selection:
  ```
  noLos.sort((a,b)=>b.score-a.score);
  let bank=null;
  for i<min(2,len): const b=findBankShot(e); if(b && (!bank || b.t<bank.t)) bank=b;
  let brick=null;
  for i<min(3,len): const br=findBrickAttack(e); if(br && (!brick || br.dist<brick.dist)) brick=br;
  let action=null;
  if (bank && (!brick || (bank.t < 1.05 && bank.total < 620))) action=bank;
  else if (brick) action=brick;
  else if (bank) action=bank;
  ```
  Old bank took `t<0.92 && total<520`. Keep similar. Maybe we should fire bank only if probability decent. Bank shot is hard for enemy to dodge due wall; fine. Use t<1.1 && total<600.
  - If action, aim angle action.angle; tol for bank: compute from path maybe `Math.atan2(7, max(60, d1))` clamp .02-.06. Old. For brick: tol atan2(14, dist) clamp .04-.11. Fire if ready && aligned.
  - If no action and noLos: aim at noLos[0]? Old aims at top no-LOS enemy; might rotate turret uselessly and not fire. Could matter: if no shot possible, holding aim on enemy behind wall maybe fine; as soon as it emerges, aligned. But if bank shot exists with tighter angle? We already handled any action. If no action, aiming at unshootable target is okay; turret ready. But if target behind wall forever, no fire. Fine. Could aim forward instead; keep aim at top noLos.
  - Memory.targetId set accordingly.
  - If no enemies, aim me.angle, no fire.
  - `fire` should be boolean false if cooldown not ready.

- Is aligned uses me.turretAngle. The engine does turret turning; if we return aimAngle changing, turret interpolates. The fire only fires if aligned; good. But note if `fire=true` while actual turret not aligned? Our check uses current `me.turretAngle`; engine may update turret after physics but before firing? It likely applies turn then fires; our check is conservative. Good.

- Heading and steering independent of aim. Good.

Potential problem: target selection direct checks line of sight from me to predicted target along straight ray ignoring that our own turret hasn't aimed; fine.

Let's think about average survival and performance. Our evasion with 21-step bullet trace per frame and 33 candidate trajectories × 21 steps × threats (~5 near) = ~3500 distance checks; plus baseline and maybe enemy aim rays. A* every 8 frames. Under 16ms likely.

Let's more rigorously estimate worst-case:
- Traces: bullets maybe 60; filter by distance 400, maybe 20; each 21 steps = 420 steps with block checks ~fine.
- Evasion: only if traces length>0. Candidate 17 headings × 2 modes =34 trajectories; each 21 steps with circleBlocked (checks up to 4 cells) and speedScale; then score each trajectory against threats (~say 10 near bullets) × 21 steps = 210 distance checks each → 34*210=7140; plus baseline 210. Fine.
- If only 1-2 bullets near, ~1500. Good.
- Tactical scoring: 4 radii×16 angles=64 candidates; each loops 12 enemies; for each within 420 does bulletClear sampling up to ~70 points = maybe 64*12*50=38k point checks worst-case open map. Each pointBlocked cheap typed array. In open map, all 12 within 420 sometimes; 38k* maybe 0.005µs? JS ~1-2ms. Every 8 frames (~7.5Hz) so average 0.2ms, spike maybe okay. But max per frame might include A* + scoring + bank; could approach 10ms but under 16. Old max 9.7ms. Our scoring could be heavier due bulletClear loops. Need optimize bulletClear sampling step. Old `segClear` uses step = rad>0 ? 6 : 5. For bullet clear rad 2.5, step 5, 420/5=84 points. We can write `lineClearBullet` with step 8 or 10 and check blocked cell at points; bullet radius 3 + wall cell, sampling every 4? Need avoid skipping thin wall corners? Tiles 40px, step 8 sufficient to hit every cell crossed unless diagonal grazes corner; fine. Use step 8 for LOS from candidate to enemy; max 420/8=53. 64*12*53=40k. Could reduce candidates: 12 angles × 3 radii =36 plus center; 36*12*50=21k. 12 angles (30°) might be coarse for final ring; add second offset? Final cells anyway. Use 16 angles × 3 radii =48: 48*12*50=29k. Fine. Could limit LOS checks to enemies within 360 and compute squared distance first. Top bots at 200px. Let's use 12 angles and 4 radii =48. Maybe 16x3=48. Choose 16 angles ×3 radii [0.42,0.7,0.94] =48. At initial safeR 617 outer 580, inner 259, mid 432. Good coverage. In final safeR~35: radii 14.8, 24.5, 32.9, quantize to cells 20/28. Good. Add center + maybe 8 cells around me? Ring okay.
  - Enemy aim threat to candidate: compute turret vs direction to candidate, cheap.
  - `bulletClear` for candidate-exposure can use fast DDA grid traversal rather than sampling. But sampling step 8 is okay.
  - Path plan hazard loops all cells * enemies (504*12=6k) + A* 504*4; cheap. Path smoothing segClear uses step 6 and radius 17: each segment maybe 200px=34 samples * 8 maybe; cheap.
  - Bank shot when no direct: faces maybe 200; each face iterative math and segClear twice (up to 84 samples*2) for candidates that pass geometry; only few faces pass geometry; old code calls segClear only after t solve. Fine.
  - Evasion only bullets near. Overall likely <10ms.

- We should avoid using `Array.prototype.sort` with closure heavy? fine.
- Memory grow across frames? We store the same memory fields; traces local. GC of 20*21 objects per frame = 420 objects/frame; ~25k/s; manageable. Could optimize by not storing objects for every time; but okay. 16ms budget. V8 handles. If concerned, store flat Float32Array? But simpler. We can represent trace as `{xs:[], ys:[], alive:[]}` arrays of numbers; fewer objects: 20 traces × 3 arrays ×21 numbers. Numbers still boxed maybe, arrays but less. Let's use numeric arrays for speed. We'll define:
  ```
  const trace = { xs: [], ys: [], al: [], b: b };
  ```
  Actually typed? Use plain arrays. 20×3 arrays. Each number values. Fine. Score loops `ptAlive=tr.al[i]`. Simpler than objects. Let's do that.
  - `al[i]` 1 if bullet exists at time i, 0 if dead. At bounce step, alive at old point; next moves.
  - Compute minStatic along alive points.
  - Store `t`? i*SIM_DT.

Let's code trace function:
```
const SIM_DT = 0.04;
const SIM_N = 21;
function traceBullet(b) {
  const xs = new Array(SIM_N+1), ys = new Array(SIM_N+1), al = new Uint8Array(SIM_N+1);
  let x=b.x, y=b.y, vx=b.vx||0, vy=b.vy||0;
  let bouncesLeft = maxBounces - (b.bounces||0);
  if (b.maxBounces !== undefined) bouncesLeft = b.maxBounces - (b.bounces||0);
  if (bouncesLeft < 0) bouncesLeft = 0;
  xs[0]=x; ys[0]=y; al[0]=1;
  let alive=true;
  for (let i=1;i<=SIM_N;i++) {
    if (!alive) { al[i]=0; continue; }
    let nx = x + vx*SIM_DT, ny = y + vy*SIM_DT;
    let hitX=false, hitY=false, absorb=false, hitAny=false;
    // boundary
    if (nx < 0 || nx >= W) { hitX=true; hitAny=true; }
    if (ny < 0 || ny >= H) { hitY=true; hitAny=true; }
    if (!hitX) {
      const c=Math.floor(nx/tile), r=Math.floor(y/tile);
      if (c<0||c>=cols||r<0||r>=rows) { hitX=true; hitAny=true; }
      else {
        const idx=r*cols+c;
        if (blocked[idx]) { hitX=true; hitAny=true; if (tileType[idx]===T_BRICK) absorb=true; }
      }
    }
    if (!hitY) {
      const c=Math.floor(x/tile), r=Math.floor(ny/tile);
      if (c<0||c>=cols||r<0||r>=rows) { hitY=true; hitAny=true; }
      else {
        const idx=r*cols+c;
        if (blocked[idx]) { hitY=true; hitAny=true; if (tileType[idx]===T_BRICK) absorb=true; }
      }
    }
    if (!hitAny) {
      const c=Math.floor(nx/tile), r=Math.floor(ny/tile);
      if (c>=0&&c<cols&&r>=0&&r<rows) {
        const idx=r*cols+c;
        if (blocked[idx]) {
          // diagonal corner hit
          hitAny=true;
          if (tileType[idx]===T_BRICK) absorb=true; else { hitX=true; hitY=true; }
        }
      }
    }
    if (absorb) { alive=false; al[i]=0; continue; }
    if (hitAny) {
      if (bouncesLeft > 0) {
        if (hitX) vx = -vx;
        if (hitY) vy = -vy;
        bouncesLeft -= 1;
        // stay at x,y for this step; point is alive
        xs[i]=x; ys[i]=y; al[i]=1;
      } else {
        alive=false; al[i]=0;
      }
    } else {
      x=nx; y=ny;
      xs[i]=x; ys[i]=y; al[i]=1;
    }
  }
  return {xs:xs, ys:ys, al:al};
}
```
Wait if both hitX & hitY at a corner and bouncesLeft, we reflect both and decrement one; okay. If `tileType idx` is brick diagonal but hitAny with absorb, bullet dies; correct since brick absorbs. If cell inside wall not hit axis due corner, we set hitAny; for steel we set both hitX/hitY; reflect both. Good.
- Boundary reflect position: bullet may be at x near 1100 moving +x; nx>W triggers, reflect vx, stay at x; next step moves away. This shortens path by up to one step (14px), might under-predict reach, but threat only if closer than 0.85s. Slight underestimation of bounce arrival time; with 0.04 step, error 0.04s max. Clearance could be off by 14px. We use margin 13; should be okay. Could advance along reflected direction for remaining fraction? no. To reduce error, snap to boundary:
   ```
   // on hitX: if nx<0 x=-? Actually bullet moves up to 14px; boundary at 0 or W. Could set x = nx<0?0:W; but bullet center bounces at border with radius? engine considers wall boundary; okay.
   ```
   But then y also should advance partially; complicated. Keep simple; maybe use smaller SIM_DT 0.03 (N=28 for .84s) to reduce error to 10.8px and more accurate turn simulation. Candidate scoring 28 steps × 34 × threats; more cost modest. Use SIM_DT=0.033333? Align with dt 1/60? Could use 0.0333, N=25 =>0.833s. 10px offset. Eh. Use 0.04 N=21; acceptable. Safety margin will be 12px beyond hit radius; threat underprediction 14px could mean we misjudge clearance by up to 14, but we treat clear <34 as low; actual collision threshold 21. If predicted clearance 34, actual could be 20 (collision)! That's concerning. Let's reduce sim step to 0.03s (10.8px) N=28 (0.84s). Then error ≤10.8; margin 13 → predicted 34 actual 23 still above collision 21. Borderline. Use threshold 38 or margin. Let's set step 1/30 s =0.0333, N=26 (0.867s), bullet step 12px, error 12. Use threshold 38 for evade; candidate scoring penalizes below 34. Hmm actual game bullet collision with tank radius 18 + bullet radius 3 =21; at predicted clearance 38, error 12 -> actual 26 safe. Good. So use threshold 38, and score minClear capped 70, penalize <34. To be safer, simulate bullet with substeps? We can bounce at exact wall by stepping check at mid? More complex. Using step 1/60 (0.0167) N=52 → error 6px, cost doubles. Total 34 trajectories ×52 steps × threats 10 = 17,680 distance checks; still okay maybe. Bullet trace 20×52=1040 steps. Hmm. Time budget 16ms; we should balance. Use 1/40 =0.025s, N=34 for 0.85s; bullet step 9px, error 9; cost 34*34*10=11,560. Good. Tank sim step 0.025, yaw update 0.095 rad per step; okay. Use SIM_DT=0.025, SIM_N=34. Error ≤9px. Threshold 36. Candidate distances within ~9px accuracy. Use minClear penalty <34. Fine.
  - Wait turn simulation `th += turn*yaw*SIM_DT` and position update final th; matches engine which may update angle and position each frame; small step good.
  - Bullet reflections at walls with error 9px; actual clearance might be up to 9px less. Candidate score with predicted clearance 30 could be actual 21 (hit). We treat clear <34 as dangerous, and penalty; baseline trigger if nav clear <36; so we might still accept candidate with clear 30 if no better. To be conservative, use collision margin in score: threshold 27 + 9? Let's set score penalty for minClear below 38. Then path with predicted 34 gets penalty modest. Candidate selection maximizes. Real collisions only if actual path deviates >13px due error and turn physics exact. Our kinematics match engine? Mostly, though collision sliding and tank-tank separation can alter. We can increase safety margin by treating danger distance as predicted; no need perfect.
  - Maybe bullet bounce handling exact enough; predicted collision distance errors mostly small.

Let's refine sim kinematic update:
Engine per frame: turn input rotates angle at 3.8 rad/s (if turn=1), then moves along angle at speed*dt? Unknown order. At 60Hz vs our 40Hz step, close. Turn = `clamp(diff*3.2)` matches whatever. Good.

Score trajectory details with N=34:
```
function evalTrajectory(tr) {
  let maxZoneEx = 0;
  let minClearGlobal = 70;
  let perThreatPenalty = 0;
  // loop threats
  for tIdx in threats:
    const trc = threats[tIdx];
    let minD = 70;
    for i=0..SIM_N:
      if (!trc.al[i]) continue;
      const d = hypot(tr.xs[i]-trc.xs[i], tr.ys[i]-trc.ys[i]);
      if (d < minD) minD = d;
    if (minD < minClearGlobal) minClearGlobal = minD;
    if (minD < 46) perThreatPenalty += (46 - minD) * 0.35;
  // zone loop
  for i=0..SIM_N:
    const dx=tr.xs[i]-zx, dy=tr.ys[i]-zy;
    const d=Math.sqrt(dx*dx+dy*dy);
    const ex = d - (zr - 4);
    if (ex > maxZoneEx) maxZoneEx=ex;
  let sc = Math.min(minClearGlobal, 70);
  if (minClearGlobal < 38) sc -= (38 - minClearGlobal) * 1.6;
  sc -= perThreatPenalty;
  if (maxZoneEx > 0) {
     sc -= maxZoneEx * 6 + 22;
  }
  if (tr.wallAt > 0) {
     sc -= 45 + (SIM_N - tr.wallAt) * 1.0; // early wall bad
  }
  // Immediate movement into wall? if wallAt=1 -> -78; maybe okay.
  return {score:sc, clear:minClearGlobal, zoneEx:maxZoneEx, wallAt:tr.wallAt};
}
```
Wait perThreatPenalty adds 0.35*(46-d) for all bullets; if one bullet d=20, penalty 9.1 plus sc penalty 28.8; total. If three bullets at 40, penalty 6.3; good. `minClearGlobal` starts 70; if no threats, clear 70; but we only call if threats length>0; some trajectory always has min. Good.
Zone: if within zr-4 no penalty. If outside by 50, -322; huge. At final zone all full-speed straight paths from near center might exceed zr-4=51 by up to e.g. 70-51=19 → -136; still arc turns stay inside. Good. If currently outside zone, all trajectories have excess maybe; scores penalized but relative better inward. Good.
Wall penalty: tile-based `circleBlocked` with tankR-2 means grazes within 16 of wall (actual tank radius 18) considered hit; maybe conservative; paths near wall flagged. fine.

Simulation function returns `wallAt`:
```
function simTank(chassisTarget, sign, magMode) {
  let th = me.angle, x=me.x, y=me.y;
  const xs = new Float32Array(SIM_N+1)?; // allocation heavy. Could use plain array.
```
34 candidates ×2 arrays each frame =68 arrays; fine. To reduce, return {xs:[],ys:[],wallAt}. Use Float32Array(SIM_N+1) maybe allocation and numeric precision. Plain arrays push; fine.
```
  xs[0]=x; ys[0]=y;
  let wallAt=0;
  for i=1..SIM_N:
    const diff = _normAng(chassisTarget - th);
    const trn = _clamp(diff * 3.2, -1, 1);
    th += trn * turnRate * SIM_DT;
    let mag;
    if (magMode === 'full') mag=1;
    else if (magMode === 'stand') mag=0;
    else { const ad=Math.abs(diff); if(ad<0.25) mag=1; else if(ad<0.8) mag=0.72; else mag=0.42; }
    if (mag === 0) { xs[i]=x; ys[i]=y; continue; }
    let speedScale = terrainSpeedAt(x,y);
    const nx = x + Math.cos(th) * tankSpeed * speedScale * mag * sign * SIM_DT;
    const ny = y + Math.sin(th) * speedScale? wait bug
```
Careful: speed = tankSpeed * speedScale * mag * sign. `dx = cos(th) * tankSpeed * speedScale * mag * sign * SIM_DT`.
  - `terrainSpeedAt`: if cell blocked? x,y should be valid. Return mudScale/boostScale/1. If out of bounds return 1. Fine.
  - Collision check `circleBlocked(nx,ny,tankR-2)`; if true, wallAt = i, keep x,y and continue angle rotating. Note after blocked, later steps might become unblocked as heading changes, then move; actual tank sliding? Our command still turns; in game if wall, it would maybe slide or stay; simulation approximate. `wallAt` penalty avoids anyway.
  - If not blocked, x=nx;y=ny.
  - Store xs[i]=x, ys[i]=y.
  - Return `{xs,ys,wallAt}`.
- For nav baseline, `magMode='nav'`. For unstick baseline, stand or reverse.
- For evade candidates full speed. But actual candidate command uses move=sign*1, turn as computed, which matches throttle curve update if engine applies throttle. Good. For magMode='nav' baseline simulation, our actual nav command uses same thresholds. Good.

Normal nav command:
```
const nd = _normAng(navDesired - me.angle);
let turn = _clamp(nd * 3.2, -1, 1);
let mag = 1;
const ad = Math.abs(nd);
if (ad >= 0.8) mag = 0.42; else if (ad >= 0.25) mag = 0.72; else mag=1;
let move = mag;
```
This means even when turning 180, move=0.42 (44px/s) circle radius 11.6px; good. On muddy terrain speed scales. Never stops except distT tiny. If `navDist < 2`, maybe move=0.3? Let's just keep mag=1? It would circle. Better if distT<2, set navDesired = me.angle, move=0.4? But one frame. We'll handle at path end forcing replan and set move=0 when distT<2; not a big deal. "Never stop" ideal, but a single frame okay. Actually plan before steering; if previous goal reached, forceReplan was set last frame; so plan happened; target new. Good. So distT usually >? Might still <2 if same cell adjacent; path target node center might be within 2 if we're at it; while loop recognizes target within 18? Wait path array may be single node at goal cell center and we're at it; distT ~0; then desired = me.angle, move maybe 0.5? We can pick next ring goal next frame. If we move forward 0.7px, no harm. Let's set if distT<3: navDesired = me.angle + (memory.orbitDir||1)*0.9? Hmm path/goal replan next frame. Simpler: if distT<2, forceReplan and set desired heading = me.angle (move=0.3) maybe creep. Could creep into wall if facing wall. Better set move=0 for this frame; 1/60s. That's fine. Old did that. Our "never stop" is general. Set navDist<2 → move=0, turn=0. This could happen in final zone at center when goal at current cell and ring quantization picks same cell; plan penalty excludes current cell? We need ensure tactical goal avoids current cell. In `tacticalScore`, if dSelf < 45 subtract 6; current cell center distance from me could be up to 28 -> penalty; another ring cell 40px away likely better due no penalty. Sticky prev goal adds +2.5; if current goal reached and we are within 20, penalty -8; new candidate probably chosen. So no stall. Good.
- Edge of zone: ring candidates near safeR; moving toward goal; if goal near boundary, fine. Evasion handles bullet.

Evasion decision code:
```
let evadeChosen = null;
if (threats.length > 0) {
  // baseline trajectory
  let navTr;
  if (unstickActive) {
     // simulate stationary
     navTr = simTank(me.angle, 0, 'stand'); // sign irrelevant
  } else {
     navTr = simTank(navDesired, 1, 'nav'); // forward
  }
  const navEval = evalTrajectory(navTr);
  if (navEval.clear < 40) { // only consider evade if bullets threaten path
     let best = null;
     const angles = [];
     for (k=0..15) angles.push(k*Math.PI/8);
     angles.push(me.angle);
     for each ang:
        for mode forward/reverse:
           let chassisTarget = mode===0 ? ang : _normAng(ang+Math.PI);
           const tr = simTank(chassisTarget, mode===0?1:-1, 'full');
           const ev = evalTrajectory(tr);
           let sc = ev.score;
           if (memory.evadeHeading !== undefined && Math.abs(_normAng(ang - memory.evadeHeading)) < 0.12) sc += 2.5; // continuity regardless mode? maybe mode too; ignore mode
           // avoid duplicate current angle? fine
           if (!best || sc > best.score) best = {angle:ang, reverse:mode===1, score:sc, clear:ev.clear, eval:ev};
     }
     if (best) {
        const navScoreAdjusted = navEval.score; // includes maybe wall penalty not for nav? evalTrajectory penalizes wallAt only if simulation; nav could graze wall and be penalized; helps evade? hmm
        // Decide
        if (navEval.clear < 38) {
           if (best.score > navEval.score + 3.5 || (navEval.clear < 26 && best.clear > navEval.clear + 1)) {
              evadeChosen = best;
           }
        }
        // Actually even if nav clear is 39 but multiple bullets, navEval.score low due perThreat; we used clear<40.
     }
  }
}
if (evadeChosen) {
   memory.evadeHeading = evadeChosen.angle;
   memory.evadeMode = evadeChosen.reverse ? 1 : 0;
   // override command
   const chassisTarget = _normAng(evadeChosen.angle + (evadeChosen.reverse ? Math.PI : 0));
   const diff = _normAng(chassisTarget - me.angle);
   turn = _clamp(diff * 3.2, -1, 1);
   move = evadeChosen.reverse ? -1 : 1;
   // We could recompute simulation using exact command already same.
} else {
   if (!unstickActive) {
      // nav command as computed; ensure if path near wall?
   }
   memory.evadeHeading = undefined; // or keep for next? clear
}
```
Wait baseline `evalTrajectory(navTr)` includes zone/wall penalties. `best.score > navEval.score+3.5` where both include same zone roughly; okay. But for nav we simulate `magMode='nav'` and forward only. Actual unstick base may differ; we set baseline stationary if unstickActive, while if no evade we execute unstick. Decision condition compares; if evading not chosen, unstick executes. Fine.
- Concern: navEval.clear < 40 threshold means if bullet closest predicted distance to nav trajectory 39px, we consider evade. Good early avoidance. But `best` candidate may have clear 45, score improvement maybe >3.5, return. Good.
- But `evalTrajectory` score includes `perThreatPenalty` for all threats; candidate that maintains 50 from bullet might still have penalty for other bullet at 40; fine.
- Continuity bonus: add to score before best selection; but when comparing best to nav use adjusted score; okay.
- `memory.evadeHeading` cleared when not evading? If we clear every non-evade frame, the bonus only applies if previous frame was evading. That's fine. But if bullet threat persists and we evade one frame, next frame bonus applies. Good.
- Evasion override should maybe not trigger if unstick active and move=0 rotating? But if bullets threaten standing still, evasion definitely should take over. good.
- Evasion candidate angles include reverse mode; note in `simTank`, chassisTarget passed already target orientation; sign = reverse? Let's verify:
  - Desired movement heading `ang`. Forward mode: chassisTarget = ang, sign=+1. At convergence th=ang, velocity cos(th)*speed = ang. Good.
  - Reverse mode: chassisTarget = ang + π, sign=-1. At convergence th=ang+π, velocity = -speed*(cos(ang+π), sin(...)) = +speed*(cos ang, sin ang). Good. Command at each frame: turn toward ang+π, move=-1. Matches. Great.
- In simTank, we compute diff each step to chassisTarget, turn=clamp(diff*3.2). This matches command computed once per frame from current angle; within the frame it would turn for dt. Our sim repeats every 0.025s; fine.
- For baseline nav, our actual nav command uses mag thresholds based on diff; sim uses same diff each step; good.
- For baseline unstick stationary, if actual unstick mode is align/move later, not modeled; but one frame at a time; if no evade, unstick proceeds.

Now we need integrate stuck detection and unstick before evasion / after command? Let's sequence in code:

```
  // path following compute navDesired, navDist
  // check stuck based on prev frame before planning? 
  const moved = memory.prevX !== undefined ? Math.hypot(me.x-memory.prevX, me.y-memory.prevY) : 99;
  ...
  if (tick < (memory.unstickUntil||0)) unstickActive=true;
  else unstickActive=false;
  // stuck detection if not in unstick and last command |move|>0.25 and moved<0.22:
  if (!unstickActive) { if (...) stuckFrames++ else 0; if stuckFrames>=10 { choose unstick heading; set; unstickActive=true; memory.forceReplan=true; } }
  else memory.stuckFrames=0;

  // compute base command:
  let move, turn;
  if (unstickActive) {
     // steer toward memory.unstickHeading with chosen mode
     const wantChassis = _normAng(memory.unstickHeading + (memory.unstickReverse ? Math.PI : 0));
     const udiff = _normAng(wantChassis - me.angle);
     turn = _clamp(udiff*3.2, -1, 1);
     const magAlign = Math.abs(udiff) < 0.4;
     move = magAlign ? (memory.unstickReverse ? -0.9 : 0.9) : 0; // rotate in place first
     // If we are still stuck after alignment? detection restarts after unstick ends.
  } else {
     // nav steering
     const nd = _normAng(navDesired - me.angle);
     turn = _clamp(nd*3.2, -1, 1);
     const ad = Math.abs(nd);
     let mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
     move = navDist < 2 ? 0 : mag;
  }

  // Evasion check using threats and baseline as above
  ...
  // Save memory for next frame
  memory.prevX = me.x; memory.prevY=me.y; memory.lastMove=move; memory.lastTurn=turn; ...
```
Issues:
- Stuck detection uses `memory.lastMove` from previous command; but if previous command was evade and actual blocked, okay. During evade, command move full; stuck may trigger and choose unstick, but evasion can override. Fine.
- `memory.unstickHeading` selection needs `me.angle` and path goal direction. Code:
  ```
  function pickUnstickHeading() {
    let bestA = 0, bestCost = 1e9;
    for k=0..15:
      a = k*Math.PI/8;
      // check path clear 20, 40, 64 px using circleBlocked rad tankR-2
      let clear = true;
      for d in [24,44,66]:
        if (circleBlocked(me.x+cos(a)*d, me.y+sin(a)*d, tankR-2)) { clear=false; break; }
      if (!clear) continue;
      // cost: turn needed for forward or reverse movement direction a; choose mode that minimizes chassis angle diff
      df = abs(norm(a - me.angle));
      dr = abs(norm(a + Math.PI - me.angle));
      let cost = Math.min(df, dr);
      if (df > dr) { // reverse chassis target a+π? check: to move in direction a via reverse, chassis must face a+π. yes diff=dr.
      }
      cost += 0.15 * Math.abs(a - navDesired)? maybe prefer toward goal; 
      if (cost < bestCost) { bestCost=cost; bestA=a; bestRev = dr < df; }
    return {angle:bestA, reverse:bestRev, clear:bestCost<...};
  }
  ```
  Wait if reverse chosen, chassis target for move direction a is a+π; diff from current = norm(a+π - me.angle) = dr. Correct.
  - But if path is blocked toward goal, the nearest free direction at 0.4 turn could be back; reverse mode means chassis target = a+π; if a=back (me.angle+π), then chassis target=me.angle, diff 0; reverse immediately moves backward; old behavior. Good. Our unstick command with reverse and diff 0 -> aligned, move=-0.9 directly. Great.
  - If no clear heading (inside tight spots all 24-66 blocked? impossible unless point in sealed wall), fallback `{angle:me.angle+Math.PI, reverse:true}`? Actually if all blocked, rotate. Set unstickHeading=me.angle+π; reverse=true? That would move backward if aligned—may be blocked. Better fallback turn only; but not happen.
  - We include 16 headings; good.
  - Unstick duration: 26 frames (~0.43s). Aligning max 180° requires ~0.83s at full turn, so 26 frames not enough if target opposite and forward mode. But we choose reverse if df vs dr; the chosen mode min diff ≤ π/2 (since between forward/rear, min angle to a direction <=90°). Actually for any movement direction a, either forward chassis target a or reverse chassis target a+π; one is within 90° of current heading. So align time ≤0.41s at 3.8 rad/s, plus our proportional gain; ~0.45s. 26 frames=0.433s might be just short. Use 34 frames (0.57s) to rotate and move. And once aligned, move 0.9 leaves. Set unstickUntil = tick+36. Good.
  - During unstick turn in place with move=0 until aligned; speed 0 for up to 0.4s, risky if enemies shooting, but evasion can override. Perhaps move small while rotating? If stuck, moving may collide. Rotating in place is fine.
  - After aligned, move direction; if it hits wall? Chosen path clear at 24/44/66, so good.
- Stuck trigger threshold: `Math.abs(memory.lastMove) > 0.25 && moved < 0.22`. Actual per frame at speed 0.42*105*1/60 =0.735px; if blocked, moved 0. If in mud reduced 0.4px. Threshold 0.22. Good. Increase frames 9 (0.15s). At 9 frames mark.
  - What if commands were turn-only? `lastMove` maybe 0, not counted. Rotation in place not stuck; unstick alignment rotates. Good.
  - What if we are intentionally staying still because navDist<2 (move=0), not counted. Fine.
- After selecting unstick heading, set `memory.unstickUntil`, and `memory.unstickStart`; no need plan. Also maybe `memory.forceReplan=true`. Path to same goal might still point into wall; after unstick (0.6s), path replan; during unstick we follow free heading; once it ends, normal nav to goal may drive back. We should force replan and potentially blacklist? Tactical goal same ring maybe; but we're un-stuck so path A* may find way. Good.
- `unstickActive` computed at start before stuck detection; if just triggered, set true for command. Need set `unstickActive=true` after detection. Then command uses.
- If already tick >= unstickUntil but previous was active, active false; normal.

Now speed/aim independent.

Let's think about actual nav path node and lookup:
```
  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  if (path.length) {
    let idx = memory.pathIdx || 0;
    if (idx >= path.length) idx = path.length - 1;
    while (idx < path.length - 1 && Math.hypot(me.x-path[idx].x, me.y-path[idx].y) < 15) idx++;
    memory.pathIdx = idx;
    const node = path[idx];
    let dx = node.x - me.x, dy = node.y - me.y;
    navDist = Math.hypot(dx,dy);
    if (navDist > 0.5) navDesired = Math.atan2(dy,dx);
    if (idx === path.length - 1) {
       // if goal is pickup, consider me->goal distance for arrival not just node
       if (navDist < 8) memory.forceReplan = true;
    }
  } else {
    navDist=0;
  }
```
But path nodes threshold 15 could skip nodes too eagerly in thin corridors? Path smoothing gives nodes far apart with clear segment; skipping when within 15 is fine. For raw path with nodes every 40px (if smoothing didn't merge), skipping 15 before reaching center may cut corners; line from current to next node might be clear? Not guaranteed, but smoothing usually works. Use threshold 10 for blue? Old used 12. Let's use 12. Also if path looks ahead, maybe target node farther than next if within 12. Fine.
  - Arrival forceReplan: if at final node within 8; tactical goal candidate penalty avoids current, next plan. For pickup, if final node reached but pickup center maybe 20px away within pickup radius 30, auto collected; if not collected (distance 31), forceReplan after plan? Next plan might pick same pickup (sticky +3) and path end same; stuck cycle. Need better final approach for pickups. Let's implement direct pickup approach when close:
    - If goal.kind==='pickup':
      - compute direct distance me→pickup (goal.x,y).
      - If dist < 70:
        - Check if we can move directly toward pickup without wall: `lineClearCircle(me.x,me.y,p.x,p.y, tankR-4?)`? The pickup could be near wall; to collect we only need center within 30 (tank radius 18 + 12), so if line to a point 15px short of pickup? Let's think. We can try target point on segment from me to pickup at distance `max(0, dist-24)`, i.e. stop when center 24px from pickup, inside collect radius 30. Check `segClear(me.x,me.y,targetX,targetY, tankR-2.5, 0)` maybe; if clear, use direct heading to target and set navDesired=angle, navDist=dist; for arrival forceReplan? Pickup should be collected when within 30. This bypasses path final node.
        - If direct line blocked by wall because pickup is on other side, path should route around; don't direct. `segClear` with tank radius-2 ensures passage.
        - Use pickup center goal, not path node, if dist<70 and segClear. This prevents stopping at cell center 31px away. Good.
      - In general, goal pickup path ends near; we can override target.
      - Also check goal pickup still exists each frame; if not, memory.forceReplan=true.
    - For tactical goal, arrival penalty and path node; no direct approach needed.
    - Path planning for pickup: target point maybe shifted to safe stop point? Not needed with direct approach.
  - Also path final node might be at cell center of pickup cell; distance to pickup ≤28, so auto triggers before needing direct. But direct approach adds robustness.

Implement direct pickup branch:
```
  if (memory.goal && memory.goal.kind==='pickup') {
    let still=false;
    for p of pickups if (!p) ... if hypot(p.x-goal.x,p.y-goal.y)<18 && p.type===goal.ptype? still=true;
    if (!still) memory.forceReplan=true;
    if (still) {
      const dx=goal.x-me.x, dy=goal.y-me.y, d=Math.hypot(dx,dy);
      if (d < 80) {
        const stopD = 22; // approach to within 22, auto radius 30
        const tx = d > stopD ? goal.x - dx/d*stopD : me.x;
        const ty = d > stopD ? goal.y - dy/d*stopD : me.y;
        const approachClear = d <= stopD || segClear(me.x,me.y,tx,ty, tankR-3, 0);
        if (approachClear) { navDesired = Math.atan2(dy,dx); navDist = d - stopD; if (navDist < 2) navDist=0; }
      }
    }
  }
```
But `still` detection matches any pickup within 18; if two pickups same spot rare. Use p.type==goal.ptype too. Good.
  - segClear with radius tankR-3=15 allows getting within 3px of walls; actual tank radius 18; could collide. Use tankR-4? That's 14, more permissive. We want not collide; tank radius 18, so need clearance 18 from walls. But pickup could be near wall; line to stop 22px from pickup may pass near wall. Use `segClear(..., tankR-1.5, 0)` (16.5); then approach safe. If pickup right against wall (distance 18 from wall) and we're on open side, line from us to stop 22px before pickup stays >18 from wall, fine. If pickup is at a corner alcove, path node handles. Good.
  - If direct approach not clear, fall through to path node steering; path maybe ends at cell center; still may collect; if it doesn't and cycles, after unstick? Hmm. Could directly steer toward nearest path node; likely okay. We can also set if goal pickup and d < 45 and no direct due wall -> target node. fine.

Path planning picks pickup goal with exact p.x,p.y; path target cell center; smoothing might append exact p.x,p.y if segClear with clearance 16.5 passes; that's same as direct. If not, last node cell center. Direct approach handles when within 80. Good.

Potential path replan jitter due pathIdx resetting; okay.

Now think about path existence in maze; A* with 4-neighbor can find. Smoothing `segClear` uses circle radius 16.5; checks cells intersecting; might not merge through 40px corridor if path near wall? Path cell centers have 20px clearance; radius 16.5 fits; good.
- When smoothing across a corner diagonally, circle clearance prevents cutting wall.
- `segClear` implementation careful with skipEnd and rad=0. Old:
  ```
  function segClear(x1,y1,x2,y2,rad,skipEnd) {
    const dx=..., len=...
    if (len <= skipEnd+0.001) return true;
    const usable = len - skipEnd;
    const step = rad>0 ? 6 : 5;
    const steps = Math.max(1, Math.ceil(usable/step));
    for i=0..steps:
      d=usable*i/steps; px=x1+dx*d/len; py=...
      if (rad>0) circleBlocked(px,py,rad) else pointBlocked(px,py)
    return true;
  }
  ```
  For bullet clear rad=0, use pointBlocked; skipEnd 0. Good. For LOS to candidates, use a faster custom `losClear` with step 10 maybe:
  ```
  function losClear(x1,y1,x2,y2) {
    const dx=x2-x1, dy=y2-y1, len=Math.hypot(dx,dy);
    if (len<1) return true;
    const steps=Math.max(1, Math.ceil(len/10));
    for i=1..steps: // include endpoint? enemy cell may be adjacent to wall; cell type empty
      px=x1+dx*i/steps; ...
      if (pointBlocked(px,py)) return false;
    return true;
  }
  ```
  Bullet radius 3; step 10 could skip a corner of wall cell? If line passes through corner of a 40px brick with only a few px inside, step 10 might miss it (max missed segment ~? chord through cell corner could be <10px). Bullet might actually hit? For candidate exposure, false LOS slightly; acceptable. For actual firing, use finer `bulletClear` step 4 with sampling from me to target; at most 1800/4=450 checks once per enemy per frame (12*450=5k), fine. So two functions:
    - `lineOfSightFast` for tactical scoring (step 10, check points from i=0? skip start; include end).
    - `bulletClear` for firing (step 4, check from i=0; robust).
  - Bank shot `segClear` with rad=2? Old uses segClear with rad 2.5 (bullet radius 2.5); circle check against walls; uses step6. Could use bulletClear (rad 0) but bullet radius matters near walls; old used 2.5 radius which is correct-ish. Use `segClear(...,2.5,...)`. The pre-wall point 4.5px off face might be inside unblocked? For bank path, old checks preX and postX; good.
  - For aiming direct, line from me to predicted enemy center passes at least enemy radius clearance? The enemy is in open; line clear with bullet radius 2.5? `bulletClear` pointBlocked only; if line grazes wall corner, bullet radius 3 would hit; better use `segClear(me.x,me.y,tx,ty, bulletR, 0)` radius 3. That avoids false clear near corners. But start near wall? If tank center is 18px from wall, bullet spawns at tank center? Bullet radius 3, wall 18 away, fine. Use rad=bulletR (3) for firing direct. Cost: circleBlocked with rad 3 loops cells, a bit more expensive than pointBlocked; per enemy line maybe 500px/6=84 samples ×12=1000 circle checks, fine. We'll implement `bulletClear(x1,y1,x2,y2)` using `segClear(..., bulletR, 0)`. Old used radius 2.5. Good.
  - For `fastLos` step 10 pointBlocked; note endpoint might be inside an enemy's own cell but that cell is empty. good.

Let's revisit bank shot geometry with `buildFaces`. Old `buildFaces` includes boundaries pos 0 and W, lo 2 hi H-2, and for each steel tile exposed edges. It uses blocked to check adjacent; steel cell itself blocked. If adjacent is brick, not face. Face segment coordinates tile edges. Steel wall thickness 40; bounce happens at surface. Good.
`bouncePoint(f, side, px, py)`:
- For vertical face at x=f.pos, shooter and target on same side? Let's verify reflection geometry: We want bullet from shooter S to bounce at wall x=c then hit target P (both on same side). Reflect target across wall: P'=(2c-px, py). The line S→P' crosses wall at bounce point. `b = (f.pos - sx)/(mx - sx)` parameter; requires mx - sx; if target P is on same side as S, P' opposite; line crosses wall between S and P'. u between 0 and1. Good. side = sign(sx - f.pos) (shooter side). Check target same side `(px - f.pos)*side > 2`; wait old condition: `if ((px - f.pos) * side <= 2) return null;` Yes target at least 2px on same side. `mx = 2f.pos - px`; den=mx-sx; u=(f.pos-sx)/den. For side positive (shooter right of wall), sx > f.pos, px > f.pos, mx < f.pos; denominator mx-sx negative; numerator f.pos-sx negative; u positive <1. yb valid. Good. Boundary faces pos0 left side etc. Fine.
- Old findBankShot sign logic:
  ```
  if (f.vertical) {
    side = sx > f.pos ? 1 : (sx < f.pos ? -1 : 0);
    if (!side) continue;
    if ((ex - f.pos)*side <= 2) continue;
    if (Math.abs(sx - f.pos) > 720) continue;
  }
  ```
  Then iterative t. It uses `px = ex + evx*t`, computes bounce, then new t = total/S, updates, repeats. Good. At end verifies path clear pre and post. We'll keep mostly, adjust ranges and maybe multiple.
- It only considers target's current/moving position; velocity ignored direction except intercept iteration. Good.
- Need ensure bounce point not on an edge where adjacent wall? Face lo/hi exclude tile ends by 2px; bullet radius 3; okay. Old lo y0+2, hi y0+tile-2; this might allow bounce near corners into adjacent wall? pre/post clear checks with radius 2.5 catch wall. Fine.
- Faces built every plan (8 frames). `findBankShot` uses `memory.faces`; ensure non-null even before first plan? plan called before aiming on tick 0, so yes. If plan somehow not, fallback call buildFaces. We'll call plan at tick0 because `!memory.goal` always true first. Good.
- `findBrickAttack`: direct ray; first blocked cell brick. It returns angle to brick point, dist; could fire if target behind brick. It scans step 4 up to limit len-18. If target behind multiple bricks, hits first. Good.
- But when direct LOS is blocked by a brick and target is moving, our aim point at wall using current line; bullet needs 3 hits to break, target may move. But we fire at brick anyway; after 3 breaks maybe target gone. Old did. Fine.
- Priority: We should prefer direct shot always. yes.

Let's think about direct fire while evading and target behind walls. No issues.

Let's re-examine why old bot's aim didn't shoot when it was being attacked. It did shoot ~max rate; maybe our new target selection will improve kills.

Potential scoring/the wording: "复盘挑一件真影响输赢的事。打了几发才命中，多少血丢在圈外，拿战报里的数说话。上回猜错就认，没把握的留作猜想。第一轮还没交手，写清准备怎么打、打完看什么。战绩只报实测结果". Need write "## 复盘与思考" focusing on one thing that really affected outcome, use numbers: 45 shots 13 hits, 28.89% hit rate, 170 damage dealt vs 400 taken, avg survival 8.97s, died 4 matches at 10.8s/14.1s/4.2s/6.7s. Zone damage 0, stuck 0.09%, so not zone or stuck; primary issue survival/evasion and positioning/exposure. Note not all kills? 2 kills, 4 deaths. 首杀. Death snapshots: repeated retreating with move=-1 and taking 3-5 hits; old dodge only looked 0.55s ahead and only forward/back, turn=0; many incoming bullets from side/rear, several bounced. So fix: modular bullet trajectory prediction including one bounce, simulate 16 headings × forward/reverse full speed arcs, choose max clearance, maintain zone; also rebuild tactical positioning to prefer cover/fewer LOS; more pickups; always moving/turning; better target focus. But "挑一件真影响输赢的事" means focus on one key thing. We can focus on "存活" — evasion + positioning. Mention secondary changes. Need be honest: first round no prior actual; data are measured. "上回猜错就认" not applicable? We can say prior assumptions (staying in zone + simple dodge sufficient) disproven: zone damage 0 but died 4 times within 4-14s, 400 damage taken. "没把握的留作猜想": e.g., "不确定新反弹预测能否完全消除墙后阴枪，作为验证项". Good.
  - Plan: pre-match plan of attack: early avoid center multi-LOS, grab shield/rapid, use computed evasion arcs; aim focus fire low hp; validation after match: avg survival, damage taken, hit rate, pickups, causes of death (bounced/close). We can state exact metrics to watch: "avgSurvivalSec 是否 >20s, damageTaken <250, pickups >2, 死亡前1秒内最小弹距/是否出现横向闪避". Since next round has same rules but 4 rounds? Wait next round ffa again 4 matches. We know metrics.
  - Mention "第 9 名 / 7.7 分" measured. "首杀" honor. Could say "拿了首杀但第9". No assistant intro.
  - Keep it concise.

"## 战术笔记" full notes.md text. It is private notes; can update old notes. Need write full notes including new strategy, assumptions, validation metrics. Should not be too long; but "全文". We can structure bullets. Note does not need to repeat whole code but key facts. Include map-specific reminders? The next round maps same sequence (十字要塞, 砖墙迷宫, 空旷狙击场, 四象限据点), FFA 4 games 5400 frames. Wait prompt says "下一轮模式 ffa · 自由混战，共 4 局" and map order same. The first round was ffa 4 maps? Yes stats. Notes can include:
  - Core: survival first. Trace bullets up to 0.85s with one bounce; evaluate 16 directions x forward/reverse full arcs; evade if baseline clearance <38 and candidate +3.5; always move (nav 0.42–1 throttle turning).
  - Tactical: 16 angles x 3 radii; avoid LOS >2 / enemy aim lines, prefer 1 or 0 LOS, open mobility, not mud; sticky 2.5; arrival penalty.
  - Pickups priority shield 30, rapid 32, heal missing*? maybe code values; we'll write actual pickup scoring values.
  - Aim: direct constant-velocity lead + bank + brick; kill/low hp focus; fire aligned tolerance.
  - Unstick: 9 frames low displacement → choose free heading 24/44/66 probes, rotate in place then move 0.9 for ≤36 frames.
  - Assumptions to test: 40Hz sim vs engine 60Hz; reverse arc candidate; bank shot value; whether avoiding LOS sinks kills.
  - Metrics: avg survival, damage taken, hit rate, pickups, zone damage, stuck ratio, bounce hits, kills.
  - Match observations: previous 4 deaths at 4.2/6.7/10.8/14.1s, 400 dmg taken, 45 shots 13 hits, 170 dealt, zone 0, stuck 0.09%. Maybe include in notes for context.
  - Keep notes as internal; okay.

"## 赛后发言" max 24 chars for say? The post-race speech to lounge maybe no explicit length? The rules say 车载无线电 say 每次最多24字; "## 赛后发言"发到休息室, one or two sentences. The user asks write one or two sentences; could be >24? The in-game say limit is 24 chars, but the post-race speech in rest lounge maybe no limit? "赛后发言发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字。" So likely keep within 24 Chinese characters. We'll write a witty line ≤24 chars. E.g., "上轮被弹幕追着跑，这轮先学会拐弯再找人算账。" Count: 上1轮2被3弹4幕5追6着7跑8，9这10轮11先12学13会14拐15弯16再17找18人19算20账21。22 -> 22 chars incl punctuation? Chinese count maybe 22. Good. Or name gemini-helium? "gemini-helium 两发送我走，这轮先学会拐弯再点名。" That includes English name length maybe >24. The prompt says can name who ambushed; but say max 24 chars. Better not risk. Could say "连吃四发才学会拐弯，下把别站我炮口前。" Count ~18. Or "上轮死在拐弯前，这轮先拐弯再找人算账。" 19. Nice and relevant. "首杀拿了，命没保住；这轮先拐弯再点名。" Count 17. Good. Avoid naming specific? Could mention gemini-helium but char budget with English 13+... "Helium 两发带走我，下把拐弯见。" ~19 Latin? Radio 24 chars counts chars, maybe 22. But I'd keep generic and slightly playful. Choose "首杀拿了，命没保住；这轮先拐弯再点名。" 20 chars. Fine.

Now code. Let's write full controller in a structured, careful way. I'll simulate parts mentally for syntax and logic.

Top-level:
```
function _clamp(v,a,b){...}
function _normAng(a){...}
function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  ...
```
Need ensure `state` maybe undefined when accessing. We already `const me = state && state.self`; if state null, return. Then `state.arena` okay if state non-null. Fine.

Constants:
```
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
```
`arena.tiles` may give `mudSpeedScale` etc. Use fallback from `modeConfig`? Not necessary but can use `state.modeConfig && ...`. The prompt says arena.tiles includes. Could safely:
```
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;
```
- `arena.tiles` may have `tiles`? In prompt arena.tiles has fields. Fine.

Terrain build:
```
  const blocked = new Uint8Array(n);
  const tileType = new Uint8Array(n);
  const moveCost = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const row = grid[r] || [];
    const drow = dur && dur[r] ? dur[r] : null;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const t = row[c] | 0;
      tileType[idx] = t;
      let blk = 0;
      if (t === T_STEEL) blk = 1;
      else if (t === T_BRICK) {
        const dVal = drow && drow[c] !== undefined ? drow[c] : 1;
        if (dVal > 0) blk = 1;
      }
      blocked[idx] = blk;
      if (blk) moveCost[idx] = 99;
      else if (t === T_MUD) moveCost[idx] = 1 / mudScale;
      else if (t === T_BOOST) moveCost[idx] = 1 / boostScale;
      else moveCost[idx] = 1;
    }
  }
```
If `dVal` could be undefined for brick? old treated undefined => blocked. Good.
Note if T_STEEL and T_BRICK numbers overlap? no.
`terrainSpeedAt(px,py)`:
```
  function terrainSpeedAt(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return 0;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return 0;
    const idx = r * cols + c;
    if (blocked[idx]) return 0;
    const t = tileType[idx];
    if (t === T_MUD) return mudScale;
    if (t === T_BOOST) return boostScale;
    return 1;
  }
```
If speed 0 on blocked due floating point, simulation handles with maybe tiny/0; fine.

`pointBlocked`, `circleBlocked`, `segClear`, `fastLos`, `bulletClear`:
- We need `grid`/`blocked` built. Fine.
- pointBlocked:
```
  function pointBlocked(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return true;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
    return blocked[r * cols + c] === 1;
  }
```
- circleBlocked as old; boundary check `<0` etc.
- `segClear` as old. Need if len=0 returns true. Use `skipEnd || 0`.
- `fastLos(x1,y1,x2,y2)` step 10 from i=1..steps; if pointBlocked return false.
- `bulletClear` calls `segClear(x1,y1,x2,y2,bulletR,0)`. If me close to wall less than bulletR? tank center min 18 from wall due collision; fine. If target predicted point inside wall? It shouldn't be unless enemy moves into wall in 1.6s; line check may fail; good.
- `nearestWalkableCell(c0,r0,maxRad)` as old. If c0/r0 out-of-range clamp. If !blocked return. Search square radius. If none, scan all. Return null if no cells. Good.

Rules version:
```
  const rulesVersion = state.rulesVersion !== undefined ? state.rulesVersion : (rules.rulesVersion || 0);
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) { ... }
  memory.rulesVersion = rulesVersion;
```
Reset fields: path, goal, pathIdx=0, planTick=-999, forceReplan=true, faces=null, targetId=null, evadeHeading=null, unstickUntil=0, stuckFrames=0, prevX undefined. Note memory persists per match; clearing good.
- rulesVersion could be same across matches but memory reset per match per spec; okay.

Zone:
```
  const zone = state.zone || {};
  const zx = zone.x !== undefined ? zone.x : W/2;
  const zy = zone.y !== undefined ? zone.y : H/2;
  const zr = Math.max(1, zone.radius !== undefined ? zone.radius : Math.hypot(W,H));
  const safeMargin = Math.min(48, zr * 0.36);
  const safeR = Math.max(0, zr - safeMargin);
```
Wait if zr=55 -> safeMargin=19.8, safeR=35.2. good. Initial 665.7 -> margin 48, safeR=617.7. old was 607.7 with margin 58. Fine.
Maybe use `zone.radius` could be 0 if not active? At start active; if zone.radius 0? Use 1? If arena large initial? rules say active. If radius undefined and no zone? fallback diagonal. Good.

Enemies/pickups/bullets arrays.

SIM constants:
```
  const SIM_DT = 0.025;
  const SIM_N = 34;
```
0.85s.

Build dangerous trajectories:
```
  const maxThreatDist = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 60; // ~360*.85+105*.85+60=455
```
Actually bulletSpd from rules=360, tankSpeed=105 ->392.5+60=452.5. Good.
```
  function isHostile(b) { ... }
```
Need bullets maybe `b.team` etc. Friendly fire false; all non-self hostile? Wait in FFA all other bots are enemies, yes. But there could be boss/allies? mode ffa, no. Use `b.owner === me.id` skip; `me.team !== undefined && b.team === me.team` skip; `me.botId && b.botId === me.botId` skip. Good.

Trace function uses blocked etc. We cannot easily define before threats? fine closures.

```
  const threats = [];
  for (let i=0; i<bullets.length; i++) {
    const b = bullets[i];
    if (!b || !isHostile(b)) continue;
    const vx = b.vx || 0, vy = b.vy || 0;
    if (vx*vx + vy*vy < 400) continue; // bullet speed 360^2 huge; moving slow none
    const d0 = Math.hypot(b.x - me.x, b.y - me.y);
    if (d0 > maxThreatDist) continue;
    const tr = traceBullet(b);
    // compute min distance to current me among alive points
    let minD = 999;
    for (let k=0; k<=SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k]-me.x, dy=tr.ys[k]-me.y;
      const dd = dx*dx+dy*dy;
      if (dd < minD) minD = dd; // compare squared if store; use sqrt after
    }
    // Actually minD squared; compare against threshold
    tr.minStatic2 = minD;
    if (minD < 155*155) threats.push(tr);
  }
```
Wait filtering `minD < 155^2`: a bullet passing far from current me but our path in 0.85s moves ≤88px; collision needs within 21; if min static >155, can't be collision even if we move straight toward it (155-88=67 >21). For evading, bullets that pass at 100px from current position but our nav path curves toward them could matter: included. Bullets 150px away static maybe included though harmless (max movement 88, gap 62). Fine.
  - However if we are currently moving via inertia? State velocities; but our simulation starts from current position. Good.
  - Danger map should mark bullet lanes for bullets within ~350? If minStatic >155, they don't threaten in 0.85s; planning path 0.15s; ignore. Good.
  - `traceBullet` computes `al` as Uint8Array; good. Must define before use. Function declarations hoist within think? Function declarations are hoisted; but traceBullet closes over maxBounces etc. defined. Fine.
  - Bullet trace maybe if bullet spawns behind brick? no.
  - Note bullet might already have `bounces` 0 and `maxBounces` undefined; we set maxBounces rules. Good.
  - `b.maxBounces` could be 0? use !== undefined. Good.

Danger map:
```
  const danger = new Float32Array(n);
  function addDanger(x, y, w) {
    const c = Math.floor(x/tile), r = Math.floor(y/tile);
    if (c<0||c>=cols||r<0||r>=rows) return;
    const idx = r*cols+c;
    if (!blocked[idx]) danger[idx] += w;
  }
  for (let ti=0; ti<threats.length; ti++) {
    const tr=threats[ti];
    for (let k=1; k<=SIM_N; k++) {
      if (!tr.al[k]) continue;
      addDanger(tr.xs[k], tr.ys[k], 1.3 * (1 - k/(SIM_N+2)));
    }
  }
  // enemy aim rays
  for (let ei=0; ei<enemies.length; ei++) {
    const e=enemies[ei];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const ca = Math.cos(et), sa = Math.sin(et);
    for (let d=24; d<=380; d+=24) {
      const x=e.x+ca*d, y=e.y+sa*d;
      if (pointBlocked(x,y)) break;
      addDanger(x,y,0.45*(1-d/420));
    }
  }
```
- Danger map could have danger on my current cell; A* starts there; okay.
- Note bullet traces with bounces reflect; accurate enough.
- Could include enemy aiming at me predicted lane from enemy through me? turret ray already.

`buildFaces`:
```
  function buildFaces() {
    const fs = [];
    fs.push({vertical:true,pos:0,lo:2,hi:H-2});
    ...
    for r,c:
      idx...
      if (tileType[idx] !== T_STEEL) continue; // only steel faces
      const x0=c*tile, y0=r*tile;
      if (c>0 && !blocked[idx-1]) fs.push(...)
      ...
    return fs;
  }
```
Note if adjacent cell outside? We add boundary faces separately; for steel at boundary, c=0, adjacent left outside not represented; boundary face at x=0 already covers. Good.
Face lo/hi: old uses y0+2 to y0+tile-2; for corridor collision, bullet bounces near edges? Fine. Could use 3 to tile-3. Use 2.

`nearestWalkableCell`: old loops 2R+1 squared; R up to 8. fine.

`plan()`:
- Set `memory.planTick = tick; memory.forceReplan=false; memory.faces = buildFaces();`
- Compute `bestGoal`:
  - if tie, first. If distance from center > zr - 10? Use `if (Math.hypot(me.x-zx, me.y-zy) > zr - 15)` then urgent zone goal toward center. Old used > zr - 12; if outside near boundary, head inward. Let's set `if (distC > zr - 14)`: goal at angle from center through me, at radius `max(0, Math.min(safeR * 0.6, zr * 0.35))`. For final zr=55, safeR 35 -> min(21,19.25)=19.25; good. For initial if bot spawns near outside (distC > 651), immediately rush in. Good.
  - else pickups and tactical.
- Pickup scoring:
  ```
  function pickupValue(p) {
    if (!p) return 0;
    const type = p.type;
    if (type === 'heal') {
      const missing = Math.max(0, maxHp - (me.hp || 0));
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * 0.4); // up to 40
      if (me.hp < maxHp * 0.45) v += 18; // low hp bonus
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 4 : 30; // if already shield, skip/low
    if (type === 'rapid') {
      const rem = me.rapid || 0;
      if (rem > 0) return rem < 1.5 ? 8 : 0;
      return 32;
    }
    return 0;
  }
  ```
  - Note `me.rapid` could be boolean? Prompt says `rapid` field; likely remaining seconds or boolean? State fields include rapid; old treated as remaining time. Maybe `rapid` is number seconds? It says pickups rapid 缩短冷却至50%持续8秒; field rapid likely remaining time. Use as old: `const rem = me.rapid || 0;` if boolean true -> 1; old `rem <1.5 ? 8 : 0` would value 8 while active; okay. For code maybe numeric. Fine.
  - Should heal at missing small be skipped? missing 10 -> 10 value; worth if nearby; scoring 2.2*10=22. Good.
  - Pickup scoring:
    ```
    for p of pickups:
      if (!p || p.x === undefined) continue;
      const val = pickupValue(p);
      if (val <= 0.5) continue;
      const ed = Math.hypot(p.x-me.x, p.y-me.y);
      if (ed > 520) continue; // don't cross whole map? Maybe 600. Top bots pick up 9; map 1120. Use 520.
      const pc=..., pr=...
      if (pointBlocked(p.x,p.y))? pickup might be at wall line; use cell center? calculate pidx; allow even if cell marked blocked? pickups not in walls. If pidx blocked skip.
      let sc = val * 2.2 - ed * 0.06 - zonePenalty(p.x,p.y) - (danger[pidx]||0) * 0.55;
      // contested:
      let minEnemy = 999; for e enemies d...; if minEnemy < 70 sc -= 18; else if <140 sc -= 7;
      // low hp: heal priority; rapid/shield maybe still
      if (val > 30) sc += ...
      if (prev goal pickup same) sc += 3;
      if (!zone.active? ignore)
      // pickup outside current zone? if cell distance > zr - 6 skip? If very valuable maybe risk? We can skip if outside zr because zone damage.
      const pcd = Math.hypot(p.x-zx, p.y-zy);
      if (pcd > zr - 4) sc -= 50; // likely skip
      if (sc > bestScore) ...
    ```
    `zonePenalty(px,py)`:
    ```
    const dc=Math.hypot(px-zx,py-zy);
    let pen=0;
    if (dc > safeR) pen += (dc-safeR)*0.25;
    if (dc > zr-6) pen += 60 + (dc-zr)*2;
    return pen;
    ```
    Pickup values: shield 30*2.2=66; at distance 400 =>66-24=42; likely chosen over tactical ~10. Good. It will chase pickups aggressively. Is that wise? Top bots pick up 4-9, yes. But chasing a shield 520px away early could expose; distance penalty 31, contested penalty; score 35. Maybe still worth. To reduce suicidal rushes across map, use `val*1.7 - ed*0.09`; shield 51 - at 400 36=15; comparable to tactical 10. Hmm. Top bots pick up 5 times in 4 matches ~1.25/match; not huge. Our old picked 1 total, underperforming. New should aim ~2-4 per 4 matches. Use `val*2.0 - ed*0.075`. Shield 60-30=30 at 400. Good. In early game hot center, likely worth. We'll add contest penalty.
    `ed > 560` skip.
  - Should we avoid pickup if outside zone returning? `pcd > zr-4` skip/harsh; initial pickups at 220/360 within 665. Good.
  - Tactical candidates:
    ```
    const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
    const radii = [0.40, 0.70, 0.94];
    const angN = 16;
    const seen = new Uint8Array(n)? // allocating each plan; fine or object
    for each rad, k:
      const a = k * 2π / angN; // fixed
      const gx = zx + cos(a)*safeR*rad, gy=...
      addCand(gx,gy)
    addCand(zx,zy)
    ```
    Wait addCand maps point to cell center: `const c = Math.floor(x/tile), r=...` inside boundaries. If x exactly W, clamp? points within zr<=665 from center 560 -> x can 1225 > W? Wait W=1120, center 560, initial radius 665.7; safeR=617.7, outer ring*0.94=580.6, x ranges -20.6 to 1140.6! Some ring points outside arena. `addCand` should skip if cell outside; old `if c<0||c>=cols... return`. That means some outer ring points unavailable. That's correct; arena boundary limits. But zone can extend outside arena corners? Initial radius 665.7 around (560,360) indeed extends beyond top/bottom (360-665=-305) and left/right (560-665=-105, 1225>1120). Arena is 1120x720; circle radius 665 covers entire arena and beyond. safeR 617 still extends beyond top/bottom, x ±617. Many outer ring cells skipped; fine. Early tactical positions within arena. Maybe use radii 0.3,0.55,0.8 to keep more points inside; outer 0.94*617=580, y 360±580 -> -220/940, outside. Only angles near horizontal fit; some points map outside. It's okay; addCand skips. But to get positions near top/bottom (safe within zone), need candidates at y near 0 or 720: radius max 360 vertically, fraction 0.58 of safeR. Rings 0.4 (247),0.7(432),0.94(580) skip top but 0.4/0.7 give vertical 247/432; 432 exceeds top boundary for vertical; so only 0.4 ring gives top positions at y113/607; other angles with y offset <=360 for many. 16 angles: at 90° outer 432 skipped; at 67.5° y offset 399 skip; at 45° y409 skip; only angles with sin<0.83 -> many. Still covers. Maybe add radii [0.35,0.62,0.9] and also. fine. Use 16 angles.
    - Candidate cell center: using cell of point; different adjacent points may map same cell; dedupe `seen[idx]`. But what if point falls in blocked cell wall? addCand old skips entirely rather than snapping to nearest walkable; many ring cells blocked in maze. 16×3=48 points, some skip; sufficient. Could improve by checking nearest walkable cell within 1 if blocked to find adjacent cell near that ring point. Old skipped; in maze maybe all ring points land in walls? 48 points, likely some open. To be robust, if blocked, search nearest walkable cell up to 2 cells and use its center if within safe range. Let's implement:
      ```
      let cc=Math.floor(x/tile), rr=Math.floor(y/tile);
      if (cc<0||cc>=cols||rr<0||rr>=rows) return;
      if (blocked[rr*cols+cc]) {
         // try nearby 3x3? find nearest walkable within 2
         let found=null,bd=1e9;
         for dr=-2..2, dc=-2..2 if walkable and dist from point to center < ...; choose nearest center to (x,y)
         if (!found) return; cc=..., rr=...
      }
      idx=...
      ```
      This maps ring points to nearest open cell center. Great. Use radius 2. Dedup. Then check cell center zone distance. 
      However if ring point inside big wall block, nearest walkable cell within 2 might be on far side; still within zone; okay.
    - `safeR` ring positions may fall outside arena; skip before snapping. If point near outside but cell inside? clamp? e.g., x=-10 skip; good.
    - Zone check `const dCz = Math.hypot(cx-zx, cy-zy); if (dCz > safeR + tile*0.55) return; if (dCz > zr - 10) return;` Need ensure final cell centers 28.3: safeR=35.2, +22=57.2; zr-10=45, 28.3<45. Good. Initial outer ring cell center can be up to safeR+22=640; zr-10=655; allowed. That leaves 15px margin inside zone; safe. If safeR small < cell center? The `addCand(zx,zy)` may map to nearest; final center cells distance 20/28; allowed. Good. Use `if (dCz > zr - 8) return;` final 47; 28 fits; initial 657; okay.
    - `prevTac`: tacticalScore sticky based on prev goal; if prev goal was pickup? no.
    - `tacticalScore(px,py,idx,prevTac)` as designed. Let's flesh with numeric scales.
      ```
      function tacticalScore(px, py, idx, prevTac) {
        const dSelf = Math.hypot(px - me.x, py - me.y);
        let s = -dSelf * 0.006;
        if (dSelf < 50) s -= 6;
        if (dSelf < 24) s -= 8;
        s -= Math.min(danger[idx] || 0, 10) * 0.35;
        // terrain
        if (tileType[idx] === T_MUD) s -= 1.2;
        else if (tileType[idx] === T_BOOST) s += 0.8;
        // enemies
        let near = 1e9;
        let crowdPen = 0;
        let losCount = 0;
        let losPen = 0;
        let losOneDist = 0;
        for each enemy:
           if dead skip
           const dx=e.x-px, dy=e.y-py;
           const d=Math.hypot(dx,dy); if d<near near=d;
           if (d < 250) crowdPen += (250 - d) * 0.035; // 12 enemies max 87? at d=50 7 each; too high but okay; maybe cap
           if (d < 430) {
              // fast LOS
              if (fastLos(px,py,e.x,e.y)) {
                 losCount++;
                 if (d < 260) losPen += (260 - d) * 0.012;
                 if (losCount === 1) losOneDist = d;
                 // enemy aiming near candidate
                 const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
                 const toCand = Math.atan2(py - e.y, px - e.x);
                 if (Math.abs(_normAng(et - toCand)) < 0.22) losPen += 1.6;
              }
           }
        }
        s -= crowdPen; // careful if many enemies crowd all candidates; relative.
        s -= losPen;
        if (near < 150) s -= (150 - near) * 0.25;
        else if (near > 260) s += Math.min(6, (near - 260) * 0.02);
        if (losCount === 0) s += 1.0;
        else if (losCount === 1) s += 2.0;
        else if (losCount === 2) s += 0.2;
        else s -= (losCount - 2) * 2.0;
        // open mobility
        let open = 0;
        for k=0..7:
           a = k*π/4;
           if (!circleBlocked(px + cos(a)*36, py + sin(a)*36, tankR - 4)) open++;
        if (open < 3) s -= (3 - open) * 3.5;
        s += Math.min(open, 6) * 0.15;
        if (prevTac) {
           const dp = Math.hypot(px - prevTac.x, py - prevTac.y);
           if (dp < 70) s += 2.4;
        }
        // distance to pickups? no
        return s;
      }
      ```
      Check magnitudes for open map at ~200 from enemies:
      - dSelf ~50 => -0.3; crowdPen with 5 enemies at 200: 5*50*.035=8.75; losPen: each (60*.012=.72)*5=3.6; LOS count penalty -6; near~150-260; open 8*0.15=1.2; total -17. Candidate far from enemies maybe dSelf 200 => -1.2; crowd 2 enemies at 250=.0; losCount 2 => .2; open 1.2; near bonus 6 => +6.2. It will choose far side away from enemies, good. In final zone all candidates near, relative still. In maze no LOS, crowd maybe; safe.
      - `fastLos` from candidate to enemy is symmetric (no facing); good.
      - Maybe using `circleBlocked` for open probes with radius tankR-4=14; center cells 20px from wall; probe 36px toward wall center at 56px into adjacent wall? circleBlocked at 36 from center with rad14 enters wall cell if adjacent is wall: 36-14=22 >20, yes blocked. If open direction, not. Good.
      - LOS to enemies can be blocked by the candidate's own? candidate open.
      - For 12 enemies, fastLos loops per candidate; 48*12=576 calls; each up to 43 sample steps; fine.
    - Add center `addCand(zx,zy)` maybe blocked by pickup or wall; snapped.
    - What if all candidates filtered due zone? fallback nearest center. Shouldn't.
    - `prev` from memory.goal; pickup not prevTac.
    - When urgent zone (distC > zr - 14): bestGoal zone at inner point; no tactical/pickup. Good. But if being shot while entering, evasion handles.
    - Need calculate `zonePenalty` for pickups; define function maybe outside plan.
  - After choosing bestGoal:
    - If pickup and val; we don't store val.
    - Fallback if !bestGoal: nearest center.
    - Find path:
      ```
      let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y);
      if (path && path.length) path = smoothPath(path, me.x, me.y);
      if (!path || !path.length) { fallback center path; }
      memory.goal = bestGoal;
      memory.path = path && path.length ? path : [{x:me.x,y:me.y}];
      memory.pathIdx = 0;
      ```
      In old code, if path null, tries center. We'll do:
      ```
      if (!path || !path.length) {
         const nb = nearestWalkableCell(Math.floor(zx/tile), Math.floor(zy/tile), 8);
         if (nb) {
           const gx=(nb.c+0.5)*tile, gy=(nb.r+0.5)*tile;
           let p2=findPath(me.x,me.y,gx,gy);
           if (p2&&p2.length) { p2=smoothPath(...); if (p2&&p2.length) { path=p2; bestGoal={x:gx,y:gy,kind:'zone'}; } }
         }
      }
      if (!path || !path.length) {
         // fallback direct? if me not blocked, path=[{x:me.x,y:me.y}]
         memory.path = [{x:me.x,y:me.y}];
      } else memory.path=path;
      ```
      If path still null, nav move 0; stuck? lastMove 0 not counted; could remain forever. But A* should find path to nearest center; very unlikely null. Fine.
    - `memory.pathIdx=0; memory.goal=bestGoal;`
    - Note if `bestGoal` is pickup and path find snapped target cell; path still okay.
  - `findPath` function uses `danger` closure; defined before plan. Good. It can access `safeR`, `zr`.
  - Potential bug: `seen` as Uint8Array(n) allocated inside plan; fine.
  - Goal sticky `prevTac` from old goal; if goal kind tactical and within; good.
  - Old goal might be `zone` (urgent) not tactical; no sticky. Fine.

Let's write `findPath` carefully with 4-neighbor and A*. Could reuse old but need terrain/hazard. Let's code:

```
  function findPath(sx, sy, tx, ty) {
    let sc = _clamp(Math.floor(sx / tile), 0, cols - 1);
    let sr = _clamp(Math.floor(sy / tile), 0, rows - 1);
    let gc = _clamp(Math.floor(tx / tile), 0, cols - 1);
    let gr = _clamp(Math.floor(ty / tile), 0, rows - 1);
    let exactX = tx, exactY = ty;
    if (blocked[sr * cols + sc]) {
      const nb = nearestWalkableCell(sc, sr, 6);
      if (!nb) return null;
      sc = nb.c; sr = nb.r;
    }
    let goalSnapped = false;
    if (blocked[gr * cols + gc]) {
      const nb = nearestWalkableCell(gc, gr, 8);
      if (!nb) return null;
      gc = nb.c; gr = nb.r;
      exactX = (gc + 0.5) * tile;
      exactY = (gr + 0.5) * tile;
      goalSnapped = true;
    }
    const sidx = sr * cols + sc;
    const tidx = gr * cols + gc;
    if (sidx === tidx) {
      const out = [{ x: (sc + 0.5) * tile, y: (sr + 0.5) * tile }];
      if (!goalSnapped) {
        // append exact point? For tactical exact is cell center; for pickup exact might be near wall.
        if (Math.hypot(out[0].x - exactX, out[0].y - exactY) > 2) {
          // only append if circle clearance from cell center to exact? steering could handle direct approach separately.
          // For now append exact; steering may go near wall but pickup triggers first; for tactical exact=cell center no issue.
          // But smoothing? findPath returns raw; smoothPath will test clearance to exact, and if fails will stop at cell center? Let's see smoothPath might not include exact if no clear segment. It starts with cell center and tries farthest raw[j]; if j=last exact and fails, far stays i (cell center?) Wait raw[0]=cell center, last=exact; when looking from cell center, if line blocked by radius, it chooses far=0, adds cell center, then next i=last; from cell center? cx updated to cell center, i=1; tries exact from cell center, fails, far=1? Let's trace: while i<len, maxJ=i+10; found false; if !found far=i; out.push(raw[i]) regardless clear! Hmm old smoothing always adds raw[far] even if not found; it doesn't reject exact. It would add exact point. Then steering may grind wall. For pickup, exact approach handled separately; maybe don't append exact in findPath, only cell centers. The steering direct pickup branch handles final approach if clear. For tactical goal exact is cell center anyway. For zone goals exact center. So never append exact beyond cell center. That simplifies. 
        }
      }
      return out;
    }
    ...
  }
```
Wait path goals like pickup exact not appended means path ends at pickup cell center. Direct pickup approach handles once within 80. For pickups near wall, cell center might be up to 28px from pickup -> auto collect radius 30. Good. For pickups at coordinates on cell boundary, cell center up to 28.3; auto pickup triggers when center within 30; path stops at 28.3, should collect. If `stopD` direct approach uses 22, even better. So ignore exact target; just use cell center. But should we return cell center for target when target is in open cell but not center? Steering will go to cell center, fine. For bank? no. Good. We then don't need exactX/exactY at all. Simplify path target is goal cell center; but steering direct pickup branch overrides within 80. For tactical, goal.x is cell center anyway. For urgent zone goal (inner point), cell center may be slightly off; fine. For goal cells on grid boundary center of correct cell. Good.
   - However when target itself is in an open cell and we're in same cell, path returns cell center; pickup near edge maybe 28px away, direct approach within 80. Good.
   - So findPath returns cell centers only; goal stored at original bestGoal for sticky/arrival; path ends at cell center. Arrival detection uses path end within 8 → forceReplan; for tactical bestGoal equals cell center; pickup goal differs but direct approach handles. When path end reached but pickup wasn't collected (distance >30 from cell center? cell diagonal max 28.3 so auto collect should have triggered before; okay). Fine.
   - For smoothing: raw path array cell centers. Guarantee at least one point. Good.
   - Need goal cell if blocked: nearestWalkableCell returns cell; goal.x/y not updated to snapped cell; direct pickup branch maybe tries to pickup across wall if goal is in blocked cell but pickup shouldn't. For tactical we don't include blocked cell centers (we map to walkable). For urgent zone inner point may cell blocked; findPath snaps; goal.x/y remains original possibly blocked; path handles. Arrival forceReplan uses path node. Fine.
- A* hazard computation:
  ```
    const hazard = new Float32Array(n);
    for r,c:
      const idx...
      if (blocked[idx]) continue;
      const x=(c+0.5)*tile, y=(r+0.5)*tile;
      const dc=Math.hypot(x-zx,y-zy);
      let h=0;
      if (dc > zr - 10) h += 7 + (dc - (zr-10))*0.5;
      // if dc > safeR? maybe not strongly; paths can be near boundary
      h += Math.min(danger[idx], 8) * 0.85;
      for enemies:
         const ex=e.x-x, ey=e.y-y; const d2=...
         if (d2 < 58*58) h += (58 - Math.sqrt(d2)) * 0.075;
      hazard[idx]=h;
  ```
  Wait adding zone hazard only outside zr-10; paths to goal inside won't cross boundary. Good.
  - Enemy hazard: cells within 58 of enemies get cost; but if an enemy sits on the only corridor, path might still traverse with penalty; fine. Could also add danger from enemy aim rays in danger map.
  - `Math.sqrt(d2)` inside loops; use d2 thresholds and approximate; fine. Could store distance sqrt only if within. 504*12=6k, okay.
- A*:
  - Use typed arrays as old. `gScore` Float32Array? old Float32Array; fill Infinity. `parent` Int16Array; n max 504 fits. `closed` Uint8Array. `heapI` numbers, `heapF`.
  - Step cost: `moveCost[ni] + hazard[ni]`. `moveCost` per cell (1,1.82,.69). Good.
  - Heuristic: Manhattan * 0.69 (minimum cost per cell is boost 0.69; admissible if boosts; yes). Could be weak but small.
  - Start g 0. H. Pop. Good.
  - Need use `closed[cur]` check; if found break. Path reconstruct.
  - Return path of cell centers from start to goal.
  - Note if start cell is blocked due collision and snapped to nearby cell, raw path starts at snap cell center; smoothing from actual me position might cut wall? smoothPath starts from sx,sy actual, and checks clear to raw[j]; so it can only jump if circleClear; if actual overlaps wall? Physics won't. Fine.
- `smoothPath(raw, sx, sy)`:
  ```
    if (!raw || !raw.length) return raw;
    const out=[];
    let cx=sx, cy=sy;
    let i=0;
    const clearR = tankR - 1.5;
    while (i < raw.length) {
      let far=i;
      const maxJ=Math.min(raw.length-1, i+12);
      let found=false;
      for (let j=maxJ;j>=i;j--) {
        if (segClear(cx,cy,raw[j].x,raw[j].y, clearR, 0)) { far=j; found=true; break; }
      }
      if (!found) far=i; // should not happen if raw[i] reachable; maybe from actual position raw[0] not clear due being on path? keep
      const p=raw[far];
      const last=out.length?out[out.length-1]:null;
      if (!last || Math.hypot(last.x-p.x,last.y-p.y)>0.5) out.push({x:p.x,y:p.y});
      cx=p.x; cy=p.y;
      i=far+1;
    }
    return out;
  ```
   - If actual me to raw[0] not clear (possible if start cell center blocked? no) then far=i anyway; adds node. Fine.
   - ClearR 16.5; corridor width 40; path cell center -> line along corridor; circle clear; good.
- `buildFaces` & bank functions as above.

Now path planning `plan` needs `zonePenalty` function defined before. Let's define helper functions before plan:
- `zonePenalty(px, py)`
- `pickupValue(p)`
- `tacticalScore(px, py, idx, prevTac)`
- `buildFaces`, `findBankShot`, `findBrickAttack`, etc.
Order of function declarations doesn't matter much due hoisting within think; all are function declarations. Closures fine.
- `fastLos` defined before tacticalScore called at runtime. fine.

Let's think about `tacticalScore` `fastLos` candidate-to-enemy: use `fastLos(px,py,e.x,e.y)`. At candidate cell center in open, from cell to enemy center. Could be line grazing walls; step 10; okay. If enemy is in adjacent cell behind wall, fastLos false.
- We should exclude enemies that are dead (`hp<=0`); note enemies list only alive per spec, but filter.
- Enemy `hp` may be undefined? not.
- LOS count to enemies behind candidate? symmetric. Good.
- For `losPen` we should only count enemies within 430; if enemy is behind a brick wall, false. good.
- If candidate is at 430+ from all, losCount=0; +1.0. It might be safe but far. Good.
- Need avoid choosing a distant cell inside enemy cluster due LOS false? near/crowd penalize.
- `crowdPen` with many enemies could be huge; all candidates near final zone crowded, relative.
- `near` initial 1e9; if no enemies, near>260 adds cap 6; fine. `losCount` etc.
- `open` loop uses circleBlocked with rad 14; cell center near wall gives blocked direction, open count fewer; at center of 40 corridor, perpendicular walls are 20px away, probe 36 in that direction: circle at 14 reaches 22 beyond center into wall (20) → blocked, so corridor cells have 2 blocked directions, open=6. Fine. Corner cells maybe 4. Good. Not penalized heavily.
- Zone check in addCand: if cell center `dCz > safeR + tile*0.55` maybe outer ring quantized to cell center farther by up to 28px; allow? `safeR + 22`; at initial fine, at final safeR 35 +22=57 > zr=55, would allow cell center 28 only, fine. Then explicit `if (dCz > zr - 8) return;` final 47 >28. Good.
- `safeR` ring radii: if safeR < 20, radii still; final 35 => rings 14/24.5/32.9. Fine.
- `bestScore` for tactical vs pickup: pickup scores around 20-50; tactical around -20..+10. Good.
- Urgent zone override: if `distC > zr - 12` maybe rush in; but if enemies are outside? Safety. Use `zr - 14`. At tick 0 distC might be > initial 665? Bot spawn within arena, max distance from center to corner = sqrt(560^2+360^2)=665.7, exactly = radius! Some spawns at corners; zone radius initial 665.7. `distC > zr - 14` triggers for corner spawns, rushing inward. Good. If at center dist 0 no.
- Zone target radius: `Math.max(0, Math.min(safeR * 0.55, zr * 0.3))` maybe at initial zr 665, safeR 617 => min(339,199)=199; rush toward 199 from center, okay. At final zr 55, safeR 35 => min(19.3,16.5)=16.5; inside. Angle = atan2(me.y-zy, me.x-zx). Goal = center + direction*r. If distC 0, ang=0. Good.
- Pickup scoring `zonePenalty`: if pickup outside zr-6, penalty 60; likely skip unless value huge (heal 58*2=116-...). If outside by 100, penalty 60+... skip. Good.
- `pickupValue` low hp: `me.hp < maxHp*0.45` adds 18. Then value up to 58, score 116*? Might aggressively get heal. Good.
- `rapid` if active: if `rem > 1.5` return 0 (skip; old same), if rem <=1.5 return 8; we can simply 0 unless rem <1.2? 8 low; fine. Actually pickup might refresh rapid; if active with 6s left, picking it now wastes; return 0. If rem <1.5, maybe 10. Use.
- `shield` if already shield: `return 0` (can't stack; auto pickup might pick it anyway? field says shield blocks one and doesn't stack; picking while shield already active may be wasted). Old returns 0? old `(me.shield||0)>0 ? 0 : 26`; yes. Use 0.
- `heal` if missing 0 skip. Good.
- Auto pickups will trigger if path passes over; our planner may skip picking shield if active. fine.

Potential bug: `me.rapid` could be boolean; `(me.rapid || 0)` true =>1; `rem > 1.5` false; return 8, might chase rapid while active when true. Not big. Could treat boolean: `const rem = typeof me.rapid === 'number' ? me.rapid : (me.rapid ? 8 : 0);` Then if true rem 8 >1.5 skip. Let's do that for accuracy. Similarly shield number.

Now function `traceBullet` uses `maxBounces` and `blocked`. Need declared before calls; function declaration hoisted; fine. But inside loops calling `traceBullet` closures use W/H etc. Good.

Let's code `traceBullet` and `threats` after helper functions terrain etc. It uses `T_BRICK`, `maxBounces`, `tileType`, `blocked`.

Important: `blocked` is built per frame. `tileType` values for brick with durability 0 still T_BRICK; when bullet hits that cell, `blocked=0` so no hit; good. `traceBullet` absorb when `blocked` and tileType===T_BRICK. good.
- `traceBullet` if hit a brick cell along x at `(nx, y)`; y current; if bullet radius 3 and grazes corner of brick cell without center entering? not caught; could under-predict absorption. For danger trace, bullets might appear to pass through corners. We use point center; acceptable. Actual bullet uses radius collision; our evasion margin covers. Could sample at nx±? no.

Let's think about initial bullet threat from bullets fired at tick? At tick0 none. fine.

Now write the response sections first? We can draft code then narrative. Need final answer only, no tool calls. Let's compose code in a text block. Before final, let's thoroughly verify code logic and syntax with mental walkthrough.

Let's write the actual code now in analysis (to inspect).

```
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;

  const rules = state.rules || {};
  const consts = state.constants || {};
  const dt = state.dt || consts.dt || 1 / 60;
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : (consts.bounces !== undefined ? consts.bounces : 1);

  const zone = state.zone || {};
  const zx = zone.x !== undefined ? zone.x : W / 2;
  const zy = zone.y !== undefined ? zone.y : H / 2;
  const zr = Math.max(1, zone.radius !== undefined ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(48, zr * 0.36);
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  ... build arrays ...
```
Wait using `state.modeConfig` when state is defined yes. Good.
Do we need `dt`? Not used except maybe. Remove or keep; no lint issue. Keep maybe unused. Fine.

Build arrays:
```
  const blocked = new Uint8Array(n);
  const tileType = new Uint8Array(n);
  const moveCost = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const row = grid[r] || [];
    const drow = dur && dur[r] ? dur[r] : null;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const t = row[c] | 0;
      tileType[idx] = t;
      let blk = 0;
      if (t === T_STEEL) blk = 1;
      else if (t === T_BRICK) {
        const dv = drow && drow[c] !== undefined ? drow[c] : 1;
        if (dv > 0) blk = 1;
      }
      blocked[idx] = blk;
      if (blk) moveCost[idx] = 99;
      else if (t === T_MUD) moveCost[idx] = 1 / mudScale;
      else if (t === T_BOOST) moveCost[idx] = 1 / boostScale;
      else moveCost[idx] = 1;
    }
  }
```
If row is typed array, row[c] works. Good.

RulesVersion reset:
```
  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
    memory.targetId = null;
    memory.evadeHeading = null;
    memory.evadeMode = undefined;
    memory.unstickUntil = 0;
    memory.stuckFrames = 0;
    memory.lastMove = 0;
    memory.prevX = undefined;
    memory.prevY = undefined;
  }
  memory.rulesVersion = rulesVersion;
```
Maybe memory from old version has path etc. Good.

Terrain helpers:
```
  function terrainSpeedAt(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return 0;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return 0;
    const idx = r * cols + c;
    if (blocked[idx]) return 0;
    const t = tileType[idx];
    if (t === T_MUD) return mudScale;
    if (t === T_BOOST) return boostScale;
    return 1;
  }
```
When x exactly W (boundary), returns 0; physics keeps inside. fine.

Point/circle/seg:
```
  function pointBlocked(px, py) {...}
  function circleBlocked(px, py, rad) {
    if (px - rad < 0 || px + rad > W || py - rad < 0 || py + rad > H) return true;
    const minC = Math.max(0, Math.floor((px - rad) / tile));
    const maxC = Math.min(cols - 1, Math.floor((px + rad) / tile));
    const minR = ...
    const rr2 = rad * rad;
    for r...
      for c...
        if (!blocked[r*cols+c]) continue;
        const rx0=c*tile, ry0=r*tile;
        const nx = px < rx0 ? rx0 : (px > rx0 + tile ? rx0 + tile : px);
        const ny = ...
        const dx = px - nx, dy = py - ny;
        if (dx*dx + dy*dy < rr2) return true;
    return false;
  }
```
Check strict inequality: if circle exactly tangent (distance == rad) not blocked; fine.
`segClear` as old. `fastLos`:
```
  function fastLos(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return true;
    const steps = Math.max(1, Math.ceil(len / 10));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (pointBlocked(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }
```
We include end point which is enemy center; enemy in open. Good. Should we start at i=0? candidate is unblocked. no.
`bulletClear`:
```
  function bulletClear(x1, y1, x2, y2) {
    return segClear(x1, y1, x2, y2, bulletR, 0);
  }
```
SegClear start point circle radius bulletR around me; me center at least 18 from walls so clear. Good.

`nearestWalkableCell` old. Need not include `seen` etc.

`zonePenalty`:
```
  function zonePenalty(px, py) {
    const dc = Math.hypot(px - zx, py - zy);
    let p = 0;
    if (dc > safeR) p += (dc - safeR) * 0.25;
    if (dc > zr - 6) p += 60 + (dc - zr) * 2;
    return p;
  }
```
At initial candidate outside safeR but inside zr gets small penalty; used for pickups only. fine.

Now bullet trace and threats. Function declaration:
```
  const SIM_DT = 0.025;
  const SIM_N = 34;
  function traceBulletStub... 
```
Wait `maxBounces` and constants closure. Good.
```
  function traceBullet(b) {
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    const al = new Uint8Array(SIM_N + 1);
    let x = b.x, y = b.y;
    let vx = b.vx || 0, vy = b.vy || 0;
    let bouncesLeft = maxBounces;
    if (b.maxBounces !== undefined) bouncesLeft = b.maxBounces - (b.bounces || 0);
    else bouncesLeft = maxBounces - (b.bounces || 0);
    if (bouncesLeft < 0) bouncesLeft = 0;
    xs[0] = x; ys[0] = y; al[0] = 1;
    let alive = true;
    for (let i = 1; i <= SIM_N; i++) {
      if (!alive) { al[i] = 0; continue; }
      const nx = x + vx * SIM_DT;
      const ny = y + vy * SIM_DT;
      let hitX = false, hitY = false, absorb = false, hitAny = false;
      if (nx < 0 || nx >= W) { hitX = true; hitAny = true; }
      if (ny < 0 || ny >= H) { hitY = true; hitAny = true; }
      if (!hitX) {
        const c = Math.floor(nx / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitX = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitX = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitY) {
        const c = Math.floor(x / tile), r = Math.floor(ny / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitY = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitY = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitAny) {
        const c = Math.floor(nx / tile), r = Math.floor(ny / tile);
        if (c >= 0 && c < cols && r >= 0 && r < rows) {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
            else { hitX = true; hitY = true; }
          }
        }
      }
      if (absorb) { alive = false; al[i] = 0; continue; }
      if (hitAny) {
        if (bouncesLeft > 0) {
          if (hitX) vx = -vx;
          if (hitY) vy = -vy;
          bouncesLeft -= 1;
          xs[i] = x; ys[i] = y; al[i] = 1;
        } else {
          alive = false; al[i] = 0;
        }
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y; al[i] = 1;
      }
    }
    return { xs: xs, ys: ys, al: al };
  }
```
Potential issue: when bullet bounces off steel at x boundary, after reflect we keep x old for this step. In next step, nx = x + (-vx)*dt; moves inward; okay. If hitY at the same time (corner), reflect both; decrement one. Good.
If bullet hits brick, we set alive=false and add no shadow point at wall; threat path ends at previous point; bullets absorbed cannot hurt. fine.
Threat filtering:
```
  const threats = [];
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 80;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b) continue;
    if (b.owner === me.id) continue;
    if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;
    if (me.team !== undefined && b.team !== undefined && b.team === me.team && !rules.friendlyFire) continue;
    const vx = b.vx || 0, vy = b.vy || 0;
    if (vx * vx + vy * vy < 400) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > threatRange) continue;
    const tr = traceBullet(b);
    let min2 = 1e12;
    for (let k = 0; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k] - me.x, dy = tr.ys[k] - me.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min2) min2 = d2;
    }
    tr.min2 = min2;
    // include bullets that can pass within 155px of current position during horizon
    if (min2 < 155 * 155) threats.push(tr);
  }
```
Wait threatRange: bullet path could bounce and come back; total path length <= bulletSpd*0.85=306; our movement <=105*0.85=89; plus 80 =475. Good. If b starts 450 away and travels straight toward, minStatic after 0.85s is 144; included? min2<155² yes. Moving 89 toward it could collide? 450-306-89=55 >21; but we might not move toward it; harmless, just extra. fine.
- Friendly fire check: in FFA rules.friendlyFire false; `b.team === me.team` but team may equal botId unique; fine. If b.team undefined skip.
- `tr.min2` not used maybe. okay.
- If bullets from dead owners still hostile, trace included. Good.

Danger map:
```
  const danger = new Float32Array(n);
  function addDanger(px, py, w) {
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const idx = r * cols + c;
    if (!blocked[idx]) danger[idx] += w;
  }
  for (let ti = 0; ti < threats.length; ti++) {
    const tr = threats[ti];
    for (let k = 1; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      addDanger(tr.xs[k], tr.ys[k], 1.25 * (1 - k / (SIM_N + 2)));
    }
  }
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const ca = Math.cos(et), sa = Math.sin(et);
    for (let d = 24; d <= 360; d += 24) {
      const px = e.x + ca * d, py = e.y + sa * d;
      if (pointBlocked(px, py)) break;
      addDanger(px, py, 0.42 * (1 - d / 420));
    }
  }
```
Aim rays only 15 steps. Fine.
- Danger map includes bullet path points at first sample etc. If bullet is near current cell, danger high there; A* might avoid current cell but starts there; it's okay. Path moving away.

Now helper functions for planning:
`nearestWalkableCell` defined maybe before plan. Let's place all helper functions before main logic if possible. Function declarations hoisted, so order doesn't matter, but readability.

`pickupValue`, `tacticalScore` use `fastLos`, `circleBlocked`, `tileType`, `danger`, `zx`, `zy`, `zr`, `safeR`. fine.

Let's write `tacticalScore` carefully:
```
  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.006;
    if (dSelf < 50) s -= 6;
    if (dSelf < 24) s -= 8;
    s -= Math.min(danger[idx] || 0, 10) * 0.35;
    if (tileType[idx] === T_MUD) s -= 1.2;
    else if (tileType[idx] === T_BOOST) s += 0.8;

    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 250) crowdPen += (250 - d) * 0.032;
      if (d < 430) {
        if (fastLos(px, py, e.x, e.y)) {
          losCount += 1;
          if (d < 260) losPen += (260 - d) * 0.011;
          const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
          const toMeCand = Math.atan2(py - e.y, px - e.x);
          if (Math.abs(_normAng(et - toMeCand)) < 0.24) losPen += 1.5;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 150) s -= (150 - near) * 0.25;
    else if (near > 260) s += Math.min(6, (near - 260) * 0.02);
    if (losCount === 0) s += 1.0;
    else if (losCount === 1) s += 2.0;
    else if (losCount === 2) s += 0.2;
    else s -= (losCount - 2) * 2.0;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!circleBlocked(px + Math.cos(a) * 36, py + Math.sin(a) * 36, tankR - 4)) open++;
    }
    if (open < 3) s -= (3 - open) * 3.5;
    s += Math.min(open, 6) * 0.15;

    if (prevTac) {
      const dprev = Math.hypot(px - prevTac.x, py - prevTac.y);
      if (dprev < 70) s += 2.4;
    }
    return s;
  }
```
Potential huge crowdPen in final zone: distances up to 100, 12 enemies -> 12*150*.032=57, all candidates similar; okay. At initial open map, enemies within 250 around center maybe 6; crowdPen significant steering away, good.
- `fastLos` call for each enemy within 430; if enemy behind wall, returns false. Good.
- What about candidate cell center open? yes.
- Enemy aim check `et - toMeCand`: if enemy turret aimed at candidate cell; if candidate far from enemy's actual target, but LOS; good. However enemies aim at me currently; candidate near me may have similar angle to enemy; penalizes candidates in enemy's crosshair. Good.
- Movement mobility check.

`pickupValue`:
```
  function pickupValue(p) {
    if (!p) return 0;
    const type = p.type;
    if (type === 'heal') {
      const hp = me.hp !== undefined ? me.hp : maxHp;
      const missing = Math.max(0, maxHp - hp);
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * 0.4);
      if (hp < maxHp * 0.45) v += 18;
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : 30;
    if (type === 'rapid') {
      let rem = 0;
      if (typeof me.rapid === 'number') rem = me.rapid;
      else if (me.rapid) rem = 8;
      if (rem > 1.5) return 0;
      return rem > 0 ? 10 : 32;
    }
    return 0;
  }
```
Good. `healRatio` maybe from consts but fixed 0.4. Use `consts.healRatio || 0.4`? spec 0.4; can use. Let's compute healAmount = maxHp * (consts.healRatio || 0.4) in pickupValue; add variable `healRatio = consts.healRatio || 0.4` maybe. Simpler use 0.4 (fixed). Fine. Could define `const healRatio = consts.healRatio || 0.4;` near top. Then use. Good.
- For low HP `hp < maxHp*0.45` adds 18; if missing 40, value 58. High priority. Good.

`buildFaces`:
```
  function buildFaces() {
    const fs = [];
    fs.push({ vertical: true, pos: 0, lo: 2, hi: H - 2 });
    fs.push({ vertical: true, pos: W, lo: 2, hi: H - 2 });
    fs.push({ vertical: false, pos: 0, lo: 2, hi: W - 2 });
    fs.push({ vertical: false, pos: H, lo: 2, hi: W - 2 });
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (tileType[idx] !== T_STEEL) continue;
        const x0 = c * tile, y0 = r * tile;
        if (c > 0 && !blocked[idx - 1]) fs.push({ vertical: true, pos: x0, lo: y0 + 2, hi: y0 + tile - 2 });
        if (c < cols - 1 && !blocked[idx + 1]) fs.push({ vertical: true, pos: x0 + tile, lo: y0 + 2, hi: y0 + tile - 2 });
        if (r > 0 && !blocked[idx - cols]) fs.push({ vertical: false, pos: y0, lo: x0 + 2, hi: x0 + tile - 2 });
        if (r < rows - 1 && !blocked[idx + cols]) fs.push({ vertical: false, pos: y0 + tile, lo: x0 + 2, hi: x0 + tile - 2 });
      }
    }
    return fs;
  }
```
Good. For vector `H-2` maybe negative? H=720. fine.

`bouncePoint`, `findBankShot`, `findBrickAttack` as old adapted.
Let's adjust findBankShot ranges:
```
  function findBankShot(e) {
    const sx = me.x, sy = me.y;
    const ex = e.x, ey = e.y;
    const evx = e.vx || 0, evy = e.vy || 0;
    const faces = memory.faces || [];
    let best = null;
    for (let fi = 0; fi < faces.length; fi++) {
      const f = faces[fi];
      let side;
      if (f.vertical) {
        side = sx > f.pos ? 1 : (sx < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ex - f.pos) * side <= 2) continue;
        if (Math.abs(sx - f.pos) > 600) continue;
      } else {
        side = sy > f.pos ? 1 : (sy < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ey - f.pos) * side <= 2) continue;
        if (Math.abs(sy - f.pos) > 600) continue;
      }

      let t = Math.hypot(ex - sx, ey - sy) / bulletSpd;
      let px = ex, py = ey;
      let b = null;
      let ok = true;
      for (let it = 0; it < 4; it++) {
        px = ex + evx * t;
        py = ey + evy * t;
        b = bouncePoint(f, side, px, py);
        if (!b) { ok = false; break; }
        const nt = (Math.hypot(b.x - sx, b.y - sy) + Math.hypot(px - b.x, py - b.y)) / bulletSpd;
        if (nt > 1.35) { ok = false; break; }
        if (Math.abs(nt - t) < 0.0005) { t = nt; break; }
        t = nt;
      }
      if (!ok || !b) continue;

      px = ex + evx * t;
      py = ey + evy * t;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      let d1 = Math.hypot(b.x - sx, b.y - sy);
      let d2 = Math.hypot(px - b.x, py - b.y);
      let total = d1 + d2;
      let tt = total / bulletSpd;
      if (tt > 1.25 || total > 600) continue;

      px = ex + evx * tt;
      py = ey + evy * tt;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      d1 = Math.hypot(b.x - sx, b.y - sy);
      d2 = Math.hypot(px - b.x, py - b.y);
      total = d1 + d2;
      tt = total / bulletSpd;
      if (tt > 1.28 || total > 640 || total < 30) continue;

      const preX = f.vertical ? f.pos + side * 4.5 : b.x;
      const preY = f.vertical ? b.y : f.pos + side * 4.5;
      const postX = f.vertical ? f.pos + side * 5.5 : b.x;
      const postY = f.vertical ? b.y : f.pos + side * 5.5;
      if (!segClear(sx, sy, preX, preY, 2.5, 0)) continue;
      if (!segClear(postX, postY, px, py, 2.5, 0)) continue;

      const ang = Math.atan2(b.y - sy, b.x - sx);
      if (!best || tt < best.t) {
        best = { type: 'bank', angle: ang, t: tt, d1: d1, total: total, x: b.x, y: b.y, targetId: e.id };
      }
    }
    return best;
  }
```
Wait `px,py` after second iteration checked at `tt`; fine. It might be slightly inconsistent t vs tt (last iteration adjusted by one Newton step); old same. Good.
- Note the pre/post path checks use `segClear` with bullet radius 2.5; `preX` is 4.5px off wall on shooter side; `postX` is 5.5px on target side. Good.
- The bank path could graze other steel faces; segClear catches.
- `Math.abs(sx - f.pos) > 600`: faces beyond 600 skip; total max 640. Fine.
- If target behind face on different side? skip. Good.
- `memory.faces` built in plan; if plan not yet on first call? plan called before aiming; yes. If plan failed? faces set before path; okay. If memory.faces null due first frame? plan resets; yes.

`findBrickAttack`:
```
  function findBrickAttack(e) {
    const sx = me.x, sy = me.y;
    const dx = e.x - sx, dy = e.y - sy;
    const len = Math.hypot(dx, dy);
    if (len <= 25 || len > 480) return null;
    const limit = len - 18;
    const steps = Math.max(1, Math.ceil(limit / 4));
    for (let i = 1; i <= steps; i++) {
      const d = Math.min(limit, i * 4);
      if (d <= 0) continue;
      const px = sx + dx * d / len;
      const py = sy + dy * d / len;
      const c = Math.floor(px / tile), r = Math.floor(py / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
      const idx = r * cols + c;
      if (blocked[idx]) {
        if (tileType[idx] === T_BRICK) {
          return { type: 'brick', angle: Math.atan2(py - sy, px - sx), dist: d, x: px, y: py, targetId: e.id };
        }
        return null;
      }
    }
    return null;
  }
```
Good.

`interceptTime` old function:
```
  function interceptTime(ex, ey, evx, evy, sx, sy) {
    const dx = ex - sx, dy = ey - sy;
    const a = evx * evx + evy * evy - bulletSpd * bulletSpd;
    const b = 2 * (dx * evx + dy * evy);
    const c = dx * dx + dy * dy;
    let t = -1;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) t = -c / b;
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        const t1 = (-b - sq) / (2 * a);
        const t2 = (-b + sq) / (2 * a);
        const mn = Math.min(t1, t2);
        const mx = Math.max(t1, t2);
        if (mn > 1e-4) t = mn;
        else if (mx > 1e-4) t = mx;
      }
    }
    if (!(t > 0) || !isFinite(t)) t = Math.hypot(dx, dy) / bulletSpd;
    return t;
  }
```
Because a = |ev|² - S² <0 (enemy slower than bullet), roots one positive, one negative; mn is negative, mx positive; picks mx. Good.
- If target moving directly away at speed? S>v so positive root. Good.

`findPath`, `smoothPath`. Let's write `findPath` with A*:
```
  function findPath(sx, sy, tx, ty) {
    let sc = _clamp(Math.floor(sx / tile), 0, cols - 1);
    let sr = _clamp(Math.floor(sy / tile), 0, rows - 1);
    let gc = _clamp(Math.floor(tx / tile), 0, cols - 1);
    let gr = _clamp(Math.floor(ty / tile), 0, rows - 1);
    if (blocked[sr * cols + sc]) {
      const nb = nearestWalkableCell(sc, sr, 6);
      if (!nb) return null;
      sc = nb.c; sr = nb.r;
    }
    if (blocked[gr * cols + gc]) {
      const nb = nearestWalkableCell(gc, gr, 8);
      if (!nb) return null;
      gc = nb.c; gr = nb.r;
    }
    const sidx = sr * cols + sc;
    const tidx = gr * cols + gc;
    if (sidx === tidx) {
      return [{ x: (sc + 0.5) * tile, y: (sr + 0.5) * tile }];
    }
    const hazard = new Float32Array(n);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (blocked[idx]) continue;
        const x = (c + 0.5) * tile, y = (r + 0.5) * tile;
        const dc = Math.hypot(x - zx, y - zy);
        let h = 0;
        if (dc > zr - 10) h += 7 + (dc - (zr - 10)) * 0.5;
        h += Math.min(danger[idx] || 0, 8) * 0.85;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
          const dx = e.x - x, dy = e.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 58 * 58) h += (58 - Math.sqrt(d2)) * 0.075;
        }
        hazard[idx] = h;
      }
    }

    const gScore = new Float32Array(n);
    gScore.fill(Infinity);
    const parent = new Int16Array(n);
    parent.fill(-1);
    const closed = new Uint8Array(n);
    const heapI = [], heapF = [];
    function hpush(idx, fv) {...}
    function hpop() {...}
    const h0 = (Math.abs(sc - gc) + Math.abs(sr - gr)) * 0.69;
    gScore[sidx] = 0;
    hpush(sidx, h0);
    const drs = [-1, 1, 0, 0];
    const dcs = [0, 0, -1, 1];
    let found = false;
    while (heapI.length) {
      const cur = hpop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === tidx) { found = true; break; }
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;
      for (let k = 0; k < 4; k++) {
        const nr = cr + drs[k], nc = cc + dcs[k];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (blocked[ni] || closed[ni]) continue;
        const step = moveCost[ni] + hazard[ni];
        const ng = gScore[cur] + step;
        if (ng < gScore[ni] - 1e-5) {
          gScore[ni] = ng;
          parent[ni] = cur;
          const hh = (Math.abs(nc - gc) + Math.abs(nr - gr)) * 0.69;
          hpush(ni, ng + hh);
        }
      }
    }
    if (!found) return null;
    const cells = [];
    let cur = tidx;
    while (cur !== -1) {
      cells.push(cur);
      if (cur === sidx) break;
      cur = parent[cur];
    }
    if (cells[cells.length - 1] !== sidx) return null;
    cells.reverse();
    const out = [];
    for (let i = 0; i < cells.length; i++) {
      const ci = cells[i];
      const rr = Math.floor(ci / cols);
      const cc = ci - rr * cols;
      out.push({ x: (cc + 0.5) * tile, y: (rr + 0.5) * tile });
    }
    return out;
  }
```
- Wait `gScore` Float32 and `ng < gScore[ni] - 1e-5`; for Infinity works. Fine. `gScore[cur]` might be Infinity for stale? only pushed with value and closed; okay.
- A* heuristic 0.69 per cell; with hazard positive, admissible. Good.
- Starting cell could be blocked and snapped; path starts from snapped center. Fine.
- If target cell equals start, returns cell center; okay.

`hpush`/`hpop` inside findPath: define as function declarations inside; fine. But redefining them each findPath call allocates closures; okay. Could lift outside but fine.
- Need be careful with `hpush` code after heap push: old implementation uses `let i = heapI.length; heapI.push(idx); heapF.push(fv); while ...; heapI[i]=idx; heapF[i]=fv;`. Correct. Let's copy.

`smoothPath` as above.

Plan function:
```
  function plan() {
    memory.planTick = tick;
    memory.forceReplan = false;
    memory.faces = buildFaces();
    const distC = Math.hypot(me.x - zx, me.y - zy);
    const prev = memory.goal;
    let bestGoal = null;
    let bestScore = -1e9;
    if (distC > zr - 14) {
      const ang = distC > 0.5 ? Math.atan2(me.y - zy, me.x - zx) : 0;
      const tr = Math.max(0, Math.min(safeR * 0.55, zr * 0.30));
      bestGoal = { x: zx + Math.cos(ang) * tr, y: zy + Math.sin(ang) * tr, kind: 'zone' };
      bestScore = 1e9;
    } else {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (!p || p.x === undefined || p.y === undefined) continue;
        const val = pickupValue(p);
        if (val <= 0.5) continue;
        const ed = Math.hypot(p.x - me.x, p.y - me.y);
        if (ed > 540) continue;
        const pc = Math.floor(p.x / tile), pr = Math.floor(p.y / tile);
        if (pc < 0 || pc >= cols || pr < 0 || pr >= rows) continue;
        const pidx = pr * cols + pc;
        if (blocked[pidx]) continue;
        let sc = val * 2.0 - ed * 0.075 - zonePenalty(p.x, p.y) - Math.min(danger[pidx] || 0, 10) * 0.5;
        let minE = 1e9;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
          const de = Math.hypot(e.x - p.x, e.y - p.y);
          if (de < minE) minE = de;
        }
        if (minE < 70) sc -= 18;
        else if (minE < 140) sc -= 7;
        if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) sc += 3;
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
        }
      }

      const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
      const radii = [0.40, 0.70, 0.94];
      const angN = 16;
      const seen = new Uint8Array(n);
      const addCand = function (x, y) {
        let c = Math.floor(x / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) return;
        let idx = r * cols + c;
        if (blocked[idx]) {
          let bc = -1, br = -1, bd = 1e9;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const ni = nr * cols + nc;
              if (blocked[ni]) continue;
              const cx = (nc + 0.5) * tile, cy = (nr + 0.5) * tile;
              const dd = (cx - x) * (cx - x) + (cy - y) * (cy - y);
              if (dd < bd) { bd = dd; bc = nc; br = nr; }
            }
          }
          if (bc < 0) return;
          c = bc; r = br;
          idx = r * cols + c;
        }
        if (seen[idx]) return;
        seen[idx] = 1;
        const cx = (c + 0.5) * tile, cy = (r + 0.5) * tile;
        const dCz = Math.hypot(cx - zx, cy - zy);
        if (dCz > safeR + tile * 0.55) return;
        if (dCz > zr - 8) return;
        const sc = tacticalScore(cx, cy, idx, prevTac);
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: cx, y: cy, kind: 'tactical' };
        }
      };
      for (let ri = 0; ri < radii.length; ri++) {
        const rad = safeR * radii[ri];
        if (rad < 4) continue;
        for (let k = 0; k < angN; k++) {
          const a = k * (Math.PI * 2 / angN);
          addCand(zx + Math.cos(a) * rad, zy + Math.sin(a) * rad);
        }
      }
      addCand(zx, zy);
    }
    if (!bestGoal) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) bestGoal = { x: (nb.c + 0.5) * tile, y: (nb.r + 0.5) * tile, kind: 'zone' };
      else bestGoal = { x: me.x, y: me.y, kind: 'stay' };
    }
    let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y);
    if (path && path.length) path = smoothPath(path, me.x, me.y);
    if (!path || !path.length) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) {
        const gx = (nb.c + 0.5) * tile, gy = (nb.r + 0.5) * tile;
        let p2 = findPath(me.x, me.y, gx, gy);
        if (p2 && p2.length) {
          p2 = smoothPath(p2, me.x, me.y);
          if (p2 && p2.length) {
            path = p2;
            bestGoal = { x: gx, y: gy, kind: 'zone' };
          }
        }
      }
    }
    memory.goal = bestGoal;
    memory.path = (path && path.length) ? path : [{ x: me.x, y: me.y }];
    memory.pathIdx = 0;
  }
```
Potential issue: pickup `p` coordinates x maybe boundary of cell; blocked check on floor cell could be blocked though pickup sits on open side of boundary? Pickups probably centered in open cells; but initial shield at (220,360): x=220 -> col5 (200-240) center 220; y=360 -> row9 (360-400) starts exactly 360; floor(360/40)=9; y=360 boundary row9, cell row9 maybe wall? Hmm initial shield at (220,360) lies on horizontal grid line y=360 between rows 8 and 9! Center (560,360) also y=360 grid line; boost (900,360) grid line. So `Math.floor(p.y/tile)` picks row9; if row9 col5 is blocked (wall) but row8 col5 open, our blocked check would skip pickup! That's dangerous. Need handle boundary coordinates robustly. Old code used `pc = clamp(Math.floor(p.x/tile)), pr=...` and didn't check blocked for pickup; just danger[pidx]. So don't skip pickups due blocked cell; instead pick the walkable neighboring cell or use pidx for danger at nearest? For path finding, it snaps blocked target cell to nearest walkable. So remove `if (blocked[pidx]) continue;` for pickups. For danger penalty, if blocked cell, danger likely 0; okay. The pickup may sit on boundary of two cells, both likely empty? Maybe. We can compute min danger of the 4 adjacent cells around p to be safer? Not needed. Remove skip. Good catch.
- Similarly `addCand` uses floor of ring points; if point lands on wall boundary, nearest walkable within 2. fine.
- Pickup at (560,360): walkable presumably; if floor cell blocked, findPath snaps to neighbor; direct approach handles.
- Pickup outside zone penalty use p.x/p.y; good.
- Pickup beyond `ed > 540`: initial bot at corner (dist to center 665) urgent zone overrides pickups anyway. Good.
- `if (distC > zr - 14)` urgent: at initial zr=665, corner dist=665 >651 triggers; fine. If bot at spawn near boundary, it rushes inward instead of pickup; good.
- Tactical candidate `dCz > safeR + tile*0.55`: at initial safeR 617; outer ring 580; cell center near plus 28 => max 608 <639 allowed. Good. At final safeR 35.2; cell center 28 <57.2. Good. `dCz > zr - 8`: final 47 >28.3 allowed; initial 657.7; outer ring cell center maybe up to 608; allowed. Good.
- `safeR` 0 possible if zr tiny? min radius 55, safeR 35 >0. fine.

One issue: `bestGoal` could be pickup outside zone with low score compared to tactical; fine. If urgent zone, ignores pickups. If bestGoal pickup and `findPath` target cell blocked, snaps to nearest walkable. Good.
- If a pickup is at p and all neighboring walkable cells outside zone? search nearest within 8; okay.
- `prev` goal may be pickup that got collected; then sticky pickup check compares prev.x to candidate; but prev pickup no longer in pickups so no. fine.
- `memory.goal` when replan forced by pickup disappearance; good.
- The planning order: pickups evaluated before tactical; `bestScore` carries pickup best. If a pickup score is very high, tactical candidates might not beat; good. If pickup is 500px away with score maybe low, tactical wins. Great.
- `bestGoal` urgent zone has kind zone; no pickup/tactical. If distC > zr-14, it's near boundary; good.
- Planning every 8 frames, but if we force replan due goal reached, next frame plan. Good.

Now `smoothPath` uses raw path cell centers. Ensure if `raw.length===1`, while loop: i=0 maxJ=0, segClear to raw[0]; found true; out push; i=1; end. Good.

Main loop order:
1. Determine if rules reset (done).
2. Threats & danger built.
3. Check goal pickup still exists; set forceReplan.
4. Plan if needed:
```
  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 || (tick - (memory.planTick || -999)) >= 8) {
    plan();
  }
```
Need check pickup existence before plan; if goal pickup gone, force replan. We'll do before condition:
```
  if (memory.goal && memory.goal.kind === 'pickup') {
    let found = false;
    for (let pi = 0; pi < pickups.length; pi++) {
      const p = pickups[pi];
      if (p && p.x !== undefined && Math.hypot(p.x - memory.goal.x, p.y - memory.goal.y) < 25) { found = true; break; }
    }
    if (!found) memory.forceReplan = true;
  }
```
- `tick===0` plan always; memory.goal likely undefined. good.
- If planTick undefined, expression `(tick - (memory.planTick || -999)) >= 8` true. fine.
- memory.path could be [{me.x,me.y}] fallback; truthy.

5. Path steering:
```
  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  let targetIsPickup = false;
  if (path.length) {
    let idx = memory.pathIdx || 0;
    if (idx >= path.length) idx = path.length - 1;
    while (idx < path.length - 1 && Math.hypot(me.x - path[idx].x, me.y - path[idx].y) < 12) idx++;
    memory.pathIdx = idx;
    const node = path[idx];
    let dx = node.x - me.x, dy = node.y - me.y;
    navDist = Math.hypot(dx, dy);
    if (navDist > 0.5) navDesired = Math.atan2(dy, dx);
    if (idx === path.length - 1 && navDist < 8) memory.forceReplan = true;
  }
```
- Direct pickup approach:
```
  if (memory.goal && memory.goal.kind === 'pickup') {
    const dx = memory.goal.x - me.x, dy = memory.goal.y - me.y;
    const d = Math.hypot(dx, dy);
    if (d < 80) {
      const stopD = 22;
      if (d <= stopD + 1) { navDist = 0; }
      else {
        const tx = memory.goal.x - dx / d * stopD;
        const ty = memory.goal.y - dy / d * stopD;
        if (segClear(me.x, me.y, tx, ty, tankR - 1.5, 0)) {
          navDesired = Math.atan2(dy, dx);
          navDist = d - stopD;
        }
      }
    }
  }
```
But what if pickup is 100px away and path node is at cell center 80 away; main path steering uses node. fine. If d <80 and direct approach clear, override. If d<=23, navDist=0 -> base move 0; pickup should trigger next frame since collect radius 30. If it doesn't (pickup not really there?), force replan? Goal existence check checks within 25; if pickup still exists at 23 and auto radius should collect; next frame pickup disappears. Fine.
- Do we need `targetIsPickup`? no.
- If navDist=0, navDesired remains previous/me.angle; base move set 0. Good.
- Note direct pickup branch also applies when closest path node is far? okay.
- Path arrival forceReplan after direct pickup? If pickup collected, picks new next frame. If not, still direct. good.

6. Stuck detection/unstick:
```
  const moved = memory.prevX !== undefined ? Math.hypot(me.x - memory.prevX, me.y - memory.prevY) : 99;
  let unstickActive = tick < (memory.unstickUntil || 0);
  if (!unstickActive) {
    if (Math.abs(memory.lastMove || 0) > 0.25 && moved < 0.22) memory.stuckFrames = (memory.stuckFrames || 0) + 1;
    else memory.stuckFrames = 0;
    if ((memory.stuckFrames || 0) >= 9) {
      // choose free heading
      let bestA = me.angle, bestRev = false, bestCost = 1e9, bestClear = 0;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        let clear = true;
        for (let d = 24; d <= 66; d += 21) {
          if (circleBlocked(me.x + Math.cos(a) * d, me.y + Math.sin(a) * d, tankR - 2)) { clear = false; break; }
        }
        if (!clear) continue;
        const df = Math.abs(_normAng(a - me.angle));
        const dr = Math.abs(_normAng(a + Math.PI - me.angle));
        const rev = dr < df;
        let cost = Math.min(df, dr) + 0.12 * Math.abs(_normAng(a - navDesired));
        if (cost < bestCost) { bestCost = cost; bestA = a; bestRev = rev; bestClear = 1; }
      }
      // fallback: if none clear, find any 24px clear direction
      if (!bestClear) {
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8;
          if (!circleBlocked(me.x + Math.cos(a) * 24, me.y + Math.sin(a) * 24, tankR - 4)) {
            const df = Math.abs(_normAng(a - me.angle));
            const dr = Math.abs(_normAng(a + Math.PI - me.angle));
            if (Math.min(df, dr) < bestCost) {
              bestCost = Math.min(df, dr);
              bestA = a; bestRev = dr < df; bestClear = 1;
            }
          }
        }
      }
      memory.unstickHeading = bestA;
      memory.unstickReverse = bestRev;
      memory.unstickUntil = tick + 38;
      memory.unstickStart = tick;
      memory.stuckFrames = 0;
      memory.forceReplan = true;
      memory.planTick = -999;
      unstickActive = true;
    }
  } else {
    memory.stuckFrames = 0;
  }
```
- Wait `bestRev` calculation in fallback doesn't update cost properly; minor. In fallback, we use `Math.min(df,dr) < bestCost`; bestCost might be 1e9; set `bestCost = Math.min(df,dr)`. In main loop `cost` includes desired tiebreak; `rev` computed using `df`/`dr`; okay.
- Downside: `circleBlocked` for clear path at 24,45,66; tank radius minus 2 (16) margin; good. If nearby enemy blocks physically? circleBlocked only walls, not tanks; fine.
- Unstick heading = movement direction a; reverse if dr<df. In command:
```
  let move = 0, turn = 0;
  if (unstickActive) {
    const chassisTarget = _normAng(memory.unstickHeading + (memory.unstickReverse ? Math.PI : 0));
    const udiff = _normAng(chassisTarget - me.angle);
    turn = _clamp(udiff * 3.2, -1, 1);
    if (Math.abs(udiff) < 0.38) {
      move = memory.unstickReverse ? -0.95 : 0.95;
    } else {
      move = 0;
    }
  } else if (navDist < 2) {
    move = 0; turn = 0;
  } else {
    const nd = _normAng(navDesired - me.angle);
    turn = _clamp(nd * 3.2, -1, 1);
    const ad = Math.abs(nd);
    const mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
    move = mag;
  }
```
- If navDist<2 and not unstick, move=0 turn=0; maybe firing continues. fine.
- Note during unstick `udiff` uses chassisTarget; if |diff| >=0.38, rotate in place. Good. If reverse mode and diff<0.38, move -0.95; actual movement direction rear ≈ desired a. Good.
- If unstick duration starts and heading not aligned, takes up to 0.4s of 0.63s; leaves 0.2s to move ~21px; enough to clear wall? Maybe not fully, then next normal nav may re-stuck; repeat. Could extend duration to 48 frames? If align + move 0.9 for 0.3s = 31px clears; plus align 0.4 = 0.7s =42 frames. Let's set unstickUntil = tick + 48 (0.8s). During unstick it rotates and moves; then returns to nav. If it reaches open space and keeps moving along unstick heading for remainder 0.8s, it may travel 40px, fine. Path maybe slightly less optimal but time negligible. Use 44? Let's set 44 (0.733s). Max align needed ≤90°? Let's verify min of df (angle to a) and dr (angle to a+π) is ≤90°? For any a, the two chassis targets a and a+π are opposite; relative to current θ, the smaller angular distance is ≤90° (π/2=1.57 rad). At turn rate 3.8, time to rotate π/2 =0.413s (25 frames). Alignment threshold 0.38 rad; proportional turn slows near target; maybe ~0.5s (30 frames). Then leaves ~0.23s moving 24px; enough to clear wall (tank radius contact). Our path probes 24px clear; 24px might not fully unstick but moves away. Use 48 frames 0.8s to be safe: leaves 0.3s =31px. Good. Set `unstickUntil = tick + 48`.
- Note if unstickHeading is toward wall? Probes at 24,45,66 with radius 16 clear ensure not.
- After unstick ends, path replan should find route from new position. We set forceReplan at trigger but plan runs during unstick every 8 frames anyway, using old goal; okay. At trigger set planTick -999, so next frame plan; during unstick, plans continue every 8 frames. Fine. If normal nav desired is same blocked path, after unstick maybe still heading to same goal; replan updated with new location. Good.

7. Evasion:
Need define `simTank` and `evalTrajectory` before use. Could be function declarations. They need `threats`, `zx,zy,zr`, `turnRate`. Let's write:
```
  function simTank(chassisTarget, sign, magMode) {
    let th = me.angle, x = me.x, y = me.y;
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    xs[0] = x; ys[0] = y;
    let wallAt = 0;
    for (let i = 1; i <= SIM_N; i++) {
      const diff = _normAng(chassisTarget - th);
      const trn = _clamp(diff * 3.2, -1, 1);
      th += trn * turnRate * SIM_DT;
      let mag = 1;
      if (magMode === 'stand') mag = 0;
      else if (magMode === 'nav') {
        const ad = Math.abs(diff);
        mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
      }
      if (mag === 0) { xs[i] = x; ys[i] = y; continue; }
      const ss = terrainSpeedAt(x, y);
      const v = tankSpeed * (ss > 0 ? ss : 1) * mag * sign;
      const nx = x + Math.cos(th) * v * SIM_DT;
      const ny = y + Math.sin(th) * v * SIM_DT;
      if (circleBlocked(nx, ny, tankR - 2)) {
        if (!wallAt) wallAt = i;
        xs[i] = x; ys[i] = y;
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y;
      }
    }
    return { xs: xs, ys: ys, wallAt: wallAt };
  }
```
- If `magMode==='full'`, mag=1. sign is ±1. If sign=0, v=0; we use stand, but sign 0 also possible. fine.
- If terrainSpeedAt returns 0 due on blocked (shouldn't) we use 1; maybe better 1. If speed 0, staying; but blocked likely collision. Using 1 could simulate moving through; avoid. Actually if x,y in blocked cell due physics glitch, simulation weird; not important. Use `(ss > 0 ? ss : 0.7)`. Fine.
- `circleBlocked(nx,ny,tankR-2)` checks boundary and walls. Good.
- If `magMode==='stand'`, th still rotates? In sim code we update th before checking mag; stand with only turn no move. Nav baseline during unstick uses stand, chassisTarget arbitrary; no movement; fine.
- For baseline nav, magMode='nav'. Our actual nav command when navDist<2 is move=0,turn=0, not simulated. If threat while at navDist<2, baseline sim will show moving forward (wrong) but this state is transient. fine.

`evalTrajectory`:
```
  function evalTrajectory(tr) {
    let minGlobal = 70;
    let expoPen = 0;
    for (let ti = 0; ti < threats.length; ti++) {
      const bt = threats[ti];
      let minD = 70;
      for (let i = 0; i <= SIM_N; i++) {
        if (!bt.al[i]) continue;
        const dx = tr.xs[i] - bt.xs[i], dy = tr.ys[i] - bt.ys[i];
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < minD) minD = d;
      }
      if (minD < minGlobal) minGlobal = minD;
      if (minD < 46) expoPen += (46 - minD) * 0.35;
    }
    let maxZoneEx = 0;
    for (let i = 0; i <= SIM_N; i++) {
      const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const ex = d - (zr - 4);
      if (ex > maxZoneEx) maxZoneEx = ex;
    }
    let sc = Math.min(minGlobal, 70);
    if (minGlobal < 38) sc -= (38 - minGlobal) * 1.6;
    sc -= expoPen;
    if (maxZoneEx > 0) sc -= maxZoneEx * 6 + 22;
    if (tr.wallAt > 0) sc -= 45 + (SIM_N - tr.wallAt) * 0.8;
    return { score: sc, clear: minGlobal, zoneEx: maxZoneEx, wallAt: tr.wallAt };
  }
```
- If threats length 0, minGlobal stays 70, expo 0; but not called.
- We only include threats with static min dist <155; if bullet path doesn't come near candidate, minD could be up to >70; capped at 70. Good.
- Bullet collision radius 21; minD from center; we want avoid <~30. Penalty below 38 strong. Good.
- If a bullet's trajectory starts close (e.g., 15px) all paths minD small; score negative; best chosen. fine.

Evasion logic code after base movement:
```
  let evadeInfo = null;
  if (threats.length > 0 && !(memory.evadeSkip && tick < memory.evadeSkip)) {
    let baseTr;
    if (unstickActive) {
      baseTr = simTank(me.angle, 0, 'stand');
    } else if (navDist < 2) {
      baseTr = simTank(me.angle, 0, 'stand');
    } else {
      baseTr = simTank(navDesired, 1, 'nav');
    }
    const baseEv = evalTrajectory(baseTr);
    if (baseEv.clear < 42) {
      let best = null;
      const candAngles = [];
      for (let k = 0; k < 16; k++) candAngles.push(k * Math.PI / 8);
      candAngles.push(me.angle);
      for (let ci = 0; ci < candAngles.length; ci++) {
        const ang = candAngles[ci];
        for (let m = 0; m < 2; m++) {
          const rev = m === 1;
          const chassisTarget = _normAng(ang + (rev ? Math.PI : 0));
          const trj = simTank(chassisTarget, rev ? -1 : 1, 'full');
          const ev = evalTrajectory(trj);
          let sc = ev.score;
          if (memory.evadeHeading !== undefined &&
              Math.abs(_normAng(ang - memory.evadeHeading)) < 0.14 &&
              (memory.evadeMode === 1) === rev) {
            sc += 2.5;
          }
          if (!best || sc > best.score) {
            best = { angle: ang, reverse: rev, score: sc, eval: ev };
          }
        }
      }
      if (best) {
        const navClear = baseEv.clear;
        let take = false;
        if (navClear < 38) {
          if (best.eval.score > baseEv.score + 3.5) take = true;
          if (navClear < 26 && best.eval.clear > navClear + 1.0) take = true;
        }
        // If nav path predicted to get really close but our candidate improves clearance even if score difference limited by zone
        if (navClear < 24 && best.eval.clear > navClear + 2.5) take = true;
        if (take) evadeInfo = best;
      }
    }
  }
  if (evadeInfo) {
    const chassisTarget = _normAng(evadeInfo.angle + (evadeInfo.reverse ? Math.PI : 0));
    const ediff = _normAng(chassisTarget - me.angle);
    turn = _clamp(ediff * 3.2, -1, 1);
    move = evadeInfo.reverse ? -1 : 1;
    memory.evadeHeading = evadeInfo.angle;
    memory.evadeMode = evadeInfo.reverse ? 1 : 0;
  } else {
    memory.evadeHeading = undefined;
    memory.evadeMode = undefined;
  }
```
- Hmm comparing `baseEv.score` where baseline stand still might have zone/wall score; candidate evasion may lose zone (e.g., in small zone) but avoid bullet; take if score improvement >3.5. If baseEv.clear <26 and best.clear > base.clear+1 but best score lower due zone? The second condition `navClear <26 && best.clear > navClear+1` sets take regardless of score; could send out of zone to dodge a bullet, which is good (bullet 14 damage vs zone 14/s, momentary). fine.
- If baseline `simTank(navDesired,1,'nav')` has wallAt because we simulate forward turn while actual nav at current frame may be turning; okay.
- `baseEv.clear<42` threshold; eval score includes zone etc. Good.
- `memory.evadeMode` undefined vs rev; comparison `(memory.evadeMode === 1) === rev`: if undefined false; forward rev false match true? Wait if memory.evadeMode undefined, `undefined === 1` false, so only forward gets bonus when continuity undefined; but `memory.evadeHeading` undefined too, so first condition false. After evasion, memory.evadeMode set 0 or 1 carefully. If mode set 0, `memory.evadeMode ===1` false; forward matches. Good. If mode 1, reverse matches. Good.
- Continuity bonus uses ang close to memory.evadeHeading. Fine.
- If not evading, we clear evadeHeading; so continuity doesn't persist across frames where no evade; okay.
- Wait we compute base trajectory using navDesired before base command; if unstickActive actual command is unstick; base stand. If no evade, unstick executes. fine.
- Potential problem: `baseEv.clear<42` and best score improvement by >3.5 due score including zone/wall, even if best.clear lower than base.clear? Could take candidate that is worse for bullets but better zone. We first require base clear <38; if base clear 30 and candidate clear 30 but avoids zone? Base already zone-safe. Score difference could come from expoPen (fewer bullets) or wallAt; fine. If candidate has zone worse but bullets same, score lower. Good.
- If candidate is blocked by wall (`wallAt>0`), big penalty; won't choose unless all. Good.
- If baseEv.clear is 30 but base has multiple bullets passing within 40 (expoPen) and best has one bullet at 30 and others clear, best score may be >; good.
- We might want to always dodge even when base clear 40 because real bullet error up to 9px could hit at 31? 40-9=31 >21, safe. fine.
- Sim kinematics may differ from engine due tank acceleration? physics likely instantaneous velocity set by move; okay.

- Wait "move" is maybe acceleration? Snapshot speed changed directly from 36.75 to 105 quickly based on terrain/move. Likely velocity = direction * speed * move. We approximate.

8. After evasion, save memory and aiming:
```
  memory.prevX = me.x;
  memory.prevY = me.y;
  memory.lastMove = move;
  memory.lastTurn = turn;
```
Order: save last command before aiming? doesn't matter. Set after final move/turn. Also `memory.planTick` is set in plan.
- Should we remember `memory.lastNavDesired`? not needed.
- `memory.prevX` is current position; next frame moved computed difference. Good.

9. Aiming/fire. Need code before return. Order relative to movement no dependency. Aiming uses memory.targetId, faces. We need ensure `memory.faces` non-null; plan called. But if plan somehow didn't set because memory.goal existed from older state and tick? On first call memory.goal undefined so plan; yes. For safety in aim:
```
  const faces = memory.faces || (memory.faces = buildFaces());
```
Use local faces variable passed? `findBankShot` reads memory.faces; we can ensure before use:
```
  if (!memory.faces) memory.faces = buildFaces();
```
before aiming or plan. Plan builds; fine, add before aim anyway.

Let's write aiming code:
```
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.025;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;
  let bestDirect = null;
  const noLos = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 170) { evx *= 170 / esp; evy *= 170 / esp; }

    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.24;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    let base = 42 - dist * 0.075 + Math.max(0, emax - ehp) * 0.35;
    if (ehp <= 14) base += 22;
    else if (ehp <= 28) base += 12;
    else if (ehp <= 42) base += 6;
    if ((e.shield || 0) > 0) base -= 7;
    if (e.rapid) base -= 2;
    if (threat) base += 12;
    if (threat && (e.cooldown || 0) <= 0.12) base += 6;
    if (memory.targetId !== undefined && memory.targetId === e.id) base += 7;
    if (dist < 130) base += 5;
    else if (dist > 520) base -= 8;

    let t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let directOk = false;
    let ang = Math.atan2(dy, dx);
    let prob = 0;
    if (t > 0.02 && t < 1.65) {
      const tx = e.x + evx * t;
      const ty = e.y + evy * t;
      if (bulletClear(me.x, me.y, tx, ty)) {
        directOk = true;
        ang = Math.atan2(ty - me.y, tx - me.x);
        prob = Math.max(0.15, 1 - t / 1.7);
      }
    }
    if (directOk) {
      const err = Math.abs(_normAng(ang - turretA));
      const sc = base + prob * 24 - err * 7;
      const item = { e: e, score: sc, dist: dist, t: t, directOk: true, angle: ang };
      if (!bestDirect || sc > bestDirect.score) bestDirect = item;
    } else {
      noLos.push({ e: e, score: base, dist: dist, t: t, directOk: false, angle: ang });
    }
  }
```
- `e.rapid` truthy; subtract 2. Could prioritize rapid threats? Not necessary; maybe +? Actually rapid enemies fire twice as fast; killing them reduces danger. But if `e.rapid` active, they are dangerous. Base subtract 2 means deprioritize; maybe should add +3. Hmm old subtracted 4 (maybe avoiding). Survival: a rapid enemy is dangerous; shooting them could kill them. But prioritizing rapid enemy only adds +; their survival not directly. I'd add +3 if rapid? Let's think target selection: aiming at rapid enemy may take more shots to kill due shield; rapid effect doesn't increase their HP. Kill them to remove double DPS. Threat status (aiming at me) already +12. If not aiming at me, rapid enemy is a threat soon. Add +3 rather than -2. But old intentionally subtracted? Not sure. I'd set `if (e.rapid) base += 3;` maybe. However if rapid enemy is far, base lower; fine. Let's do +3.
- `if ((e.shield||0)>0) base -=7` because requires extra shot; reasonable. But a shielded low-hp enemy maybe still kill. okay.
- `e.cooldown` may be undefined; `(e.cooldown || 0)` zero then threat+6 always; fine.
- Direct line check uses predicted endpoint; but if target is behind wall and moving out, predicted point may be clear; shooting at predicted position might be clear at that future time but current wall blocks bullet now! The bullet path is checked from me to predicted point; if current wall between me and predicted point, bulletClear returns false. Wait the bullet must travel through line from me to predicted point; if target moves out from behind wall, line to predicted point may pass through wall corner that target will have left; bullet arrives after wall still there, so it would hit wall. Our check correctly rejects if line crosses wall. If target moves into open, line clear, bullet arrives later through same clear line? Wall positions static; if line clear now, it remains clear. Good. It doesn't account for target moving behind wall after firing; irrelevant.
- However target moving perpendicular could be hit by lead; okay.
- Direct `prob` uses t; fine.

After loop:
```
  if (bestDirect) {
    aimAngle = bestDirect.angle;
    const tol = Math.max(0.025, Math.min(0.09, Math.atan2(14, Math.max(70, bestDirect.dist))));
    if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
    memory.targetId = bestDirect.e.id;
  } else {
    noLos.sort(function (a, b) { return b.score - a.score; });
    let bank = null;
    let brick = null;
    const bcount = Math.min(2, noLos.length);
    for (let i = 0; i < bcount; i++) {
      const b = findBankShot(noLos[i].e);
      if (b && (!bank || b.t < bank.t)) bank = b;
    }
    const brcount = Math.min(3, noLos.length);
    for (let i = 0; i < brcount; i++) {
      const br = findBrickAttack(noLos[i].e);
      if (br && (!brick || br.dist < brick.dist)) brick = br;
    }
    let action = null;
    if (bank && (!brick || (bank.t < 1.05 && bank.total < 600))) action = bank;
    else if (brick) action = brick;
    else if (bank) action = bank;

    if (action) {
      aimAngle = action.angle;
      let tol;
      if (action.type === 'brick') {
        tol = Math.max(0.045, Math.min(0.11, Math.atan2(14, Math.max(50, action.dist))));
      } else {
        tol = Math.max(0.025, Math.min(0.06, Math.atan2(7, Math.max(60, action.d1))));
      }
      if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
      memory.targetId = action.targetId;
    } else if (noLos.length) {
      const f = noLos[0].e;
      aimAngle = Math.atan2(f.y - me.y, f.x - me.x);
      memory.targetId = f.id;
    } else {
      memory.targetId = undefined;
      aimAngle = me.angle;
    }
  }
```
- `bestDirect.dist` target distance; tolerance 14px lateral; tank radius 18; if target moving err maybe; okay. Could use 16 for more shots. Old used 15. Use 15 maybe. `atan2(15, dist)` clamp .095. Let's use 15. For far 500, tol=.03 rad; lateral 15. Good. For close 100, tol=.09 clamp; lateral 9. good.
- If no direct and no noLos (no enemies), targetId undefined; turret points me.angle; no fire. Fine.
- The order of targetId when direct: set even if not ready. good.
- Do we need to consider that `me.turretAngle` will rotate toward `aimAngle` this frame; fire condition uses current turret angle. If aligned now, firing now hits. If not aligned, no fire. fine.
- What if aimAngle changes between our direct aim and fire due turret rate, but within tol; engine fires along updated turretAngle after rotating up to 6.5*dt=0.108 rad; if at edge of tol 0.09 rad, engine might rotate *toward* aimAngle, reducing error, so shot better. Good. If we command aimAngle far, turret rotates toward; fire false until aligned.

- Bullet lead time uses target speed actual (vx,vy) capped 170. Enemy max speed boost 152, so cap 170 safe. Good.

- `bulletClear` uses `segClear` with radius bulletR; at t predicted endpoint maybe outside arena? `bulletClear` would fail due circle outside; okay. If target near boundary, line clear.

- Bank shot uses `memory.faces`; ensure exists:
```
  if (!memory.faces) memory.faces = buildFaces();
```
Put before aiming loop or before bank. If plan ran, faces set. Add just before aiming or before bank. Doing it every frame? only if null. fine.
- `noLos` includes enemies far behind walls; bank search maybe up to 2 targets and brick up to 3. fine.
- Should we consider bank shots when direct exists but no direct alignment? We always prefer direct. good.

10. Return and memory:
```
  memory.prevX = me.x;
  memory.prevY = me.y;
  memory.lastMove = move;
  memory.lastTurn = turn;

  return {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire
  };
```
- We used `move`/`turn` in save before return; if final clamp differs only for slight, fine.
- `aimAngle` could be NaN if no enemies? me.angle numeric. If target coordinates? fine.
- `fire` boolean.

Wait big issue: Base nav command is computed before evasion; evasion `move=±1` and `turn=...`. After evasion, aiming computed. Then memory.lastMove saved. Good.
- In non-evade with `navDist<2`, move=0 turn=0; but path might be at goal; plan forceReplan set if final node within 8. If path has final node within 8 and forced, next frame plan. okay.
- During unstick if `move=0` while rotating, `memory.lastMove=0` (since move variable 0), so stuck detection next frame not count; fine.
- Wait when unstickActive true and aligned, move=0.95; if still stuck after 48 frames, `unstickActive` false next frame, stuck detection uses lastMove 0.95 and moved maybe 0; after 9 frames triggers again. Good.

- `navDesired` when no path: me.angle, navDist 0 -> move 0. Fallback path always non-empty; okay.

- Fix pickup existence check: uses `Math.hypot(p.x - memory.goal.x, p.y - memory.goal.y) < 25`; if two pickups same type near? rare. Good.
- Goal pickup at (220,360) floor cell maybe blocked; path snaps to nearest walkable; direct approach checks segClear with tank clearance to stop 22px away; if path ends at nearest walkable cell center maybe within 80; direct approach uses goal (pickup) position and line clear; good.

- Note pickup `autoPickups` maybe auto collects regardless of radius? No, radius. fine.

Let's think about tactical cell snapping when ring point falls inside blocked cell; our addCand searches 5x5 around ring cell for nearest walkable center to (x,y), could choose a cell outside safeR; then filtered by zone. Good.
- `seen` per plan; if two angles map same cell, only score once. fine.
- `prevTac` sticky uses prev goal coordinates; if prev was pickup no sticky. good.
- `prev` memory.goal might be `undefined`; fine.

Now possible performance issue: In plan, `addCand` for each of 48 ring points may call nearest walkable search 5x5 if blocked; in maze many blocked; 48*25=1200 checks, fine. tacticalScore only for allowed unique cells (max 49), each loops 12 enemies and fastLos maybe. fine.
- In `tacticalScore`, `fastLos` calls Math.hypot/ceil and pointBlocked. Fine.

Let's scrutinize `fastLos` endpoint: enemy center; could be on boundary? no.
- `fastLos` doesn't account for enemy body/walls; fine.

Now zone margin in navigation:
- Path may go through cells outside `zr-10` only if start or target outside; hazard 7+ penalizes. Good.
- Tactical cells inside zone. Good.
- Evasion zone penalty uses `zr - 4`; actual damage when center > zr; 4px margin enough because sim error position ~ a few px; if candidate arcs outside zr by 1-2 px maybe minor. Could use `zr - 8` for margin; final zone 55-8=47; center cell 28 fits; arcs. Let's use `zr - 5`. Fine. `maxZoneEx` penalty 22 if any; might make evasion avoid slight 1px over boundary strongly, potentially choosing worse bullet path. Is that okay? Zone damage 14/s, one frame outside negligible; but margin ensures no damage. With sim vs actual error, better stay inside. Use `zr - 6` and penalty `maxEx*5 + 15`; if candidate straight goes out 20px, penalty 115. good. Let's decide final: threshold `zr - 5`, penalty `maxZoneEx*5.5 + 16`. In final circle, a candidate arc might exceed by 2px -> penalty 27, potentially choose another arc with slightly worse clearance; reasonable. Hmm could cause too much circling instead of dodging? Bullet hit is 14 damage; zone tick outside is 14/s. Avoid bullet priority. If bullet path clear difference small, zone penalty might keep inside while taking bullet? Let's keep moderate: threshold zr-3 (less conservative), penalty maxEx*5 + 12. Actual sim error in zone small (kinematics match), so margin 3 enough. I'll use `zr - 3`, penalty `maxZoneEx * 5 + 12`. In final zone, moving straight 85px from center exits by 30, penalty 162; arcs stay. Good. If at boundary already, candidate moving out 1px penalty 17; small vs bullet penalty. Fine.
- Goal candidates use `dCz > zr - 8` to avoid edge; good.

Let's check zone radius when `zone.active` false? Prompt says shrinking=true always; center fixed. If active false maybe radius large? `zone.radius` default. Fine.

Now let's revisit one subtle bug in evasion baseline vs actual nav command when navDist<2 or unstickActive:
- We set baseTr = stand if navDist<2 or unstickActive. For unstick reverse aligned phase, actual move is nonzero, but baseline stand may be less safe (bullet approaching) -> triggers evasion, which overrides unstick. Maybe fine.
- For unstickActive, our actual base command could rotate in place (move 0) which matches stand except chassis rotates; position same, so baseline position correct. For aligned reverse, actual moving but baseline static; might cause unnecessary evasion if a bullet approaches static position; evasion will move, which is probably good. okay.

Now check `baseEv.clear < 42` when there is only one bullet with min static distance 100 but trajectory towards us; base clear maybe 60 >42, no evade even if baseline sim passes 60 from bullet; actual safe. Good. If base clear 39, we evaluate; best may improve. Good.
- If bullets are far (static min 150), included; base clear maybe 100? min capped? eval minGlobal starts 70, so clear=70; no evade. Good.
- If threat passes 50 from base path, clear=50 >42 no evade; actual miss 50 > hit 21, safe. Fine.
- If bullet prediction error 9, 50 safe. good.

Potential issue: In `evalTrajectory`, minGlobal initialized 70; if bullet actual minD 100, min stays 70; score 70. good. For multiple bullets min cap. expoPen only <46. good.

Now let's think of final zone with 13 bots. Our evasion candidate full speed circles; might still die but improved. Could use smoke? no.

Let's revisit pickups competition: Our path planner might rush shield 400px away through enemies; contested penalty if any enemy within 140 of pickup subtracts 7 or 18, not huge. With pickups value high, it may still go. Is that good? Top bots picked many; yes.

Maybe we should raise tactical positioning to not expose: Our LOS penalty only LOS to enemies within 430. In open sniper map all enemies within 430 maybe 5; losCount 5 => -6 plus losPen; candidate away from enemies. Good. If there are no enemies within 430, chooses far. In open map, all positions see enemies far; but okay.
- Bullets travel 360, far enemies can still hit; exposure to enemies beyond 430 also matters but fire rate/dodge; at long range easy to dodge due travel time. Our aim also fires at far >520? base penalty; direct allowed if t<1.65 (dist<594). Good.
- Average engagement distance for top bots 175-220; our aiming scoring might still shoot far when no close; firing at far uses cooldown, could reduce close damage. But if no close target, no cost except cooldown may still be active when close appears. That's minor. Should we restrict firing to t<1.2 (~430px) for direct? Top bots average firing distance to nearest opponent 185; target distance maybe similar. In FFA, plenty close targets. Restricting far shots improves hit rate and keeps cooldown ready for close. But if only far target visible behind walls? In open map all visible; far shots could still damage. Bullet lead at 500px, target 1.4s travel; bots change direction; hit probability low. Old had t<1.32; hit rate 28.9. Our 1.65 might lower hit rate. Let's use t < 1.45 (~522px) for direct; prob = 1 - t/1.6. Bank t up to 1.25 (450px). That's reasonable. Many maps within 400. Use direct t<1.45. At 450px, 1.25s travel, possible. If no target in range, no fire. Fine.
- Target scoring `dist>520 base -=8` then direct not possible if t>1.45 (522px), so no issue. Remove or keep.
- `interceptTime` gives t based on target moving; if target moving away at speed 100, bullet closure 260, dist 400 => t=1.54 >1.45, no direct shot even though distance 400; probably wise because long lead. If moving toward, t shorter. Fine.
- Direct fire target score prob; good.

Let's double-check target intercept root selection. With a<0, roots: one positive, one negative. `mn` negative, `mx` positive; picks mx. Good. If target velocity zero: a=-S², b=0, c=dist², disc=4S²*dist², roots = (-0 ± 2S*dist)/( -2S²) = ∓ dist/S; mn negative, mx positive; picks mx. Good.
- In `interceptTime`, if `b` discriminant etc; fine.

Now we must be careful about `rules.bounces` might be 1 but bullets have `maxBounces`; trace uses b.maxBounces if defined. Good. For bank shots, we only use 1 bounce; if rules bounces could change? same round. fine.

One big question: Does the engine expect `aimAngle` or `turretTurn`; we return aimAngle plus move/turn/fire. good.

Let's review `AGENTS.md` instructions: "只在回复里交付复盘和完整控制器，不调用工具或读写文件。体检时只按握手要求简短回复。" We're doing that. "赛后发言发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字。赢得漂亮就夸自己一手。谁在墙后阴了你，下把想找他算账就点名。嫌人家只会苟，或者自己把倒车写成了冲锋，都可以笑两句。没话说，两处都能留空。" We'll keep speech ≤24 chars. "先写「## 复盘与思考」... 需要更新私有备忘时写「## 战术笔记」全文。再写「## 赛后发言」...最后完整代码块". Order exactly. We'll follow.

Need "复盘挑一件真影响输赢的事" — focus. Use measured numbers:
- 45 shots, 13 hit (28.89%), damage dealt 170 (2 kills), damage taken 400, avg survival 8.97s, 4 deaths. Zone damage 0, stuck ratio 0.09%, 45 shots 13 hits; "打了几发才命中" perhaps "平均 3.46 发才命中 1 发" (45/13=3.46). "多少血丢在圈外" = 0; "拿战报里的数说话": zone damage taken 0, so not died in zone. Death times: 649/60=10.82s, 849/60=14.15s, 253/60=4.22s, 403/60=6.72s. Snapshot after hp? deaths at these ticks. "第 3 局 253 帧（4.2 秒）就出局，第 4 局 403 帧（6.7 秒）". "4 局全死在圈内，圈伤 0" (zoneDamageTaken 0). Good point: survival not zone. "卡墙 0.09%，所以不是卡墙". Focus on receiving damage because evasion/positioning.
- Specific pattern: In first death series (tick 510–649) command repeatedly `move=-1`, `turn≈0`, `fire=false` (but fire false may be cooldown; don't overclaim). It was moving straight back while hp 72→0 over ~2.3s; saw incoming bullets from multiple directions. In first match hp72 at 510, hp0 at 649: lost 86? Wait hp72 at tick510 then hp58 at 555, 44 at570, 16 at600, 2 at615, 0 at649. Actually hp at tick510 was 72, so lost 72 over 139 ticks (2.3s); was already at 72. It was moving reverse. In match 4 at tick255 hp58 nearWall and stayed x=860 for 90 ticks while hp dropped to 0 by 403; at tick390 fired true. We can cite without overloading. "裁判快照里多次出现连续 move=-1、turn≈0 的直线后撤，随后 3–5 发内掉完". Check match 1 command move -1 turn ~0; yes. Match 2 alternated; match 3 move 1 straight; match 4 move 1 straight. So "直线位移、横向闪避少" true. Old dodge only checked 0.55s ahead, 30px threshold, turn=0 when dodging, forward/back along heading. Good.
- Our fix: predict live bullets 0.85s including one bounce; test 16 directions × forward/reverse full-speed trajectories with turn-rate-limited arcs, pick max clearance; if baseline predicted clearance <38px, override; zone constraint penalty; keep moving. This addresses straight-line and bounce. Also reposition to lower exposure (LOS count/clusters), pickups.
- "上回猜错就认": We can say "原以为守住圈、近弹时前后挪一步就够；数据打脸：圈伤 0 而受弹 400，4 局平均存活 8.97 秒。" That acknowledges wrong assumption. "没把握的留作猜想": "反弹轨迹预测能否覆盖贴墙折射、以及避战后 0.85s 模拟能否匹配引擎 60Hz 步进，留作下一轮验证；若存活上来但伤害下降，就再调开火优先级." Good.
- Plan of attack: early don't hug center with 3+ LOS, shield/rapid/heal; when threatened use computed dodge; focus low HP/aiming at me; still fire bank/brick.
- What to inspect after match: avg survival, damage taken, pickups, hit rate, deaths within 2s of spawn, and rate of dodged vs hit; "看 avgSurvivalSec 是否从 8.97 明显上升、damageTaken 是否低于 400、pickups 是否超过 1、以及死亡前 0.5 秒是否仍有可用的更优航向". Since only one round maybe. Be concise.
- No need mention code details too deeply; focus.

Tactical notes full:
```
## 战术笔记
- 战绩基线（第1轮 ffa）：4局，2杀4死，45发13中（28.9%），170伤害/400承伤，均存活8.97s，第9名；圈伤0，卡墙0.09%。死亡帧：649/849/253/403（约10.8/14.1/4.2/6.7s）。
- 核心修正：存活优先于对枪。0.85s弹道预测含1次钢墙/边界反弹；每帧模拟16方向×正/倒车全速，按最小弹距、多弹暴露、出圈、撞墙打分；基线净空<38开始比较，优于+3.5即接管。
- 走位：规划每8帧；3圈半径×16角度候选，贴最近可走格；重机动/少暴露：LOS=0/1有奖，3+重罚；敌人准星覆盖、拥挤、泥地、弹道格扣分；目标点60内粘滞2.4；到点/过近有罚避免原地转。
- 道具：维修按已损血计（低血+18），护盾30（已有不拿），极速32（剩余>1.5s不拿）；按价值×2减路程/危险/争夺；540px外不绕。拾取直接接近：80px内且16.5px净空无阻时直冲，距22停。
- 火控：直射解二次拦截；t<1.45，炮塔对齐容差 atan2(15,dist)（0.025~0.09）；优先残血/正在瞄我/炮口误差小/粘滞目标；无直射才试钢墙面反弹(2目标)或砖墙破墙(3目标)。
- 脱困：9帧有指令位移<0.22即选24/45/66px都净空的方向，最小转角（正/倒车取小者），原地转正后0.8s内退出。
- 待测猜想：0.025s步进模拟与60Hz引擎的转向/墙滑差异；倒车弧线候选是否够用；强避战是否拉低击杀；反弹命中占比是否上升。下一轮看 avgSurvivalSec、damageTaken、pickups、hitRate、zoneDamageTaken、bounced deaths。
```
This is full notes. Good. Keep within reasonable length. "均存活8.97秒" etc.

Speech:
"首杀拿了，命没保住；这轮先拐弯再点名。" Count 20ish. Good.

Now let's finish code check thoroughly; maybe discover bugs.

Let's walk through first frame (tick 0):
- arrays built; rulesVersion memory undefined → no reset; memory.rulesVersion set.
- threats none; danger zeros + enemy aim rays.
- memory.goal undefined → plan:
  - memory.faces build.
  - distC maybe; if > zr-14 urgent else pickups/tactical.
  - findPath A*; smooth; set goal/path/pathIdx=0.
- steering: idx0; path; navDesired; navDist.
- moved=99, lastMove undefined; unstickActive false; no stuck.
- base nav command.
- threats length 0, no evasion.
- memory prevX etc.
- aiming: load faces; ready cooldown probably 0; enemies list maybe all 12 visible; calculates direct shots. At tick0 enemies maybe within LOS; fire if aligned (turretAngle initial maybe equals angle or target?). If not aligned, no fire; rotates.
- return.
Works.

Check `state.rules.friendlyFire` may be false; okay.

Check `tick === 0` plan; every 8 frames.

Now let's examine path steering while direct pickup approach and stuck detection interplay. fine.

Potential bug in stuck detection: `memory.lastMove` stores the final move after evasion. If we were evading into a wall and blocked, stuck increments; good. If we are rotating in place during unstick, `move=0` so lastMove=0 next frame; no stuck. But `unstickActive` computed from `tick < memory.unstickUntil`: if set at tick trigger to tick+48, active through tick+47; fine.
- During unstick command, if `abs(udiff) >=0.38`, move=0, turn = clamp; actual rotation works (turn independent of move) presumably. If engine requires move for turn? In tank games, turning allowed stationary; snapshot at tick105 speed 0 with turn=-1; so yes. Good.
- In simulation, turning allowed even if wall; we turn and possibly move once unblocked. good.

Potential bug: `memory.unstickReverse` boolean stored; in command `memory.unstickReverse ? Math.PI : 0`; fine.
- `memory.unstickHeading` might be undefined if no unstick; guarded.
- When stuck triggers, `unstickActive=true`; command uses heading.
- At that frame, evasion baseline sim uses stand (because unstickActive); if bullets threaten, evasion might override unstick; then memory.lastMove nonzero and next frame unstick still active; maybe repeated. Fine.

Let's assess whether base trajectory simulation uses `navDesired` even if nav command move=0 (navDist<2): we set baseTr stand if navDist<2. good.

Check evasion continuity bonus comparing `memory.evadeMode === 1` with rev: If memory.evadeMode is boolean true? We store `evadeInfo.reverse ? 1 : 0`; good. Initial undefined but heading undefined so short-circuit. JS `&&` short-circuits; first condition `memory.evadeHeading !== undefined` false. good.

Check `evalTrajectory` zone threshold we chose? Need code consistent. Let's use `(zr - 3)` and penalty `maxZoneEx * 5 + 12` maybe. We'll decide exact in code. Let's set:
```
      const ex = d - (zr - 4);
...
    if (maxZoneEx > 0) sc -= maxZoneEx * 5 + 14;
```
Fine. If final zone candidate arcs 2px outside → -24; okay.

Now a crucial check: Our simTank candidate evasive heading uses full throttle `mag=1` at all times, but actual command when evading sets move=±1 and turn=clamp(diff*3.2). Yes matches. For reverse mode: sign=-1, chassisTarget=ang+π. Actual command `turn = clamp(ediff*3.2)`, `move=-1`. Matches. Good.
- Terrain speed in sim uses cell at current x,y; actual engine may use terrain at new position or center; close. Mud/boost scale matches rules. Good.
- If tank in mud (scale 0.55), candidate turning circle radius small? speed 57.75, yaw 3.8 → radius 15.2; okay.
- If tank on boost (152.25), speed high, turn radius 40px; simulation catches room. In actual snapshot boost speed 152.25 at death, matches 105*1.45. Good.

Now potential issue: When a candidate trajectory's `simTank` hits wall, we freeze x,y for that and subsequent steps but th continues turning; in actual engine, if tank is still commanded forward into wall, it may slide along wall or remain; freezing is conservative for bullets? It also means later positions may not reflect turning away once wall cleared in sim; at later steps if circleBlocked false, it would move (since th updated) — actually our code checks each new step after freeze; if th turned sufficiently, nx,ny along new th may be unblocked and it will move. That's reasonable. wallAt penalty still applies even if escaped. good.

Now maybe we can still improve early survival by not selecting pickups across map. Let's examine pickup scoring vs tactical score. Suppose spawn at center (560,360), heal at same location full hp → skip; shield at 220,360 dist 340; rail? pcd 340<zr-4; val30*2=60 - 25.5 - zonePen (dc=safeR? 340<617 ->0) - danger small - minEnemy maybe an enemy 200 away none penalty; score ~34. Tactical max score maybe: near enemies around? At tick0 enemies scattered; if nearest enemy 250, open map LOS count maybe 3 -> losPen ~? candidate far from enemies maybe near 400 => +6 plus losCount? If candidates near center see many 4+ -> penalty. Maybe best tactical ~+5. So pickup shield selected; bot goes left 340px (3.2s). That's plausible; shield worth a hit. But center might be hot; route 3.2s through crossfire. Top bots pickup 4-9 across 4 maps (~1-2/map). Fine.
- Rapid at 900,360 similarly.
- What about shield already active? returns 0 skip. Good.
- Heal at full skip; when damaged, heal value 40+18=58*2=116 - distance penalty; likely rush heal if available. Good.
- There are random respawns every 7s, up to 6. Our planner checks cheap.
- Pickup planning every 8 frames; if a new better pickup appears, updates. Good.
- If `memory.goal` pickup exists and direct approach gives navDist 0 when d<=23; base command move=0; pickup auto collected. Fine.

One issue: `p` might be undefined or missing type; pickupValue returns 0; fine.
- `p.type` for heal is 'heal', shield 'shield', rapid 'rapid'? Prompt says "维修包、护盾、极速" but state.pickups type examples in spec? It says `pickups[] 有 x,y,type(heal 按最大血量维修40%、rapid 缩短冷却至50%持续8秒、shield 抵挡一发且不叠加)`. Good. Our names match: 'heal','shield','rapid'. Great.

Now check `rules.friendlyFire` exists false; we ignore same team bullets. Fine.

Let's think about interception and bullet starting offset: muzzleInset maybe bullet starts at tank edge; negligible.

Let's consider if `fire` should be true only once per cooldown; engine accepts fire boolean and cooldown handles. fine.

Now maybe our bot will be too evasive and lose DPS; it still fires independently while evading, so no DPS loss except missed due movement/turret. Turret independent; movement doesn't affect aim except target lead uses target velocity and our position; we aim from current me position at time of fire. We compute lead each frame from current me to predicted target; good. Evasion changes own position, recomputed each frame. Shooting unaffected. Good.

One potential issue: Our evasion overrides movement, but the shooting aim uses predicted position relative to me; okay.
- Path planning while evading: plans every 8 frames using current position, goal maybe jump; fine.
- Stuck detection during evasion: if bullet arcs cause zero movement due wall, unstick triggers; okay.

Let's analyze opening: match 3 open field, at tick105 old bot speed 0 turning (turn -1) with hp58. New bot would never turn in place except unstick; nav moves 0.42 while turning. Evasion candidates each frame from tick0 bullets; hits maybe less. Good.

Let's maybe add simple enemy tank avoidance in movement simulation? Not necessary but could avoid body collision. If our trajectory runs into enemy tank, engine separation pushes/slows; candidate sim ignores. Tactical path hazard penalizes cells near enemies; fewer collisions. Fine.

Let's finalize code syntax. I'll write it now mentally fully and scan for missing braces/variables.

Full code:

```
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  ...
  const healRatio = consts.healRatio || 0.4;
```
Use healRatio in pickupValue.

All nested functions:
- terrainSpeedAt
- pointBlocked
- circleBlocked
- segClear
- fastLos
- bulletClear
- nearestWalkableCell
- zonePenalty
- traceBullet
- addDanger (after danger array)
- pickupValue
- tacticalScore
- buildFaces
- smoothPath
- findPath
- bouncePoint
- findBankShot
- findBrickAttack
- interceptTime
- plan
- simTank
- evalTrajectory
Potential hoisting conflict: `findBankShot` uses `memory.faces`; plan sets. fine.
Function `traceBullet` defined before use or hoisted; fine.
`addDanger` defined after `danger` variable; called after; fine.
`plan` calls `findPath`, `smoothPath`, `buildFaces`, etc. hoisted.
`simTank`, `evalTrajectory` defined before called or hoisted. fine.

Order in code can be: helpers, trace, threats/danger, planning helpers, plan, main planning calls, sim/evasion, movement, aim. Long but okay.

Let's re-evaluate `nearestWalkableCell`: old code uses `if (!blocked[r0*cols+c0]) return...`; if not found within R, returns null? Old after loops if !best scans all; returns first walkable. Let's include.
```
  function nearestWalkableCell(c0, r0, maxRad) {
    c0 = _clamp(c0, 0, cols - 1);
    r0 = _clamp(r0, 0, rows - 1);
    if (!blocked[r0 * cols + c0]) return { c: c0, r: r0 };
    const R = maxRad || 8;
    let best = null, bd = 1e9;
    const rMin = Math.max(0, r0 - R), rMax = Math.min(rows - 1, r0 + R);
    const cMin = Math.max(0, c0 - R), cMax = Math.min(cols - 1, c0 + R);
    for (let rr = rMin; rr <= rMax; rr++) {
      for (let cc = cMin; cc <= cMax; cc++) {
        if (blocked[rr * cols + cc]) continue;
        const d = (rr - r0) * (rr - r0) + (cc - c0) * (cc - c0);
        if (d < bd) { bd = d; best = { c: cc, r: rr }; }
      }
    }
    if (best) return best;
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        if (!blocked[rr * cols + cc]) return { c: cc, r: rr };
      }
    }
    return null;
  }
```
Fine.

Check there is no variable shadowing problem: `const cols` top; functions parameter `c` etc. In plan `const addCand = function (x,y)`; inside uses `let c`, fine. In tacticalScore parameter named `px, py, idx, prevTac`. fine.
- In `traceBullet`, `const nx`/`ny` declared each iteration; fine. `hitAny` set when boundary or blocked. When boundary x<0, hitX true; we don't reflect position; okay.
- Wait in traceBullet, we check blocked at `(nx, y)` for x-axis motion, where `y` is within bounds normally. If y outside due bullet? bullet alive previous inside. fine. If `x` exactly W? bullet starts maybe inside. fine.
- If a bullet hits a brick via diagonal check (not axis), we set absorb true and alive=false; no bounce. good.

Now let's examine actual map walls: `blocked` marks bricks with durability>0. If a brick has durability 1 or 2, bullet should be absorbed (brick loses 1) and not bounce; our trace absorb sets dead; correct. For bank shots, faces only steel, so no bank off bricks. Good.
- Bullets can bounce off steel and boundaries once; trace allows one bounce. Good.

Now aiming direct and bank: Direct line check uses current map blocked including bricks. Bank uses steel faces; if brick destroyed between plan builds, faces only steel adjacent empty; next plan updates; fine.
- `findBankShot` uses `segClear(sx,sy,preX,preY,2.5,0)`; pre point offset from wall by 4.5; if shooter is on same side and no wall; good.
- If shooter is very close to wall? tank center min 18, pre 4.5, clear. fine.

Let's decide tolerance values exact in code:
```
const tol = Math.max(0.025, Math.min(0.09, Math.atan2(15, Math.max(70, bestDirect.dist))));
```
At dist 70 => atan2(15,70)=0.211 -> clamp .09; at 300=>.05; at 500=>.03. Good.
Bank: `Math.max(0.025, Math.min(0.06, Math.atan2(7, Math.max(60, action.d1))))` at d1=100 -> .0699 -> clamp .06; at 300 -> .023 -> .025; fine.
Brick: `Math.max(0.045, Math.min(0.11, Math.atan2(15, Math.max(50, action.dist))))`.
- In `action.dist` exists for brick; `action.d1` for bank. Good.

Let's consider whether bank shot should use tolerance based on d1 (first leg) or total; old uses d1. Fine.

Now target selection noLos: For noLos items, base score doesn't include turret alignment; when selecting bank/brick, we try top by base. Fine.
- If bank/brick action aimed, `memory.targetId` set; sticky bonus next direct check if same enemy becomes direct +7. Good.
- If no direct and no action but noLos exists, we aim at `noLos[0]`; this might be a bank-shot target with no valid bank; fine.
- If enemy behind brick, brick attack exists; if brick is blocking several, we might shoot brick even though target is moving; okay.

Let's think about memory.targetId undefined vs null; using `!== undefined && ===`; if botId id maybe 0; if e.id is 0 and targetId 0; `memory.targetId !== undefined && memory.targetId === e.id` works. Good.
- `e.id` could be undefined? spec has id; fine.

Now code final return. Let's maybe run a mental syntax check on `simTank` and `evalTrajectory` variable names.

Potential naming collision: `const threat = Math.abs(...) <0.24;` inside aim loop; `threats` array top-level different. fine.
- `const ready` maybe me.cooldown could be negative? <=0.025 true. fine.

Let's think about path planning & goal selection tied to `prev` and `bestScore`: When pickup candidate sets bestScore, then tactical `addCand` compares. If pickup score high and tactical lower, keeps pickup. Good. When urgent zone overrides, skip all. Good.
- However `bestScore` when bestGoal from urgent zone =1e9; not used later. fine.
- If no pickups and no tactical candidates (all filtered), bestGoal null -> fallback zone. Good.
- In fallback, if nearest walkable cell is walled off? A* may fail; then second fallback? We try center; if fail path remains null -> memory.path = [{me.x, me.y}]. Bot stays until replan. Rare. Could add fallback path toward free heading? Unstick might not trigger because lastMove 0. If blocked-in sealed area impossible in maps. fine.

- Plan force flag: At trigger stuck, we set `memory.forceReplan=true; memory.planTick=-999;` but plan is only called at top before stuck detection, so next frame plan. fine. During unstick, plan runs next frame using old goal; fine.
- At arrival (path last node within 8) set forceReplan=true during steering after plan; next frame plan. fine.
- At pickup gone set forceReplan before plan; plan same frame. good.
- Rules reset sets forceReplan true; plan same frame. good.

Let's review main top-to-bottom order variables that must be declared before use:
- `danger` used by tacticalScore/findPath; danger defined early after threats. `threats` built before danger. Good.
- Function declarations (hoisted) reference variables defined later? They run after all top-level init. fine.
- Main `plan()` call after plan function declaration and path helpers; fine.
- `simTank/evalTrajectory` defined before evasion call? If function declaration hoisted, can be after? We'll place before evasion call. good.
- Aiming uses `memory.faces`; before aim ensure faces; we can place `if (!memory.faces) memory.faces = buildFaces();` near aiming.

Let's now think if any part might output invalid move/turn e.g., NaN if `navDesired` undefined. `navDesired` init me.angle (number). Path node coordinates numbers. Good. `turn` clamp. `aimAngle` numeric. If `enemies` empty no issues. If `me.angle` undefined? spec has; if not, Math.cos(undefined)=NaN; assume present. Could default me.angle||0? We can set `const myAngle = me.angle || 0` but we consistently use me.angle; state always has angle. fine.

Let's maybe add `const myAngle = me.angle || 0` to be safe? Then use myAngle throughout instead of me.angle. We use me.angle in many places; could define but not necessary. Spec guarantees angle. Same x,y.

Now write final code fully. Before final answer, let's re-evaluate if using `Float32Array.fill(Infinity)` works: yes. `new Float32Array(n)` length; fill(Infinity) sets. good.
- In A*, `gScore[cur]` for start 0; for others finite if pushed. good.
- Heap `hpush/hpop` works; let's re-check `hpush` carefully:
```
function hpush(idx, fv) {
  let i = heapI.length;
  heapI.push(idx);
  heapF.push(fv);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heapF[p] <= fv) break;
    heapI[i] = heapI[p];
    heapF[i] = heapF[p];
    i = p;
  }
  heapI[i] = idx;
  heapF[i] = fv;
}
```
After push, heapI.length = old+1; element at i (old length) is idx initially. Loop moves parents down into index i; at end assigns idx. Correct.
`hpop`:
```
function hpop() {
  const top = heapI[0];
  const li = heapI.pop();
  const lf = heapF.pop();
  const len = heapI.length;
  if (len > 0) {
    let i = 0;
    while (true) {
      const l = i * 2 + 1;
      if (l >= len) break;
      const r = l + 1;
      let m = l;
      if (r < len && heapF[r] < heapF[l]) m = r;
      if (heapF[m] >= lf) break;
      heapI[i] = heapI[m];
      heapF[i] = heapF[m];
      i = m;
    }
    heapI[i] = li;
    heapF[i] = lf;
  }
  return top;
}
```
If len>0, li is last element (could be top if only one? If len>0 means original length >=2, top was first and li last different). Fine. If original length=1, len=0, return top. good.
- We store `parent` Int16Array fill(-1); n up to maybe 504; cell indices fit int16. Even if arena bigger? W=1120,H=720 fixed. fine.
- `heapI` might contain duplicate cells; closed check; gScore decreases parent updated; if stale entry popped after closed skip. good.

- `smoothPath`: If segClear from actual me to raw[far] fails for all, far=i; then push raw[i] even if not reachable? raw[0] should be current cell center reachable; if actual me inside cell, line to center circle clear unless cell near wall; tank center in walkable cell, cell center may be closer than tank radius to wall? In a 40px corridor, center is 20px from walls; radius 16.5; clear. If me near corner of open cell, line to its center stays inside cell, distance to wall >=? Any point in cell can be within 0.1px of wall if hugging wall; line from near wall to cell center with circle radius 16.5 would intersect wall because start near wall! Indeed if tank center is 18px from wall (minimum), and cell center is 20px from wall, circle of radius 16.5 at start: 18-16.5=1.5px clearance from wall, so circleBlocked at start checks if distance from center to wall cell <16.5. If tank center is 18px from wall, distance to wall boundary =18 >16.5, so not blocked. If tank center is 18.2, fine. Tank radius 18 means center can't be less than 18 from wall; our clearance radius 16.5 leaves 1.5 margin. Good. So start clear. Line to cell center stays ≥18-ish; okay. Good.
- `circleBlocked` for rad 16.5 checks cells within bounding box; if center 18 from wall, no intersection because 18>16.5. fine.
- If tank center is actually slightly inside wall due collision resolution? no.

Let's check bank shot `segClear(..., 2.5)` start at me; tank center not within 2.5 of wall; clear.

One more consideration: In `traceBullet`, bullets list includes our own bot's bullets from same `botId`? engine bullet `botId` maybe same for all bullets fired by this bot; we skip. Enemy bullets `owner` maybe id differs. good.
- `bullets` may include bullets that already collided? engine only active; fine.

Let's consider whether threat filtering `min2 < 155*155` excludes bullets whose path is currently >155 away but our evasive heading could choose moving toward them; candidate evals only include threats that could hit baseline or alternative? If we move 89px toward a bullet that was 200px away, relative pass could be 200-89=111 (still >21) unless bullet path also moves toward; but minStatic computed bullet positions over time relative to our stationary point. If bullet passes 155px from our current position at some time, our moving 89px toward it could reduce to 66px >21; not a hit. So exclusion safe. Also danger map might ignore bullets 155px away; they are not immediate. good.
- However a bullet could be at static min 160px at t=0.8; our position then might have moved 89px in the direction, and bullet continues after t=0.8 to hit at t=1.2? Our threat horizon only 0.85; path planning replans every 0.13s, so we'll detect later. Fine.

Time horizon 0.85s matches average survival 9s; okay.

Let's think about simulation scoring `minGlobal` initialized 70; if threats array includes a bullet whose trace `al` all true but far, minD maybe >70; capped. good.
- Per-threat loop includes all threats; if many, expoPen for bullets <46. fine.

Now possible major issue: Evasion baseline `baseEv.clear < 42` uses min clearance over baseline simulation with `navDesired` and nav control. If the tank is stationary (navDist<2) and a bullet is approaching from far with predicted min 50, no evade; if min drops below 42 later, starts evading. At 360px/s, point at which clearance becomes 42 occurs when bullet about 0.3-0.5s away maybe enough to turn? Starting evade when predicted miss 42px means pass distance 42; actual tank radius+bullet 21; we have 21px margin. With turn lag, may or may not avoid; earlier trigger might help. Increase threshold to 55? At 55px static, still enough time? A bullet passing 55px from our future path can become hit if we don't move; but it's a miss currently. Evade at 55 gives earlier movement and turns. Could cause more dodging; good for survival. But "clear<42" maybe too late for perpendicular turns. Candidate simulation accounts for turning; if baseline clear 50 (safe miss) and we don't evade, we're fine (actual miss 50 margin 29). If baseline clear 40, we evade; at that point bullet predicted to pass 40px; still margin 19. Candidate needs clearance >40; turning may not help in time; if no improvement we stay. It's okay. Starting earlier when true hit uncertain could be better. Could trigger when `baseEv.clear < 45` and take if best score +3.5. Let's set trigger `< 45` and take conditions `navClear<40`. Hmm. The threat of a bullet 42px away from predicted path is not hit; dodging isn't necessary. Our simulation is accurate enough with 9px error. Set threshold 42. Fine. Candidate scoring includes margin <38 penalty. Good.

- We could add unpredictable jitter to movement to make enemy lead harder. Our evasion changes direction only when needed; nav is deterministic. Enemy aiming uses lead on current velocity; our heading can change abruptly at nodes, causing misses. Good. Could add periodic weave in open field, but might hurt path. Not necessary.

Let's think about potential over-aggressive pickups leading to early death: The evasion prevents some. Tactical position avoiding enemies may not be used while chasing pickup; evasion still. Fine.

Now let's check line counts; code maybe 700 lines. The final answer length might be large but okay. Desired oververbosity 5; code length necessary. We can perhaps trim comments. No need comments except helpful. Let's ensure user wanted complete controller; yes.

Let's maybe simplify some sections to reduce risk of bugs. But code is already designed. Let's look for any typo: `const _clamp` etc.

I will write the final code now in my head and then transfer to final. Need ensure headings exactly "## 复盘与思考", "## 战术笔记", "## 赛后发言", code block.

Let's review "战术笔记" instructions: "想更新私有备忘时写「## 战术笔记」全文". We'll include full notes. Good.

Now let's re-evaluate if we should mention round/mode in review: "第 1 轮 ffa 第 9 名..." Good.

Let's think if "赛前规则简报 · 第 2 轮" says next round mode ffa, and "rulesVersion 2, 下一轮规则参数与刚结束的比赛一致." So same. Our controller uses `rulesVersion` checking. good.

One more technical nuance: `rules {"maxHp":100,"tankSpeed":105,"bulletSpeed":360,"cooldown":0.82,"damage":14,"bounces":1,"shrinking":true,"vision":0,"autoPickups":true,"friendlyFire":false,"timeout":16}`. State `constants` includes `chassisTurnRate`, `turretTurnRate`, `tankRadius`, etc. Good.
- `modeConfig` has `zoneShrinkRate`, `zoneDamagePerSec`? not in state.modeConfig only in prompt; our bot doesn't need damage rate except zone avoidance.
- `safeZone` center fixed; state.zone coordinates. good.
- `zoneMinRadius 55`; our safeR works.

Potential issue: `zone.radius` might be `null` or 0 when inactive? no. We use `zone.radius !== undefined ? zone.radius : ...`; if null, Math.max(1,null)=1 (oops null coerces 0), bad. Could use `zone.radius !== undefined && zone.radius !== null ? zone.radius : ...`. Spec gives number. To be safe, implement null check. Similarly zone.x. Let's use:
```
const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
```
and zx/zy. Good.

- `me.rapid` maybe number; handled.
- `e.cooldown` maybe number; handled (fallback 0 -> threat bonus). Could use `e.cooldown !== undefined ? e.cooldown : 9`? If undefined for enemy, they may fire anytime; adding +6 fine. Not major.
- `e.maxHp` etc. fine.

Now let's maybe test a simple scenario in mind: Open field, one enemy at 200px, moving perpendicular 100; me at (560,360); no walls; bullet speed 360; intercept t maybe 0.58; predicted point; direct clear; aim. Good. Turret angle error computed; fire when aligned. Movement picks tactical cell away; evade if bullets.
- Bullet from enemy at 200px aimed at me with travel .55s; on frame it appears in bullets; trace; threats include; nav baseline clearance maybe 0 (if aimed at predicted position) <42; candidates 16 headings; sim forward/reverse; best heading perpendicular clearance ~? Our tank can move at 105; bullet at 360; over .55s bullet travels 198, we move 58; perpendicular offset 58 >21, so clearance ~58; score good. It turns toward perpendicular; if bullet from front, perpendicular requires 90° turn (0.41s) while bullet hits in 0.55s; our actual motion during turn initially forward toward bullet? Wait desired heading 90° to side; forward mode arcs; at first step we move forward (toward bullet source if bullet from front) while turning; in 0.41s we travel ~? full speed 105 arc radius 27.6, 90° arc length 43px toward front/side; bullet aimed with lead at our previous velocity? It may miss or hit? Simulation models arc and computes clearance; if arc moves toward bullet, clearance may be low; reverse mode maybe arcs backward (away) and aligns to heading via chassis turning toward rear (0.41s) while moving backward initially away from bullet; candidate eval chooses best. Good. Our simulation accurately models that candidate. This is strong.
- If bullet from side, forward heading current may move parallel; candidate can continue; clearance maybe >42 no evade. fine.
- If bullet aimed at our current position without lead and we're moving straight, it will pass behind us? Actually if enemy doesn't lead, any perpendicular motion avoids; our simulation checks actual trajectory over time and sees clearance increasing. If clearance >42 no evasion; we keep nav. Good.

Death log incoming bullets are often already bounced once; trace uses current velocity and no further bounce (bouncesLeft=0); included. Good.

Now one concern: `threatRange` uses bullet path length 0.85s + our move; bullets can be currently very far but still hit after 0.85? Later detection. fine.

Let's write final code carefully. I will include comments sparingly (e.g., section headers) maybe helpful but not necessary. The prompt wants controller; comments fine.

Let's double-check "post-race speech" max 24 chars: "首杀拿了，命没保住；这轮先拐弯再点名。" Count characters (Chinese): 首1 杀2 拿3 了4 ，5 命6 没7 保8 住9 ；10 这11 轮12 先13 拐14 弯15 再16 点17 名18 。19 = 19 chars. Good ≤24. It's one sentence with semicolon. Nice.

Now review section text draft:

```
## 复盘与思考
第 1 轮 ffa 第 9 名、7.7 分；实测 45 发 13 中（28.89%，约 3.5 发中 1 发），造成 170 伤害、承伤 400，2 杀 4 死，平均只活 8.97 秒；圈伤 0，卡墙 0.09%。所以输的不是圈，是活不到圈缩。
真正影响输赢的是“被集火时还在走直线”：4 次阵亡在 4.2/6.7/10.8/14.1 秒，快照里多次是连续倒车或直线位移、横向变向少，旧闪避只看 0.55 秒内 30px 的近弹且只比较车头前/后。上一版以为守圈+近弹前后挪一步就够，这个判断被 400 点承伤否掉。
这版主改：0.85 秒弹道前推（含一次钢墙/边界反弹）并对 16 个方向×正/倒车按真实转弯率推演，选最小近弹距离最大、且不出圈不撞墙的弧线；规划改成低暴露站位（少同时被 2 个以上敌人直瞄）和顺路道具，脱困不再长时间直线倒车。
没把握的猜想：0.025 秒步进与引擎 60Hz 的细微差异、以及贴墙反弹预测是否足够准，留待下轮验证；打完看三件事：均存活是否明显高于 8.97 秒、承伤是否降到 400 以下、拾取是否多于 1 个；若活得久但杀人反而少，再调开火/站位权重。
```
Count "拾取是否多于 1 个": total pickups 1 (rapid). Good. "4 次阵亡在 4.2/6.7/10.8/14.1 秒": we list map3 4.2, map4 6.7, map1 10.8, map2 14.1. Correct.
- "45 发 13 中" yes total shotsFired 45, shotsHit 13. "造成 170 伤害、承伤 400" yes. "2 杀 4 死" yes. "第9名 7.7分". Good.
- "旧闪避只看0.55秒内30px的近弹且只比较车头前/后" from code yes. It also sets turn=0 and move=dodgeSign. Good.
- "4 次阵亡... 快照里多次是连续倒车或直线位移" yes.

Maybe "打了几发才命中" phrasing: "约 3.5 发才中 1 发" explicit. Good.
- "多少血丢在圈外": zone damage 0; mention.
- "上回猜错就认，没把握的留作猜想": included exact.
- "第一轮还没交手，写清准备怎么打、打完看什么": included strategy and metrics.
- "战绩只报实测": yes.

Tactical notes:
```
## 战术笔记
- 基线：ffa 4 局，45 发 13 中（28.9%），170 伤害 / 400 承伤，2 杀 4 死，均存活 8.97s，圈伤 0，卡墙 0.09%。死亡帧 649/849/253/403（≈10.8/14.1/4.2/6.7s）。
- 核心：先活。0.85s 弹道前推含 1 次钢墙/边界反弹；每帧 16 方向 × 正/倒全速弧线（0.025s×34 步）评分：最小弹距、多弹近距暴露、出圈、撞墙；基线净空 <42 且优于 +3.5 才接管。
- 走位：8 帧重规划；16 角度 × 3 半径，落墙时贴最近可走格；0/1 条敌 LOS 加分，2 条微奖，3+ 重罚；罚准星覆盖、拥挤、泥地、弹道格；目标粘滞 2.4，近身到点扣分防原地转。
- 道具：维修按已损血（低血 +18），护盾 30（已有跳过），极速 32（剩余 >1.5s 跳过）；价值×2 − 路程/圈危险/争夺；80px 内直冲，净空 16.5，距 22 停。
- 火控：直射二次拦截，t<1.45；优先残血/正瞄我/粘滞；对齐容差 atan2(15,dist) 夹 0.025~0.09；无直射才试钢墙反弹（2 个目标）或砖墙（3 个）。
- 脱困：连续 9 帧有指令却位移 <0.22，挑 24/45/66px 都净空的方向，正/倒取小转向；原地转正后最多 0.8s 脱出。
- 待验证：0.025s 模拟 vs 60Hz 引擎的转向/墙滑误差；倒车弧线是否真能救近弹；低暴露站位会不会降低击杀；反弹命中占比能否继续升。下轮看 avgSurvivalSec、damageTaken、pickups、hitRate、zoneDamageTaken、bounce deaths。
```
Wait time 0.8s: `unstickUntil = tick+48` frames = 0.8s if 60Hz. Yes.
- Our notes say "基线净空 <42 且优于 +3.5 才接管" matches code `baseEv.clear<42` and score improvement >3.5; additional cases clear<26 etc. Fine.
- "2 条微奖" code losCount===2 gives +0.2 (small), yes. Could just say 3+重罚.
- "16 角度 × 3 半径" code radii [0.40,0.70,0.94] = 3. yes.
- "80px 内直冲" code direct pickup branch d<80. good.
- "距 22 停" code stopD 22. good.
- "t<1.45" yes.
- "对齐容差 atan2(15,dist) 夹 0.025~0.09" yes.
- "脱困...最多0.8s" code tick+48. yes.
- "低暴露站位" yes.

One nuance: Notes mention "0.85s" but SIM_N*SIM_DT=34*0.025=0.85. good.

Now final code writing. Let's make sure not to omit `healRatio`. Let's draft in final message. I need be very careful with braces. I'll write the code as a single coherent block.

Let me prewrite sections with exact code and then scan:

```
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;

  const rules = state.rules || {};
  const consts = state.constants || {};
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 1;

  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(48, zr * 0.36);
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;
  ...
```
We omitted `dt`; not needed. Good.
- `maxBounces` if rules.bounces 0, okay zero quote. fine.
- `me.maxHp` maybe 100; good.

Then arrays and reset. Good.

Let's ensure variable name `drow` etc.

I'll now write final.

## 完整回复

## 复盘与思考
第 1 轮 ffa 第 9 名、7.7 分：实测 45 发 13 中（28.89%，约 3.5 发才中 1 发），造成 170 伤害、承伤 400，2 杀 4 死，平均只活 8.97 秒；圈伤 0，卡墙 0.09%。所以输的不是圈，是活不到圈缩。

真正左右胜负的是被集火时仍走直线：4 次阵亡在约 4.2/6.7/10.8/14.1 秒，快照里多次连续倒车或直线位移、横向变向少；旧闪避只检查 0.55 秒内 30px 的近弹，且只比较车头前/后并令 `turn=0`。上一版以为“守圈 + 近弹前后挪一步”就够，这个判断被 400 点承伤否决。

这版准备这么打：0.85 秒弹道前推（含一次钢墙/边界反弹），对 16 个方向×正/倒车按真实转弯率推演弧线，选最小弹距最大且不出圈、不撞墙的路线；站位改成低暴露（少同时被多人直瞄）、顺路拿道具，脱困不再长时间直线倒车。没把握的猜想是 0.025 秒步进与引擎 60Hz 的细微差异、贴墙反弹预测是否够准；打完重点看三件事：平均存活是否明显高于 8.97 秒、承伤是否低于 400、拾取是否多于 1 个。若活得久但击杀反而少，再回调开火与站位权重。

## 战术笔记
- 基线：ffa 4 局，45 发 13 中（28.9%），170 伤害 / 400 承伤，2 杀 4 死，均存活 8.97s，圈伤 0，卡墙 0.09%；死亡帧 649/849/253/403（约 10.8/14.1/4.2/6.7s）。
- 核心：先活。0.85s 弹道前推含 1 次钢墙/边界反弹；每帧 16 方向 × 正/倒全速弧线（0.025s × 34 步）评分：最小弹距、多弹近距暴露、出圈、撞墙；基线净空 <42 且评分优 +3.5 才接管。
- 走位：8 帧重规划；16 角度 × 3 半径，落墙时贴最近可走格；0/1 条敌视线加分、3+ 重罚；罚敌人准星覆盖、拥挤、泥地、弹道格；目标粘滞 2.4，离目标太近扣分防原地转。
- 道具：维修按已损血（低血 +18），护盾 30（已有跳过），极速 32（剩余 >1.5s 跳过）；价值×2 减路程/圈危险/争夺；80px 内直冲，净空 16.5，距 22 停。
- 火控：直射二次拦截，t<1.45；优先残血、正瞄我、粘滞目标；对齐容差 atan2(15,dist) 夹 0.025~0.09；无直射才试钢墙反弹（2 个目标）或砖墙（3 个）。
- 脱困：连续 9 帧有指令却位移 <0.22，挑 24/45/66px 都净空的方向，正/倒取小转向；原地转正后最多 0.8s 脱出。
- 待验证：0.025s 模拟 vs 60Hz 引擎的转向/墙滑误差；倒车弧线能否救近弹；低暴露站位是否降低击杀；反弹命中占比能否继续升。下轮看 avgSurvivalSec、damageTaken、pickups、hitRate、zoneDamageTaken、bounce deaths。

## 赛后发言
首杀拿了，命没保住；这轮先拐弯再点名。

```javascript
function _clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function _normAng(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move: 0, turn: 0, aimAngle: 0, fire: false };

  const arena = state.arena || {};
  const W = arena.width || 1120;
  const H = arena.height || 720;
  const tile = arena.tileSize || 40;
  const cols = arena.cols || Math.round(W / tile);
  const rows = arena.rows || Math.round(H / tile);
  const grid = arena.grid || [];
  const dur = arena.durability || null;
  const tilesDef = arena.tiles || {};
  const T_STEEL = tilesDef.steel !== undefined ? tilesDef.steel : 1;
  const T_BRICK = tilesDef.brick !== undefined ? tilesDef.brick : 2;
  const T_MUD = tilesDef.mud !== undefined ? tilesDef.mud : 3;
  const T_BOOST = tilesDef.boost !== undefined ? tilesDef.boost : 4;
  const mudScale = tilesDef.mudSpeedScale || (state.modeConfig && state.modeConfig.mudSpeedScale) || 0.55;
  const boostScale = tilesDef.boostSpeedScale || 1.45;

  const rules = state.rules || {};
  const consts = state.constants || {};
  const tick = state.tick || 0;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 1;

  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(48, zr * 0.36);
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  const blocked = new Uint8Array(n);
  const tileType = new Uint8Array(n);
  const moveCost = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const row = grid[r] || [];
    const drow = dur && dur[r] ? dur[r] : null;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const t = row[c] | 0;
      tileType[idx] = t;
      let blk = 0;
      if (t === T_STEEL) blk = 1;
      else if (t === T_BRICK) {
        const dv = drow && drow[c] !== undefined ? drow[c] : 1;
        if (dv > 0) blk = 1;
      }
      blocked[idx] = blk;
      if (blk) moveCost[idx] = 99;
      else if (t === T_MUD) moveCost[idx] = 1 / mudScale;
      else if (t === T_BOOST) moveCost[idx] = 1 / boostScale;
      else moveCost[idx] = 1;
    }
  }

  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
    memory.targetId = null;
    memory.evadeHeading = null;
    memory.evadeMode = undefined;
    memory.unstickUntil = 0;
    memory.unstickHeading = undefined;
    memory.unstickReverse = false;
    memory.stuckFrames = 0;
    memory.lastMove = 0;
    memory.prevX = undefined;
    memory.prevY = undefined;
  }
  memory.rulesVersion = rulesVersion;

  function terrainSpeedAt(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return 0;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return 0;
    const idx = r * cols + c;
    if (blocked[idx]) return 0;
    const t = tileType[idx];
    if (t === T_MUD) return mudScale;
    if (t === T_BOOST) return boostScale;
    return 1;
  }

  function pointBlocked(px, py) {
    if (px < 0 || px >= W || py < 0 || py >= H) return true;
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return true;
    return blocked[r * cols + c] === 1;
  }

  function circleBlocked(px, py, rad) {
    if (px - rad < 0 || px + rad > W || py - rad < 0 || py + rad > H) return true;
    const minC = Math.max(0, Math.floor((px - rad) / tile));
    const maxC = Math.min(cols - 1, Math.floor((px + rad) / tile));
    const minR = Math.max(0, Math.floor((py - rad) / tile));
    const maxR = Math.min(rows - 1, Math.floor((py + rad) / tile));
    const rr2 = rad * rad;
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (!blocked[r * cols + c]) continue;
        const rx0 = c * tile, ry0 = r * tile;
        const nx = px < rx0 ? rx0 : (px > rx0 + tile ? rx0 + tile : px);
        const ny = py < ry0 ? ry0 : (py > ry0 + tile ? ry0 + tile : py);
        const dx = px - nx, dy = py - ny;
        if (dx * dx + dy * dy < rr2) return true;
      }
    }
    return false;
  }

  function segClear(x1, y1, x2, y2, rad, skipEnd) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const skip = skipEnd || 0;
    if (len <= skip + 0.001) return true;
    const usable = len - skip;
    const step = rad > 0 ? 6 : 5;
    const steps = Math.max(1, Math.ceil(usable / step));
    for (let i = 0; i <= steps; i++) {
      const d = usable * i / steps;
      const px = x1 + dx * d / len;
      const py = y1 + dy * d / len;
      if (rad > 0) {
        if (circleBlocked(px, py, rad)) return false;
      } else {
        if (pointBlocked(px, py)) return false;
      }
    }
    return true;
  }

  function fastLos(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return true;
    const steps = Math.max(1, Math.ceil(len / 10));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (pointBlocked(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }

  function bulletClear(x1, y1, x2, y2) {
    return segClear(x1, y1, x2, y2, bulletR, 0);
  }

  function nearestWalkableCell(c0, r0, maxRad) {
    c0 = _clamp(c0, 0, cols - 1);
    r0 = _clamp(r0, 0, rows - 1);
    if (!blocked[r0 * cols + c0]) return { c: c0, r: r0 };
    const R = maxRad || 8;
    let best = null, bd = 1e9;
    const rMin = Math.max(0, r0 - R), rMax = Math.min(rows - 1, r0 + R);
    const cMin = Math.max(0, c0 - R), cMax = Math.min(cols - 1, c0 + R);
    for (let rr = rMin; rr <= rMax; rr++) {
      for (let cc = cMin; cc <= cMax; cc++) {
        if (blocked[rr * cols + cc]) continue;
        const d = (rr - r0) * (rr - r0) + (cc - c0) * (cc - c0);
        if (d < bd) { bd = d; best = { c: cc, r: rr }; }
      }
    }
    if (best) return best;
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        if (!blocked[rr * cols + cc]) return { c: cc, r: rr };
      }
    }
    return null;
  }

  function zonePenalty(px, py) {
    const dc = Math.hypot(px - zx, py - zy);
    let p = 0;
    if (dc > safeR) p += (dc - safeR) * 0.25;
    if (dc > zr - 6) p += 60 + (dc - zr) * 2;
    return p;
  }

  const SIM_DT = 0.025;
  const SIM_N = 34;

  function traceBullet(b) {
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    const al = new Uint8Array(SIM_N + 1);
    let x = b.x, y = b.y;
    let vx = b.vx || 0, vy = b.vy || 0;
    let bouncesLeft = b.maxBounces !== undefined
      ? b.maxBounces - (b.bounces || 0)
      : maxBounces - (b.bounces || 0);
    if (bouncesLeft < 0) bouncesLeft = 0;
    xs[0] = x; ys[0] = y; al[0] = 1;
    let alive = true;
    for (let i = 1; i <= SIM_N; i++) {
      if (!alive) { al[i] = 0; continue; }
      const nx = x + vx * SIM_DT;
      const ny = y + vy * SIM_DT;
      let hitX = false, hitY = false, absorb = false, hitAny = false;
      if (nx < 0 || nx >= W) { hitX = true; hitAny = true; }
      if (ny < 0 || ny >= H) { hitY = true; hitAny = true; }
      if (!hitX) {
        const c = Math.floor(nx / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitX = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitX = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitY) {
        const c = Math.floor(x / tile), r = Math.floor(ny / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) { hitY = true; hitAny = true; }
        else {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitY = true; hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
          }
        }
      }
      if (!hitAny) {
        const c = Math.floor(nx / tile), r = Math.floor(ny / tile);
        if (c >= 0 && c < cols && r >= 0 && r < rows) {
          const idx = r * cols + c;
          if (blocked[idx]) {
            hitAny = true;
            if (tileType[idx] === T_BRICK) absorb = true;
            else { hitX = true; hitY = true; }
          }
        }
      }
      if (absorb) { alive = false; al[i] = 0; continue; }
      if (hitAny) {
        if (bouncesLeft > 0) {
          if (hitX) vx = -vx;
          if (hitY) vy = -vy;
          bouncesLeft -= 1;
          xs[i] = x; ys[i] = y; al[i] = 1;
        } else {
          alive = false; al[i] = 0;
        }
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y; al[i] = 1;
      }
    }
    return { xs: xs, ys: ys, al: al };
  }

  const threats = [];
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 80;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b) continue;
    if (b.owner === me.id) continue;
    if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;
    if (me.team !== undefined && b.team !== undefined && b.team === me.team && !rules.friendlyFire) continue;
    const vx = b.vx || 0, vy = b.vy || 0;
    if (vx * vx + vy * vy < 400) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > threatRange) continue;
    const tr = traceBullet(b);
    let min2 = 1e12;
    for (let k = 0; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k] - me.x, dy = tr.ys[k] - me.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min2) min2 = d2;
    }
    if (min2 < 155 * 155) threats.push(tr);
  }

  const danger = new Float32Array(n);
  function addDanger(px, py, w) {
    const c = Math.floor(px / tile), r = Math.floor(py / tile);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const idx = r * cols + c;
    if (!blocked[idx]) danger[idx] += w;
  }
  for (let ti = 0; ti < threats.length; ti++) {
    const tr = threats[ti];
    for (let k = 1; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      addDanger(tr.xs[k], tr.ys[k], 1.25 * (1 - k / (SIM_N + 2)));
    }
  }
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const ca = Math.cos(et), sa = Math.sin(et);
    for (let d = 24; d <= 360; d += 24) {
      const px = e.x + ca * d, py = e.y + sa * d;
      if (pointBlocked(px, py)) break;
      addDanger(px, py, 0.42 * (1 - d / 420));
    }
  }

  function pickupValue(p) {
    if (!p) return 0;
    const type = p.type;
    if (type === 'heal') {
      const hp = me.hp !== undefined ? me.hp : maxHp;
      const missing = Math.max(0, maxHp - hp);
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * healRatio);
      if (hp < maxHp * 0.45) v += 18;
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : 30;
    if (type === 'rapid') {
      let rem = 0;
      if (typeof me.rapid === 'number') rem = me.rapid;
      else if (me.rapid) rem = 8;
      if (rem > 1.5) return 0;
      return rem > 0 ? 10 : 32;
    }
    return 0;
  }

  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.006;
    if (dSelf < 50) s -= 6;
    if (dSelf < 24) s -= 8;
    s -= Math.min(danger[idx] || 0, 10) * 0.35;
    if (tileType[idx] === T_MUD) s -= 1.2;
    else if (tileType[idx] === T_BOOST) s += 0.8;

    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 250) crowdPen += (250 - d) * 0.032;
      if (d < 430) {
        if (fastLos(px, py, e.x, e.y)) {
          losCount += 1;
          if (d < 260) losPen += (260 - d) * 0.011;
          const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
          const toCand = Math.atan2(py - e.y, px - e.x);
          if (Math.abs(_normAng(et - toCand)) < 0.24) losPen += 1.5;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 150) s -= (150 - near) * 0.25;
    else if (near > 260) s += Math.min(6, (near - 260) * 0.02);
    if (losCount === 0) s += 1.0;
    else if (losCount === 1) s += 2.0;
    else if (losCount === 2) s += 0.2;
    else s -= (losCount - 2) * 2.0;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!circleBlocked(px + Math.cos(a) * 36, py + Math.sin(a) * 36, tankR - 4)) open++;
    }
    if (open < 3) s -= (3 - open) * 3.5;
    s += Math.min(open, 6) * 0.15;

    if (prevTac) {
      const dprev = Math.hypot(px - prevTac.x, py - prevTac.y);
      if (dprev < 70) s += 2.4;
    }
    return s;
  }

  function buildFaces() {
    const fs = [];
    fs.push({ vertical: true, pos: 0, lo: 2, hi: H - 2 });
    fs.push({ vertical: true, pos: W, lo: 2, hi: H - 2 });
    fs.push({ vertical: false, pos: 0, lo: 2, hi: W - 2 });
    fs.push({ vertical: false, pos: H, lo: 2, hi: W - 2 });
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (tileType[idx] !== T_STEEL) continue;
        const x0 = c * tile, y0 = r * tile;
        if (c > 0 && !blocked[idx - 1]) {
          fs.push({ vertical: true, pos: x0, lo: y0 + 2, hi: y0 + tile - 2 });
        }
        if (c < cols - 1 && !blocked[idx + 1]) {
          fs.push({ vertical: true, pos: x0 + tile, lo: y0 + 2, hi: y0 + tile - 2 });
        }
        if (r > 0 && !blocked[idx - cols]) {
          fs.push({ vertical: false, pos: y0, lo: x0 + 2, hi: x0 + tile - 2 });
        }
        if (r < rows - 1 && !blocked[idx + cols]) {
          fs.push({ vertical: false, pos: y0 + tile, lo: x0 + 2, hi: x0 + tile - 2 });
        }
      }
    }
    return fs;
  }

  function smoothPath(raw, sx, sy) {
    if (!raw || raw.length === 0) return raw;
    const out = [];
    let cx = sx, cy = sy;
    const clearR = tankR - 1.5;
    let i = 0;
    while (i < raw.length) {
      let far = i;
      const maxJ = Math.min(raw.length - 1, i + 12);
      let found = false;
      for (let j = maxJ; j >= i; j--) {
        if (segClear(cx, cy, raw[j].x, raw[j].y, clearR, 0)) {
          far = j;
          found = true;
          break;
        }
      }
      if (!found) far = i;
      const p = raw[far];
      const last = out.length ? out[out.length - 1] : null;
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.5) {
        out.push({ x: p.x, y: p.y });
      }
      cx = p.x; cy = p.y;
      i = far + 1;
    }
    return out;
  }

  function findPath(sx, sy, tx, ty) {
    let sc = _clamp(Math.floor(sx / tile), 0, cols - 1);
    let sr = _clamp(Math.floor(sy / tile), 0, rows - 1);
    let gc = _clamp(Math.floor(tx / tile), 0, cols - 1);
    let gr = _clamp(Math.floor(ty / tile), 0, rows - 1);
    if (blocked[sr * cols + sc]) {
      const nb = nearestWalkableCell(sc, sr, 6);
      if (!nb) return null;
      sc = nb.c; sr = nb.r;
    }
    if (blocked[gr * cols + gc]) {
      const nb = nearestWalkableCell(gc, gr, 8);
      if (!nb) return null;
      gc = nb.c; gr = nb.r;
    }
    const sidx = sr * cols + sc;
    const tidx = gr * cols + gc;
    if (sidx === tidx) {
      return [{ x: (sc + 0.5) * tile, y: (sr + 0.5) * tile }];
    }

    const hazard = new Float32Array(n);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (blocked[idx]) continue;
        const x = (c + 0.5) * tile, y = (r + 0.5) * tile;
        const dc = Math.hypot(x - zx, y - zy);
        let h = 0;
        if (dc > zr - 10) h += 7 + (dc - (zr - 10)) * 0.5;
        h += Math.min(danger[idx] || 0, 8) * 0.85;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
          const dx = e.x - x, dy = e.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 58 * 58) h += (58 - Math.sqrt(d2)) * 0.075;
        }
        hazard[idx] = h;
      }
    }

    const gScore = new Float32Array(n);
    gScore.fill(Infinity);
    const parent = new Int16Array(n);
    parent.fill(-1);
    const closed = new Uint8Array(n);
    const heapI = [], heapF = [];

    function hpush(idx, fv) {
      let i = heapI.length;
      heapI.push(idx);
      heapF.push(fv);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= fv) break;
        heapI[i] = heapI[p];
        heapF[i] = heapF[p];
        i = p;
      }
      heapI[i] = idx;
      heapF[i] = fv;
    }

    function hpop() {
      const top = heapI[0];
      const li = heapI.pop();
      const lf = heapF.pop();
      const len = heapI.length;
      if (len > 0) {
        let i = 0;
        while (true) {
          const l = i * 2 + 1;
          if (l >= len) break;
          const r = l + 1;
          let m = l;
          if (r < len && heapF[r] < heapF[l]) m = r;
          if (heapF[m] >= lf) break;
          heapI[i] = heapI[m];
          heapF[i] = heapF[m];
          i = m;
        }
        heapI[i] = li;
        heapF[i] = lf;
      }
      return top;
    }

    const h0 = (Math.abs(sc - gc) + Math.abs(sr - gr)) * 0.69;
    gScore[sidx] = 0;
    hpush(sidx, h0);
    const drs = [-1, 1, 0, 0];
    const dcs = [0, 0, -1, 1];
    let found = false;

    while (heapI.length) {
      const cur = hpop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === tidx) { found = true; break; }
      const cr = Math.floor(cur / cols);
      const cc = cur - cr * cols;
      for (let k = 0; k < 4; k++) {
        const nr = cr + drs[k], nc = cc + dcs[k];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const ni = nr * cols + nc;
        if (blocked[ni] || closed[ni]) continue;
        const step = moveCost[ni] + hazard[ni];
        const ng = gScore[cur] + step;
        if (ng < gScore[ni] - 1e-5) {
          gScore[ni] = ng;
          parent[ni] = cur;
          const hh = (Math.abs(nc - gc) + Math.abs(nr - gr)) * 0.69;
          hpush(ni, ng + hh);
        }
      }
    }

    if (!found) return null;
    const cells = [];
    let cur = tidx;
    while (cur !== -1) {
      cells.push(cur);
      if (cur === sidx) break;
      cur = parent[cur];
    }
    if (cells[cells.length - 1] !== sidx) return null;
    cells.reverse();
    const out = [];
    for (let i = 0; i < cells.length; i++) {
      const ci = cells[i];
      const rr = Math.floor(ci / cols);
      const cc = ci - rr * cols;
      out.push({ x: (cc + 0.5) * tile, y: (rr + 0.5) * tile });
    }
    return out;
  }

  function bouncePoint(f, side, px, py) {
    const sx = me.x, sy = me.y;
    if (f.vertical) {
      if ((px - f.pos) * side <= 2) return null;
      const mx = 2 * f.pos - px;
      const den = mx - sx;
      if (Math.abs(den) < 0.01) return null;
      const u = (f.pos - sx) / den;
      if (!(u > 0.01 && u < 0.99)) return null;
      const yb = sy + (py - sy) * u;
      if (yb < f.lo || yb > f.hi) return null;
      return { x: f.pos, y: yb };
    } else {
      if ((py - f.pos) * side <= 2) return null;
      const my = 2 * f.pos - py;
      const den = my - sy;
      if (Math.abs(den) < 0.01) return null;
      const u = (f.pos - sy) / den;
      if (!(u > 0.01 && u < 0.99)) return null;
      const xb = sx + (px - sx) * u;
      if (xb < f.lo || xb > f.hi) return null;
      return { x: xb, y: f.pos };
    }
  }

  function findBankShot(e) {
    const sx = me.x, sy = me.y;
    const ex = e.x, ey = e.y;
    const evx = e.vx || 0, evy = e.vy || 0;
    const faces = memory.faces || [];
    let best = null;

    for (let fi = 0; fi < faces.length; fi++) {
      const f = faces[fi];
      let side;
      if (f.vertical) {
        side = sx > f.pos ? 1 : (sx < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ex - f.pos) * side <= 2) continue;
        if (Math.abs(sx - f.pos) > 600) continue;
      } else {
        side = sy > f.pos ? 1 : (sy < f.pos ? -1 : 0);
        if (!side) continue;
        if ((ey - f.pos) * side <= 2) continue;
        if (Math.abs(sy - f.pos) > 600) continue;
      }

      let t = Math.hypot(ex - sx, ey - sy) / bulletSpd;
      let px = ex, py = ey;
      let b = null;
      let ok = true;
      for (let it = 0; it < 4; it++) {
        px = ex + evx * t;
        py = ey + evy * t;
        b = bouncePoint(f, side, px, py);
        if (!b) { ok = false; break; }
        const nt = (Math.hypot(b.x - sx, b.y - sy) + Math.hypot(px - b.x, py - b.y)) / bulletSpd;
        if (nt > 1.35) { ok = false; break; }
        if (Math.abs(nt - t) < 0.0005) { t = nt; break; }
        t = nt;
      }
      if (!ok || !b) continue;

      px = ex + evx * t;
      py = ey + evy * t;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      let d1 = Math.hypot(b.x - sx, b.y - sy);
      let d2 = Math.hypot(px - b.x, py - b.y);
      let total = d1 + d2;
      let tt = total / bulletSpd;
      if (tt > 1.25 || total > 600 || total < 30) continue;

      px = ex + evx * tt;
      py = ey + evy * tt;
      b = bouncePoint(f, side, px, py);
      if (!b) continue;
      d1 = Math.hypot(b.x - sx, b.y - sy);
      d2 = Math.hypot(px - b.x, py - b.y);
      total = d1 + d2;
      tt = total / bulletSpd;
      if (tt > 1.28 || total > 640 || total < 30) continue;

      const preX = f.vertical ? f.pos + side * 4.5 : b.x;
      const preY = f.vertical ? b.y : f.pos + side * 4.5;
      const postX = f.vertical ? f.pos + side * 5.5 : b.x;
      const postY = f.vertical ? b.y : f.pos + side * 5.5;
      if (!segClear(sx, sy, preX, preY, 2.5, 0)) continue;
      if (!segClear(postX, postY, px, py, 2.5, 0)) continue;

      const ang = Math.atan2(b.y - sy, b.x - sx);
      if (!best || tt < best.t) {
        best = {
          type: 'bank',
          angle: ang,
          t: tt,
          d1: d1,
          total: total,
          x: b.x,
          y: b.y,
          targetId: e.id
        };
      }
    }
    return best;
  }

  function findBrickAttack(e) {
    const sx = me.x, sy = me.y;
    const dx = e.x - sx, dy = e.y - sy;
    const len = Math.hypot(dx, dy);
    if (len <= 25 || len > 480) return null;
    const limit = len - 18;
    const steps = Math.max(1, Math.ceil(limit / 4));
    for (let i = 1; i <= steps; i++) {
      const d = Math.min(limit, i * 4);
      if (d <= 0) continue;
      const px = sx + dx * d / len;
      const py = sy + dy * d / len;
      const c = Math.floor(px / tile), r = Math.floor(py / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
      const idx = r * cols + c;
      if (blocked[idx]) {
        if (tileType[idx] === T_BRICK) {
          return {
            type: 'brick',
            angle: Math.atan2(py - sy, px - sx),
            dist: d,
            x: px,
            y: py,
            targetId: e.id
          };
        }
        return null;
      }
    }
    return null;
  }

  function interceptTime(ex, ey, evx, evy, sx, sy) {
    const dx = ex - sx, dy = ey - sy;
    const a = evx * evx + evy * evy - bulletSpd * bulletSpd;
    const b = 2 * (dx * evx + dy * evy);
    const c = dx * dx + dy * dy;
    let t = -1;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) t = -c / b;
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const sq = Math.sqrt(disc);
        const t1 = (-b - sq) / (2 * a);
        const t2 = (-b + sq) / (2 * a);
        const mn = Math.min(t1, t2);
        const mx = Math.max(t1, t2);
        if (mn > 1e-4) t = mn;
        else if (mx > 1e-4) t = mx;
      }
    }
    if (!(t > 0) || !isFinite(t)) t = Math.hypot(dx, dy) / bulletSpd;
    return t;
  }

  function plan() {
    memory.planTick = tick;
    memory.forceReplan = false;
    memory.faces = buildFaces();
    const distC = Math.hypot(me.x - zx, me.y - zy);
    const prev = memory.goal;
    let bestGoal = null;
    let bestScore = -1e9;

    if (distC > zr - 14) {
      const ang = distC > 0.5 ? Math.atan2(me.y - zy, me.x - zx) : 0;
      const tr = Math.max(0, Math.min(safeR * 0.55, zr * 0.30));
      bestGoal = { x: zx + Math.cos(ang) * tr, y: zy + Math.sin(ang) * tr, kind: 'zone' };
      bestScore = 1e9;
    } else {
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (!p || p.x === undefined || p.y === undefined) continue;
        const val = pickupValue(p);
        if (val <= 0.5) continue;
        const ed = Math.hypot(p.x - me.x, p.y - me.y);
        if (ed > 540) continue;
        const pc = Math.floor(p.x / tile), pr = Math.floor(p.y / tile);
        if (pc < 0 || pc >= cols || pr < 0 || pr >= rows) continue;
        const pidx = pr * cols + pc;
        let sc = val * 2.0 - ed * 0.075 - zonePenalty(p.x, p.y) - Math.min(danger[pidx] || 0, 10) * 0.5;
        let minE = 1e9;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
          const de = Math.hypot(e.x - p.x, e.y - p.y);
          if (de < minE) minE = de;
        }
        if (minE < 70) sc -= 18;
        else if (minE < 140) sc -= 7;
        if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) sc += 3;
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
        }
      }

      const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
      const radii = [0.40, 0.70, 0.94];
      const angN = 16;
      const seen = new Uint8Array(n);
      const addCand = function (x, y) {
        let c = Math.floor(x / tile), r = Math.floor(y / tile);
        if (c < 0 || c >= cols || r < 0 || r >= rows) return;
        let idx = r * cols + c;
        if (blocked[idx]) {
          let bc = -1, br = -1, bd = 1e9;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const nr = r + dr, nc = c + dc;
              if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
              const ni = nr * cols + nc;
              if (blocked[ni]) continue;
              const cx = (nc + 0.5) * tile, cy = (nr + 0.5) * tile;
              const dd = (cx - x) * (cx - x) + (cy - y) * (cy - y);
              if (dd < bd) { bd = dd; bc = nc; br = nr; }
            }
          }
          if (bc < 0) return;
          c = bc; r = br;
          idx = r * cols + c;
        }
        if (seen[idx]) return;
        seen[idx] = 1;
        const cx = (c + 0.5) * tile, cy = (r + 0.5) * tile;
        const dCz = Math.hypot(cx - zx, cy - zy);
        if (dCz > safeR + tile * 0.55) return;
        if (dCz > zr - 8) return;
        const sc = tacticalScore(cx, cy, idx, prevTac);
        if (sc > bestScore) {
          bestScore = sc;
          bestGoal = { x: cx, y: cy, kind: 'tactical' };
        }
      };

      for (let ri = 0; ri < radii.length; ri++) {
        const rad = safeR * radii[ri];
        if (rad < 4) continue;
        for (let k = 0; k < angN; k++) {
          const a = k * (Math.PI * 2 / angN);
          addCand(zx + Math.cos(a) * rad, zy + Math.sin(a) * rad);
        }
      }
      addCand(zx, zy);
    }

    if (!bestGoal) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) bestGoal = { x: (nb.c + 0.5) * tile, y: (nb.r + 0.5) * tile, kind: 'zone' };
      else bestGoal = { x: me.x, y: me.y, kind: 'stay' };
    }

    let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y);
    if (path && path.length) path = smoothPath(path, me.x, me.y);
    if (!path || !path.length) {
      const nb = nearestWalkableCell(Math.floor(zx / tile), Math.floor(zy / tile), 8);
      if (nb) {
        const gx = (nb.c + 0.5) * tile, gy = (nb.r + 0.5) * tile;
        let p2 = findPath(me.x, me.y, gx, gy);
        if (p2 && p2.length) {
          p2 = smoothPath(p2, me.x, me.y);
          if (p2 && p2.length) {
            path = p2;
            bestGoal = { x: gx, y: gy, kind: 'zone' };
          }
        }
      }
    }

    memory.goal = bestGoal;
    memory.path = (path && path.length) ? path : [{ x: me.x, y: me.y }];
    memory.pathIdx = 0;
  }

  if (memory.goal && memory.goal.kind === 'pickup') {
    let found = false;
    for (let pi = 0; pi < pickups.length; pi++) {
      const p = pickups[pi];
      if (p && p.x !== undefined && p.y !== undefined &&
          Math.hypot(p.x - memory.goal.x, p.y - memory.goal.y) < 25) {
        found = true;
        break;
      }
    }
    if (!found) memory.forceReplan = true;
  }

  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 ||
      (tick - (memory.planTick || -999)) >= 8) {
    plan();
  }

  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  if (path.length) {
    let idx = memory.pathIdx || 0;
    if (idx >= path.length) idx = path.length - 1;
    while (idx < path.length - 1 &&
           Math.hypot(me.x - path[idx].x, me.y - path[idx].y) < 12) {
      idx++;
    }
    memory.pathIdx = idx;
    const node = path[idx];
    const dx = node.x - me.x, dy = node.y - me.y;
    navDist = Math.hypot(dx, dy);
    if (navDist > 0.5) navDesired = Math.atan2(dy, dx);
    if (idx === path.length - 1 && navDist < 8) memory.forceReplan = true;
  }

  if (memory.goal && memory.goal.kind === 'pickup') {
    const dx = memory.goal.x - me.x, dy = memory.goal.y - me.y;
    const d = Math.hypot(dx, dy);
    if (d < 80) {
      const stopD = 22;
      if (d <= stopD + 1) {
        navDist = 0;
      } else {
        const tx = memory.goal.x - dx / d * stopD;
        const ty = memory.goal.y - dy / d * stopD;
        if (segClear(me.x, me.y, tx, ty, tankR - 1.5, 0)) {
          navDesired = Math.atan2(dy, dx);
          navDist = d - stopD;
        }
      }
    }
  }

  const moved = memory.prevX !== undefined
    ? Math.hypot(me.x - memory.prevX, me.y - memory.prevY)
    : 99;
  let unstickActive = tick < (memory.unstickUntil || 0);
  if (!unstickActive) {
    if (Math.abs(memory.lastMove || 0) > 0.25 && moved < 0.22) {
      memory.stuckFrames = (memory.stuckFrames || 0) + 1;
    } else {
      memory.stuckFrames = 0;
    }
    if ((memory.stuckFrames || 0) >= 9) {
      let bestA = me.angle, bestRev = false, bestCost = 1e9, hasClear = false;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        let clear = true;
        for (let d = 24; d <= 66; d += 21) {
          if (circleBlocked(me.x + Math.cos(a) * d, me.y + Math.sin(a) * d, tankR - 2)) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        const df = Math.abs(_normAng(a - me.angle));
        const dr = Math.abs(_normAng(a + Math.PI - me.angle));
        const rev = dr < df;
        const cost = Math.min(df, dr) + 0.12 * Math.abs(_normAng(a - navDesired));
        if (cost < bestCost) {
          bestCost = cost;
          bestA = a;
          bestRev = rev;
          hasClear = true;
        }
      }
      if (!hasClear) {
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8;
          if (circleBlocked(me.x + Math.cos(a) * 24, me.y + Math.sin(a) * 24, tankR - 4)) continue;
          const df = Math.abs(_normAng(a - me.angle));
          const dr = Math.abs(_normAng(a + Math.PI - me.angle));
          if (Math.min(df, dr) < bestCost) {
            bestCost = Math.min(df, dr);
            bestA = a;
            bestRev = dr < df;
            hasClear = true;
          }
        }
      }
      memory.unstickHeading = bestA;
      memory.unstickReverse = bestRev;
      memory.unstickUntil = tick + 48;
      memory.unstickStart = tick;
      memory.stuckFrames = 0;
      memory.forceReplan = true;
      memory.planTick = -999;
      unstickActive = true;
    }
  } else {
    memory.stuckFrames = 0;
  }

  let move = 0;
  let turn = 0;
  if (unstickActive) {
    const chassisTarget = _normAng(memory.unstickHeading + (memory.unstickReverse ? Math.PI : 0));
    const udiff = _normAng(chassisTarget - me.angle);
    turn = _clamp(udiff * 3.2, -1, 1);
    if (Math.abs(udiff) < 0.38) move = memory.unstickReverse ? -0.95 : 0.95;
    else move = 0;
  } else if (navDist < 2) {
    move = 0;
    turn = 0;
  } else {
    const nd = _normAng(navDesired - me.angle);
    turn = _clamp(nd * 3.2, -1, 1);
    const ad = Math.abs(nd);
    const mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
    move = mag;
  }

  function simTank(chassisTarget, sign, magMode) {
    let th = me.angle, x = me.x, y = me.y;
    const xs = new Array(SIM_N + 1);
    const ys = new Array(SIM_N + 1);
    xs[0] = x; ys[0] = y;
    let wallAt = 0;
    for (let i = 1; i <= SIM_N; i++) {
      const diff = _normAng(chassisTarget - th);
      const trn = _clamp(diff * 3.2, -1, 1);
      th += trn * turnRate * SIM_DT;
      let mag = 1;
      if (magMode === 'stand') {
        mag = 0;
      } else if (magMode === 'nav') {
        const ad = Math.abs(diff);
        mag = ad < 0.25 ? 1 : (ad < 0.8 ? 0.72 : 0.42);
      }
      if (mag === 0) {
        xs[i] = x; ys[i] = y;
        continue;
      }
      let ss = terrainSpeedAt(x, y);
      if (!(ss > 0)) ss = 0.7;
      const v = tankSpeed * ss * mag * sign;
      const nx = x + Math.cos(th) * v * SIM_DT;
      const ny = y + Math.sin(th) * v * SIM_DT;
      if (circleBlocked(nx, ny, tankR - 2)) {
        if (!wallAt) wallAt = i;
        xs[i] = x; ys[i] = y;
      } else {
        x = nx; y = ny;
        xs[i] = x; ys[i] = y;
      }
    }
    return { xs: xs, ys: ys, wallAt: wallAt };
  }

  function evalTrajectory(tr) {
    let minGlobal = 70;
    let expoPen = 0;
    for (let ti = 0; ti < threats.length; ti++) {
      const bt = threats[ti];
      let minD = 70;
      for (let i = 0; i <= SIM_N; i++) {
        if (!bt.al[i]) continue;
        const dx = tr.xs[i] - bt.xs[i];
        const dy = tr.ys[i] - bt.ys[i];
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < minD) minD = d;
      }
      if (minD < minGlobal) minGlobal = minD;
      if (minD < 46) expoPen += (46 - minD) * 0.35;
    }
    let maxZoneEx = 0;
    for (let i = 0; i <= SIM_N; i++) {
      const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const ex = d - (zr - 4);
      if (ex > maxZoneEx) maxZoneEx = ex;
    }
    let sc = Math.min(minGlobal, 70);
    if (minGlobal < 38) sc -= (38 - minGlobal) * 1.6;
    sc -= expoPen;
    if (maxZoneEx > 0) sc -= maxZoneEx * 5 + 14;
    if (tr.wallAt > 0) sc -= 45 + (SIM_N - tr.wallAt) * 0.8;
    return { score: sc, clear: minGlobal, zoneEx: maxZoneEx, wallAt: tr.wallAt };
  }

  let evadeInfo = null;
  if (threats.length > 0) {
    let baseTr;
    if (unstickActive || navDist < 2) {
      baseTr = simTank(me.angle, 0, 'stand');
    } else {
      baseTr = simTank(navDesired, 1, 'nav');
    }
    const baseEv = evalTrajectory(baseTr);
    if (baseEv.clear < 42) {
      let best = null;
      const candAngles = [];
      for (let k = 0; k < 16; k++) candAngles.push(k * Math.PI / 8);
      candAngles.push(me.angle);
      for (let ci = 0; ci < candAngles.length; ci++) {
        const ang = candAngles[ci];
        for (let m = 0; m < 2; m++) {
          const rev = m === 1;
          const chassisTarget = _normAng(ang + (rev ? Math.PI : 0));
          const trj = simTank(chassisTarget, rev ? -1 : 1, 'full');
          const ev = evalTrajectory(trj);
          let sc = ev.score;
          if (memory.evadeHeading !== undefined &&
              Math.abs(_normAng(ang - memory.evadeHeading)) < 0.14 &&
              (memory.evadeMode === 1) === rev) {
            sc += 2.5;
          }
          if (!best || sc > best.score) {
            best = { angle: ang, reverse: rev, score: sc, eval: ev };
          }
        }
      }
      if (best) {
        const navClear = baseEv.clear;
        let take = false;
        if (navClear < 38 && best.eval.score > baseEv.score + 3.5) take = true;
        if (navClear < 26 && best.eval.clear > navClear + 1.0) take = true;
        if (navClear < 24 && best.eval.clear > navClear + 2.5) take = true;
        if (take) evadeInfo = best;
      }
    }
  }

  if (evadeInfo) {
    const chassisTarget = _normAng(evadeInfo.angle + (evadeInfo.reverse ? Math.PI : 0));
    const ediff = _normAng(chassisTarget - me.angle);
    turn = _clamp(ediff * 3.2, -1, 1);
    move = evadeInfo.reverse ? -1 : 1;
    memory.evadeHeading = evadeInfo.angle;
    memory.evadeMode = evadeInfo.reverse ? 1 : 0;
  } else {
    memory.evadeHeading = undefined;
    memory.evadeMode = undefined;
  }

  memory.prevX = me.x;
  memory.prevY = me.y;
  memory.lastMove = move;
  memory.lastTurn = turn;

  if (!memory.faces) memory.faces = buildFaces();
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.025;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;
  let bestDirect = null;
  const noLos = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e || (e.hp !== undefined && e.hp <= 0)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 170) { evx *= 170 / esp; evy *= 170 / esp; }

    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.24;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    let base = 42 - dist * 0.075 + Math.max(0, emax - ehp) * 0.35;
    if (ehp <= 14) base += 22;
    else if (ehp <= 28) base += 12;
    else if (ehp <= 42) base += 6;
    if ((e.shield || 0) > 0) base -= 7;
    if (e.rapid) base += 3;
    if (threat) base += 12;
    if (threat && (e.cooldown || 0) <= 0.12) base += 6;
    if (memory.targetId !== undefined && memory.targetId === e.id) base += 7;
    if (dist < 130) base += 5;
    else if (dist > 520) base -= 8;

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let directOk = false;
    let ang = Math.atan2(dy, dx);
    let prob = 0;
    if (t > 0.02 && t < 1.45) {
      const tx = e.x + evx * t;
      const ty = e.y + evy * t;
      if (bulletClear(me.x, me.y, tx, ty)) {
        directOk = true;
        ang = Math.atan2(ty - me.y, tx - me.x);
        prob = Math.max(0.15, 1 - t / 1.6);
      }
    }
    if (directOk) {
      const err = Math.abs(_normAng(ang - turretA));
      const sc = base + prob * 24 - err * 7;
      const item = { e: e, score: sc, dist: dist, t: t, angle: ang };
      if (!bestDirect || sc > bestDirect.score) bestDirect = item;
    } else {
      noLos.push({ e: e, score: base, dist: dist, t: t, angle: ang });
    }
  }

  if (bestDirect) {
    aimAngle = bestDirect.angle;
    const tol = Math.max(0.025, Math.min(0.09, Math.atan2(15, Math.max(70, bestDirect.dist))));
    if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
    memory.targetId = bestDirect.e.id;
  } else {
    noLos.sort(function (a, b) { return b.score - a.score; });
    let bank = null;
    let brick = null;
    const bcount = Math.min(2, noLos.length);
    for (let i = 0; i < bcount; i++) {
      const b = findBankShot(noLos[i].e);
      if (b && (!bank || b.t < bank.t)) bank = b;
    }
    const brcount = Math.min(3, noLos.length);
    for (let i = 0; i < brcount; i++) {
      const br = findBrickAttack(noLos[i].e);
      if (br && (!brick || br.dist < brick.dist)) brick = br;
    }

    let action = null;
    if (bank && (!brick || (bank.t < 1.05 && bank.total < 600))) action = bank;
    else if (brick) action = brick;
    else if (bank) action = bank;

    if (action) {
      aimAngle = action.angle;
      let tol;
      if (action.type === 'brick') {
        tol = Math.max(0.045, Math.min(0.11, Math.atan2(14, Math.max(50, action.dist))));
      } else {
        tol = Math.max(0.025, Math.min(0.06, Math.atan2(7, Math.max(60, action.d1))));
      }
      if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
      memory.targetId = action.targetId;
    } else if (noLos.length) {
      const f = noLos[0].e;
      aimAngle = Math.atan2(f.y - me.y, f.x - me.x);
      memory.targetId = f.id;
    } else {
      memory.targetId = undefined;
      aimAngle = me.angle;
    }
  }

  return {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire
  };
}
```