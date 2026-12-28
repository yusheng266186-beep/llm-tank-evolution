## RAW COT 原始思考链

We need produce response in Chinese with sections, no tools. Need analyze deeply bot performance and code flaws, write improved full controller. Need follow user exact format: "## 复盘与思考", optional "## 战术笔记" full updated notes, "## 赛后发言" one-two sentences (in-match say <=24 chars? User says post-game lounge; provide brief), then complete javascript code block independent controller.

We have prior bot and stats. Need diagnose meaningful factors from numbers:
- Rank 8, 16 pts, 0 kills, 4 deaths, 68 shots 11 hits =16.18%, damage dealt 154 =11*14 exact (no extra brick? damage counts tank damage). Taken 400 (28.6 hits worth), zoneDamage 0, pickups 0/0/0. Avg survival 18.9s. Deaths at ticks 1059 (17.65s), 1711 (28.5s), 848 (14.1s), 917 (15.3s). All four killed by qwen-4-max per fatal snapshots / head-to-head (though stats head-to-head deaths says 4 qwen and damageDealt 42). Killed at close-ish ranges? snapshots: match 1 killer bullet origin trajectory qwen bullet from (294,373) etc, at death bullet (187,164) vs self (168,161), qwen distance unknown but bullet coming from southeast ~? Match 3 qwen nearest distance 163.9. Match 4 qwen bullet bounced once killed at (684,709) from below while nearest gemini 187. Match2 qwen bullet from below at (840,117) vs self (859,113), gemini-helium 117px away. So multi-enemy crossfire, close range 110-240.
- Fatal snapshots show command oscillation: move flips sign frequently, turn often -1 or +1, aimAngle jumps wildly (e.g. match1 tick1020 aim -0.064, 1035 1.327, 1050 1.448, 1059 -0.888; match3 aim 1.27 -> 0.91 -> 2.63 ->3.09 ->2.54; match4 aim flips -0.62 to 3.06 etc). This is target switching / brick aiming / ricochet? Let's inspect: aimAngle jumps because primary target / direct target switches among multiple clear targets (loop picks first clear in targetList sorted by score, score includes targetId stickiness for `primary.f.id` only, and `memory.targetId = primary.f.id` even when chosen is another target! Bug: `if (primary) memory.targetId = primary.f.id;` inside chosen loop sets stickiness to primary not chosen, so chosen target never gets stickiness; primary can alternate and aim jumps). Also brickTarget aim when shotKind none causes aim jumps to brick and back. Low-HP cover goal changes, dodge and wall repulsion produce move sign flips because chassis forward/reverse hysteresis absent (threshold 1.85 rad; small changes around threshold flip forward/reverse; plus turn flips).
- Most striking: fire false in nearly all fatal snapshots! In fatal snapshots from hp44 to 0, only one fire:true at match3 tick705. Yet cooldown 0.82s and 15-frame windows: why fire false? Because strict turret alignment threshold `0.018..0.042` rad plus turretTurn? aimAngle is provided, turret turn rate 6.5 rad/s. Also direct `clear` requires `tkClearRay` with radius 17.2 (tank clearance!) for bullet ray! `tkClearRay` calls? Actually tkClearRay checks grid cells along point (t===1||t===2 false), no radius. It checks point cell only. Fine. But threshold rad at shotDist 200: 10/200=0.05 clamped to 0.042. At turret turn rate 6.5 rad/s, per frame 0.108 rad, if aim moves due to target velocity/intercept and own position, turret may overshoot threshold and rarely land inside 0.042 window on exact cooldown frame. Since fire only when `cd <= 0.04`, one frame window (dt=0.0167), if cooldown crosses 0.04 between frames, might skip? cooldown decrements dt; from 0.05 to 0.033 to 0.017, two frames. If turret not within 0.042 on those exact frames, doesn't fire at all until next 0.82s cooldown cycle! It doesn't pre-align while cooldown >0.04? It does set aimAngle, turret tracks continuously. But aim changes rapidly (target switching, lead recalculation with smoothed vx) so at cd<=0.04 it often misses narrow window. Shots fired 68 over 75.1s total survival (4 matches survival ticks sum 1059+1711+848+917=4535 ticks =75.6s), max theoretical ~92 shots, fired 68, so firing ~0.9/s; not starved entirely, but hit rate low. More importantly shots fired at long lead moving targets with simple linear velocity `tLead * 0.92` and no check that target is actually near aim line at impact (aim tolerance based only on turret diff, not predicted miss distance!). `fire` when turret aligned to `aimAngle`, which is angle to predicted point. If target jinks (bots turn/dodge), linear lead misses. Need predictive lead iterative + strafe/target motion estimation + only fire when predicted hit probability / ray distance small, or shoot more conservatively. Also `tkTrace` for direct not used to verify enemies along bullet path—only clear ray to lead point. Bullets can hit other enemies too, fine.

- Dodging failure: dodge only considers bullets with closest approach d<40 and horizon 0.5s, weight `(40-d)/40 * (1-t*1.3)` max 3.4. Desired path tvx*1.45 plus wall repulsion up to 3.1. At close range bullets 360 px/s: 0.5s =180px; reaction to bullets already near. Dodging perpendicular vector `px,py` chosen away from current closest-approach vector `cx,cy`, which for a bullet heading almost straight at tank gives cx perpendicular component tiny/noisy, sign flips causing oscillation. Also no prediction of enemy shots (enemies with turret aimed at us & cooldown ready) or muzzle position. And movement itself oscillates due to goal recompute every 14 ticks (0.23s), orbit flip, forward/reverse switching. Tanks have chassis turn rate 3.8, reversing aligns faster sometimes, but move sign flips kill average speed (avgSpeed 89.67 though speed in snapshots drops to 43-66 when turning). Winners avgSpeed 43-67! gpt-6-2-sol avg speed 64.75, 2 wins, 12 pickups; astra 43.21. Our avgSpeed 89.67 highest-ish, yet died in 18.9s. Moving fast in open crossfire without cover = bullet magnet? Actually faster should dodge, but our movement was erratic circles around self due to path goals and dodge oscillation, not lateral sustained strafe.

- Positioning: `desiredRange` 345/470, orbit goal around primary at 0.62 rad offsets every 14 ticks. Orbit point moves with enemy and angle, path A* to cell centers. Zone projected. `tkProjectZone` margin 30 keeps inside zone, zoneDamage 0—good, no zone deaths. Cover only when hp<=48, but at hp<=48 you die in 4 hits and cover evaluated only 12 angles * 3 radii every 28 ticks, path takes time. Should seek cover earlier (hp<=70 or under fire / multiple attackers), use walls to break LOS from threats, and maintain cover during reload.

- Pickups: 0 pickups all game! Winners gpt-6-2-sol 12 pickups. Our pickup threshold logic:
```
bestPickupVal=250 initial threshold
shield val=320 - pd*0.85 -> at pd>82 val<250 -> bestGoal null!
heal at full 40; damaged val 240+(100-hp)*7.2 - pd*.85; at hp70 val=456 - .85pd, beats 250 up to pd 242.
rapid val=275 - .85pd -> only within 29px!
```
So rapid almost never picked (only if basically on top), shield only within ~82px! That's huge. Initial map spawns heal center (560,360), shield (220,360), rapid (900,360). Our bot didn't go for side shield/rapid at start (unlike gemini-helium). Fix pickup valuation: shield base 520, rapid 480, heal scales with missing HP up to 900, distance penalty 0.55-0.75, consider path distance/safety and zone. Early game grab nearby shield/rapid before engaging. Maintain pickup goal until collected or too far/invalid (currently bestGoal only recomputed every 14 ticks and overwritten by cover/combat if pickup value <250 or conditions). Ensure pickup goal persistence.

- qwen-4-max: killed us 4/4, hit rate 26.39%, avg speed 95.49, fires at 213px. Very mobile and accurate close-mid. It also died mid-game (survival 2779,2423,980,2082) with 7 kills total; aggressive hunter. We shouldn't try to brawl qwen at 160px; keep distance or break LOS, avoid being third-party target while fighting others. Astra dealt us 154 damage (11 hits!)—that's 154 of 400 =38.5% from gpt-6-3-astra, who has low overall hit rate 8.23% and low avg speed 43.21! Why did Astra hit us 11 times while missing almost everyone else? Our movement pattern predictable (smooth orbit at ~105px/s linear velocity), so Astra's lead prediction farms us. Others: neon 70 (5 hits), helium 56 (4), qwen 78? Wait headToHead damageTaken vs fatal: qwen damageTaken 78 = ~5.5 hits (78/14=5.57? Some overkill counted or 42 dealt to qwen=3 hits). Astra 154 = 11 hits. Our linear orbit velocity is highly predictable. Need irregular movement / jinking (change strafe direction unpredictably every ~0.6-1.1s, perpendicular to threat aim line, not constant velocity orbit) and cover breaks. When dodging, lateral direction switch unpredictably, avoid straight-line constant velocity. Also lead target's velocity smoothing `0.8 current +0.2 prev` on noisy e.vx? Note `e.vx` from state: if tank rotates chassis, vx is actual velocity. For bots with abrupt direction changes, 0.2 smoothing lags 5 frames only, okay. But `tLead*0.92` systematically under-leads moving targets by 8%! If target moves perpendicular at speed v, bullet travel t = d/360; aiming at t*0.92 gives lateral error `0.08 * v * t`. At d=250, t=0.69s, v=105 => error 5.8px, plus smoothing lag. Also target position extrapolated linearly ignores tank turning (vx,vy already actual velocity vector, so okay for straight motion). Why hit rate 16%? Likely firing at targets whose motion changes + shooting through brick edges / narrow tolerance + turret lag: aimAngle is computed fresh with lead, turret takes time to rotate (`turretTurnRate` 6.5 rad/s), by the time turret reaches `aimAngle`, `aimAngle` has moved on! Fire check compares `aimAngle` (current desired) vs turret, so if target lead direction changing rapidly, turret lags behind moving aim; when within 0.04 rad it fires, but bullet travels along turret or aimAngle? Engine likely fires along turretAngle (or aimAngle command sets turret target and fire shoots along current turretAngle). With moving turret and lagging aim, bullet direction off. Should stabilize aim lead and use fire gate based on predicted impact point at current turretAngle and time of flight: simulate bullet along `self.turretAngle` (or slightly compensated for turret angular velocity during remaining alignment) and check min distance to predicted enemy positions, with target radius 18 + bullet 3 ~21px. Fire when expected miss distance < ~15px and clear LOS. That directly maximizes hit rate instead of fixed angle threshold.

Let's design strong, clean, self-contained controller within 16ms (our prev avg 0.34ms max 4.17ms, plenty budget, but avoid heavy loops every frame). Keep A* (it was fine, stuck 0.07%), improve:
1. Target lock & stable aim:
   - Track per-enemy position history (last ~20 ticks) to estimate velocity robustly and detect jinking / acceleration. Use state vx,vy blended with displacement over 6-10 ticks.
   - Choose target with stickiness (memory.targetId on chosen target, not primary), score by exposure, distance ~200-360, low hp (finish kills), threat (targeting us), avoid targets near multiple other enemies? In FFA, third-party: prefer targets already damaged / engaged with others, avoid being focused by 2+.
   - Direct shot solver: iterate intercept t 3 times using estimated velocity with damping/clamp speed <=120, check LOS along actual bullet trajectory (raycast point radius 4 for bullet clearance, plus check path doesn't hit steel/brick before reaching predicted point). Use ray marching with bounces? For direct `rayClearBullet` checking grid cell t!==1 && t!==2 along line at 3px steps and circle clearance radius 5 (bullet radius 3). Previous `tkClearRay` checked center point only: tank radius 18 firing through a 20px gap? Corridor is 40px, fine, but grazing corner could clip wall. Add bullet clearance ~5px from walls.
   - Predictive fire gate: given current turretAngle and angular velocity estimate (`(turret - prevTurret)/dt`), when cooldown near ready (<0.12s), pre-aim with slight angular lead compensation. Fire when cd<=0.02 and predicted miss at target (simulate line from muzzle along turretAngle, compute closest approach to intercept position at time t_hit, considering enemy predicted pos) < threshold (~15px for stationary, ~11px for fast/jinking target; or probabilistic score). Also allow fire immediately when aligned and enemy is close (<160) & slow. Do NOT fire if another wall blocks. If cd ready and no good shot for >1.5s, allow suppressive fire at likely position with slightly relaxed threshold when target not jinking? Better keep accuracy >30%.

2. Ricochet: previous ricochetHits=1, 14 damage. Ricochet search cost heavy-ish but okay. Keep simplified bounce solver using geometric mirror on steel walls and actual `traceBullet` raycast simulating up to 1 bounce with step 4, verifying predicted enemy position at time of flight `traveled/bSpeed` and clear until impact. Use ricochet when direct LOS blocked and bounce predicted miss < 12px; cache angle 8 ticks, validate on current positions before firing. Also opportunistic bank shots when direct available? Only if bounce quality very high and direct unavailable. Don't shoot bricks randomly unless path blocked and safe (brick breaking exposes us too; only break brick on path to goal when no immediate threats shooting at us, or brick blocking shot to very close target? Better only clear brick blocking path if moving goal urgent and no bullets incoming).

3. Positioning & survival (core issue: died at 15-28s every match, 0 kills, 4th-10th):
   - Early game (tick<300): secure nearby safe pickup (shield at 220,360 or rapid at 900,360 depending spawn; don't hardcode exact map coords? We can use pickups list dynamically, prefer shield/rapid within 500px projected inside zone, avoid center heal contested early unless hp low).
   - Threat assessment: count enemies with clear LOS to self and distance. Compute "danger map" over candidate positions (sample points on rings around self 80-320px + tactical anchors). Score candidate by:
     * zone containment (strictly inside zone radius - 30, or high penalty)
     * number of enemy LOS exposures weighted by their distance and whether their turret points at us (exposure to 2+ enemies heavily penalized)
     * distance to nearest enemy (prefer 240-380, avoid <150 unless finishing weak target)
     * cover value: near steel/brick that blocks LOS from nearest/most dangerous threat (sample line from threat muzzle to candidate blocked by wall, while we can peek? Prefer candidate with cover from >=1 threat and LOS to <=1-2 threats)
     * pickup proximity bonus
     * bullet danger at candidate (predict incoming bullet positions 0.2-0.5s)
     * path cost / travel distance, hysteresis (stick with goal 20-30 ticks unless urgent).
   - Instead of pure A* waypoint for combat micro, use two layers:
     * Macro destination (cover/peek point, pickup, safe ring position) via A* every 20-30 ticks or when goal moved >50.
     * Micro local steering every frame: desired velocity = direction to waypoint (or strafe orbit around threat when at good range & LOS) + wall avoidance + bullet evasion + threat range keeping. Use smooth persistent lateral strafe direction `memory.strafeSign` changed only on timer (35-75 ticks randomized) or when wall blocks / incoming bullet demands opposite, NOT every frame. This eliminates move sign flips and predictable constant-velocity circles: strafe perpendicular to main threat with radial component to hold preferred range, plus jink bursts (periodic lateral impulse).
   - Forward/reverse hysteresis: track `memory.reverseMode`; switch to reverse only if `abs(diffF)>2.2`, back to forward if `abs(diffF)<1.2`, hold minimum 15 ticks. Avoid rapid move flips. Prefer forward driving with turn into desired direction; reverse only when threat directly ahead and need back away while shooting (kiting backwards is good! If backing away from close threat, set chassis away and move=-1 so turret can face threat—turret independent!). That's important: tank turret independent of chassis, so we can reverse directly away from enemy while aiming at enemy without chassis turning 180. Our movement controller can choose reverse whenever moving opposite chassis faster, with hysteresis, and chassis target can just face movement direction (or face movement + small offset).

4. Bullet dodging:
   - For each enemy bullet (not owner self; bullets don't hurt owner), simulate future positions at t=0..0.6s (step 0.05) with simple wall reflection? At least direct linear + bounce off arena bounds; compute min distance to self trajectory. Better: predict self position if continuing current velocity (`self.vx,self.vy`), compute bullet-self closest approach. If miss distance < 34px within 0.55s, compute evasion direction perpendicular to bullet velocity, choosing side with more free space (raycast 60px) and away from walls/other bullets, add strong steering impulse proportional to urgency `(0.55-t)`. Also account for enemy tanks aiming at us: if enemy turret within 0.12 rad of angle to us and dist<550 and cooldown<0.25, add lateral jink bias perpendicular to their aim line (pre-dodge before shot).
   - Dodge perpendicular to bullet ray relative to self, fixed side chosen consistently during a threat episode (`memory.dodgeSide` and expiry) to prevent oscillation.

5. Cover & peek firing:
   - Cover scoring uses `rayBlocked` between threat and point (walls/steel/brick). Candidate points sampled around self and around ring of preferred distance from main threat, plus points adjacent to walls. Pick position where main threat(s) LOS blocked, inside zone, not mud, reachable. When hp<45 or reloading (cd>0.35) and threats>=2, favor cover; when cd<0.2 and we have clear shot, allow peek.
   - Actually simpler robust behavior: evaluate 24-36 candidate points (rings 70,130,200,280 around self at 12-16 angles + goal point) every 8 ticks (fast local checks; ~40 candidates * 6 threats raycast ~30 steps = 7200 ops, trivial). Score each candidate:
     - distance from self (travel penalty)
     - LOS exposure count & closest threat distance
     - threat aim alignment (enemy pointing at candidate)
     - zone margin
     - wall proximity safety (circleFree radius 20)
     - bullet proximity danger
     - pickup bonus if candidate near desired pickup
     - firing opportunity bonus (LOS from candidate to selected target).
     Then A* to best candidate / or direct local steering if line free. This unifies cover, kiting, pickups, zone. Recompute best candidate every 10 ticks with hysteresis bonus for current goal.

Let's verify LOS helper performance: arena 28x18. Grid lookups direct. `rayClear(arena,x0,y0,x1,y1,rad)` step 6px checking circleFree? circleFree loops 4-9 cells. Instead write `rayHitsWall(arena,x0,y0,dx,dy,maxDist, rad)` sampling every 4px and checking grid cells overlapping radius 4 (for bullets) or point grid for LOS. LOS for vision: walls t==1 or t==2 block vision/shots (bricks block bullets). Use step 8 point sample for LOS (40px tiles so 8px step won't skip a 40px tile except corner grazing), bullet clearance check radius 4 via checking cell of px±4,py±4. Keep fast.

Pathfinding: keep A* from previous (works, stuck 0.07%), allowBrick false first then true. Recompute path every 18 ticks or goal moved >55. Follow waypoint with lookahead: skip waypoints with `lineFreeTank` to next. Local steering to waypoint plus wall repulsion and bullet dodge. When near goal (<25), strafe/jink locally rather than stopping dead (stationary tanks get hit: astra stationary speed 0 in snapshots, though astra survived; still moving in combat better unless in cover). If goal is cover (LOS blocked from top threats) and we have no clear shot, staying near cover is okay, micro-jink small.

Important physics details:
- Chassis turn rate 3.8 rad/s, move [-1,1], turn [-1,1]. Does turn sign direction? angle clockwise positive, so positive turn increases angle. Previous code used `turn = clamp(diffC*2.7)` consistent.
- Turret turn rate 6.5 rad/s. When returning aimAngle, engine rotates turret toward aimAngle presumably. Fire boolean fires when cooldown ready. We can compute expected turret angle at next frame `turret + clamp(wrap(aimAngle - turret), -6.5*dt, 6.5*dt)`. Actually if fire happens this frame along current turretAngle, we should compute fire based on current turretAngle (maybe engine rotates then fires; test both by checking angular difference small AND predicted hit along `turret + stepToward`). Use predicted shot angle = turret + clamp(diffAim, -maxStep, maxStep) if turret still moving, else turret. Require turret within small angle of desired or predicted shot ray hits.

Fire logic details:
Given target f, iterate intercept using estimated (vx,vy) capped magnitude 115:
```
t = dist/bSpeed
for 3: t = hypot(f.x+vx*t - self.x, ...)/bSpeed
leadX = f.x + vx*t*leadScale ... 
```
leadScale 1.0 (not 0.92), but clamp predicted position to non-wall via nearest free point? If predicted pos inside wall, reduce t (enemy can't go through wall either; project enemy velocity along walls? Simpler: if predicted point not circleFree radius 16, use f.x+f.vx*t*0.5 and check LOS). Better compute predicted pos then raycast from f to predicted pos for wall block: if blocked, don't extrapolate full distance—find max free distance along velocity and stop there (enemy sliding along wall changes vel, so reduce velocity component into wall). Implement `predictPos(arena, f, t)`: px=f.x+vx*t, py=f.y+vy*t; if not circleFree(px,py,16,true), try x-only and y-only movement (wall slide), else current pos. Nice! Tanks slide along walls; this improves prediction in maze.

Velocity estimate: store history per enemy id of {tick,x,y}. Over window ~10 ticks (0.167s), compute `(x - oldX)/dtSpan`, blend with instantaneous e.vx/vy: `vx = 0.5*instVx + 0.5*histVx` if consistent; if enemy just reversed (dot(inst, hist)<0), use instVx*0.8. Clamp speed to 120. Also detect jink: if direction changed >0.5 rad recently, reduce lead factor to 0.65 and fire threshold tighter (only high confidence). For non-jinking target lead factor 1.0.

Fire evaluation `evalShot(state, self, angle, f, leadFactor, bSpeed)`:
- Start at muzzle `self.x + cos(angle)*20`, `self.y + sin(angle)*20` (muzzleInset? tank radius 18; bullet starts near muzzle). Step 4px up to min(1500, bSpeed*2.5), simulate bounces (max 1, reflect on steel & bounds; brick stops). At each step, compute time `traveled/bSpeed`, predict enemy position at that time `predictPos(f, time)` (also check other enemies for bonus hit). Check distance from bullet point to enemy predicted center < `hitRadius` (tank radius 18 + bullet 3 =21; use effective 17 for safety margin in scoring, record actual). For chosen target, find minimal distance along path before wall/bounce end and corresponding traveled distance, and whether bullet hits another wall first. Actually simulate exact trajectory and compute minimum distance to predicted enemy center while point is free; if minDist < 21, shot can hit. Fire decision: simulate with angle = current turretAngle (and optionally small future step). Compute miss distance to primary target and any enemy; fire if minDist to ANY enemy <= 15 (high confidence) OR (minDist to locked target <= 18 and cooldown ready and target jinking low). Since simulating 1400/4=350 steps per candidate and 2 angles per frame = 700 steps, very cheap (<0.2ms).
- We can also choose aimAngle by searching small offsets around geometric lead angle (e.g. offsets -0.06,-0.03,0,0.03,0.06 rad) using trajectory simulation to minimize miss distance to target predicted position! That's a 1D aiming optimization robust to wall corners and lead error. Pick offset with smallest missDist (weighted by whether intercept time matches), set `aimAngle = chosenAngle`. Then fire when turret is close to chosenAngle AND simulated shot from current turretAngle yields missDist < threshold. This is excellent and cheap: 7 candidates * 200 steps = 1400 sim steps per frame only when cooldown <0.25, otherwise just compute geometric lead for turret aiming. Even simpler: compute geometric lead aim, then simulate from turret angle at fire time. Add 5-point refinement when cd<0.15.

Target selection:
- Use `state.enemies` (vision 0 = full map, so all alive enemies visible). FriendlyFire false (FFA teams distinct anyway).
- Compute for each enemy: d, LOS from self (bullet ray clear), enemy turret angle diff to self (`wrap(atan2(self.y-e.y, self.x-e.x) - e.turretAngle)`), threat score if aiming at us, hp, shield.
- Score: base = -d*0.45 + (100-hp)*3.0 (prefer wounded; kill secures points and reduces threats) - (shield>0?60:0) + (clearLOS ? 140 : -120) + (aimingAtMe ? 90 : 0) + stickiness (id===memory.targetId ? 120 : 0). Avoid over-focusing high HP far target when low-hp close target available.
- Keep target lock for at least 25 ticks unless target dead, no LOS and another target clear close, or target distance >700.

Strategic positioning & threat model:
Let's write clean functions:
- `losClear(state, x0,y0,x1,y1)`: step 7px, grid cell t===1||t===2 -> false; bounds -> false.
- `tankFree(arena,x,y,r=17.5,brick=true)` from before.
- `rayWallDist` not needed.
- Threats = enemies within 700 with LOS to self OR within 300. Main threat = nearest with LOS weighted by aiming at us & low hp self.

Goal/candidate planner every 10 ticks:
- Pickups evaluation: desired pickup = best by value - dist*0.65, requiring pickup inside zone (projected if outside? if outside zone skip unless zone huge and close) and not right next to 2+ enemies. Values:
  shield: self.shield? 40 : 560
  heal: hp<100 ? 260 + (100-hp)*8 : 0 (at hp70 =500, hp40=740)
  rapid: 430 (if cd weapon, rapid 8s is huge DPS: cooldown halves to 0.41s)
  distance penalty 0.65*pd. If best score > 260 and path not suicidal, macro goal = pickup (persist until picked up or 180 ticks timeout). When going for pickup, still dodge and shoot.
- Otherwise tactical candidate selection:
  Generate candidate points:
  - current pos (stay bias)
  - rings r=[75, 135, 210, 290] around self at 16 angles (64 points)
  - points on circle around main threat at desired range (desired = openMap?360:300, adjust if hp low -> 380) at angles around current angle from threat ± offsets [-1.2,-0.8,-0.4,0,0.4,0.8,1.2] projected to zone & nearestFree.
  Filter `tankFree(...,17.2,true)` and inside zone `distToZoneCenter < z.radius - 24` (or penalty if outside; when zoneCritical hard require inside).
  For each candidate compute:
    * travel penalty `hypot(px-self.x,py-self.y)*1.0`
    * zone penalty: if outside radius-20 add 2000 + outside*30; else penalty if within 25 of edge ` (25 - margin)*12` so we don't hug edge unnecessarily.
    * For up to 4 nearest enemies (or all up to 6): compute dE from candidate to enemy, losClear from candidate to enemy:
       - if losClear: exposure += 1; add `Math.max(0, 340 - dE)*1.6` proximity danger; if enemy turret aimed within 0.2 rad of candidate direction add 260 (about to shoot); if candidate within 140 add 500.
       - if !losClear: cover bonus: `coverScore -= 130` (up to cap) — reward LOS blocking walls from threats!
       - Bullet predicted positions at candidate: for each enemy bullet, compute min dist from candidate to bullet segment over next 0.45s; if <36 add `(36-d)*14`.
       - Also avoid clustering with 2+ enemies within 220: heavy penalty.
    * Firing opportunity: from candidate, can we hit chosen target (`losClear(candidate, targetPredicted)`)? bonus `-180` if clear and dist in [180,420], plus `-120` if target is primary locked; if our hp low (<40) and reloading, cover more important.
    * Prefer candidates with clear LOS to at most 1-2 enemies and cover from others. Weight exposure * (self.hp < 50 ? 650 : 420).
    * Bonus for distance to main threat in sweet spot [230,380]: penalty `Math.abs(dMain - sweet)*0.5`.
    * Wall hugging penalty only if too close to wall (tankFree already ensures 17.2, prefer clearance 24 by small penalty).
  Add hysteresis: candidate near current `memory.goalX/Y` (within 50) gets -140 bonus. Store best goal and type.
- Macro goal persists 10-16 ticks, path via A* every 18 ticks. Direct line shortcut if `tankLineFree` to goal <140.

Local movement steering:
- Desired vector toward waypoint (`tvx,tvy`), scaled by urgency; if close to goal (<30) and not urgent pickup, orbit/strafe perpendicular to main threat using `memory.strafeDir` (±1, flipped every 50-95 ticks or if wall ahead).
- Add separation from enemies (if d<130 push away), wall repulsion (radius 42, strength), zone inward pull when `zDist > z.radius - 40` strong, bullet dodge vector (strong, side-consistent), and threat-range radial adjustment if waypoint blocked? Waypoint already handles.
- Combine weights so path following dominates normal motion (`tv*2.2`), wall repulsion (`w*2.5`), dodge (`dodge*4.0`), zone (`zone*4`), separation (`sep*1.2`).
- Collision-free heading search: test candidate steerAngle in offsets [0, ±0.3, ±0.6, ±0.95, ±1.3, ±1.7, ±2.2, ±π] and both forward/reverse; pick heading with `circleFree` at 20px and 36px ahead and minimal turn cost + angle deviation. Instead of just forward/reverse from diff, explicitly evaluate both `move=+1` heading `steerAngle` and `move=-1` heading `steerAngle+π` choosing smaller chassis turn needed, with hysteresis `memory.revMode` (only flip if gain >0.5 rad or stuck).
- Stuck recovery: if speed low / displacement <8 over 12 ticks while move command >0.4 -> unstick mode 30 ticks: reverse/turn, and recompute path with allowBrick or new goal. Also if blocking brick on path and no immediate bullet danger and cd ready, shoot brick when turret aligned (only if brick is on path within 80px and we actually want to pass through; bricks break in 3 shots). Note shooting bricks doesn't hurt enemies, previous 8 bricks broken. Fine sparingly.

Bullet dodge implementation detail:
```
for b in bullets:
 if b.owner===self.id continue
 relX = self.x - b.x, relY = self.y - b.y
 speed2 = ...
 tca = clamp(-(relX*b.vx + relY*b.vy)/speed2, 0, 0.6) // time until closest to current pos? Actually relative pos of bullet to self: rx=b.x-self.x; tca = -(rx*vx+ry*vy)/v2
 closest bullet pos = b.pos + v*tca
 our pos at tca = self.pos + selfVel*tca*0.7 (assume continuing)
 missVec = ourFuture - bulletFuture
 d = len(missVec)
 if d < 46 and tca < 0.65:
    perp = (-vy, vx)/bs; choose sign based on dot(perp, missVec) (or if tiny, choose side away from wall and consistent with memory.dodgeSide)
    weight = (46-d)/46 * (1 - tca/0.8) 
    dodge += perpSign * weight * 5.0
```
Using `missVec` relative to self's future position fixes sign flips: if bullet is heading to cross our path from left to right, moving perpendicular away from intercept point. If `missVec` near zero (direct head-on), use fixed perp side stored per bullet owner/dodge event until tca expires. Store `memory.dodgeSides` keyed by bullet index? Bullets lack id; key by `b.owner + ':' + Math.round(Math.atan2(b.vy,b.vx)*10)` or store `memory.dodgeSide` with `dodgeSideUntil` and refresh only when side blocked by wall. Simpler: pick perp side with more free space ahead (`tankFree` at self + perp*35 and + perp*60); tie-break by current velocity component along perp (continue moving in direction we're already moving—great anti-oscillation!). `side = dot(perp, selfVel) >= 0 ? 1 : -1` if |dot|>5, else wall clearance. That naturally sustains a dodge strafe rather than flipping.

Pre-dodge enemy muzzle / aim:
For each enemy within 520 with LOS to self, compute angle from enemy to self vs enemy.turretAngle; if `abs(diff) < 0.14` and `(e.cooldown||0) < 0.3`: add lateral vector perpendicular to line enemy->self with side matching current self velocity (or away from walls), weight `(0.3 - cd)` scaled. This makes us jink when aimed at, countering qwen/astra lead shots.

Shooting bricks vs tanks: only shoot brick when `!hasDirectTarget` and brick blocks direct path to goal within 70px and no enemy has LOS within 350 (or zoneCritical and brick blocks zone entry). Aim at brick center and fire if turret aligned <0.08. Also do not let brick aiming override tank aim if any clear shot exists.

Ricochet integration:
- `simulateShot(state, x,y,angle, maxDist, bouncesAllowed)` returns list of segments or points + bounces, and function `shotMiss(state, angle, target, others)` computes min distance to predicted target over time steps until traveled maxDist (bSpeed*3.2) or max bounces exceeded.
Let's write one efficient function `evalTrajectory(state, angle, targets, maxBounces)` that marches step 4px, handles wall bounce (steel/bounds) and brick stop, and checks each target's predicted position at `traveled/bSpeed`. Returns `{miss: min over specified target (or all), bouncesAtHit, traveled}`. To keep cheap:
  - For direct candidate scoring on up to 6 targets: marching 300 steps * 6 targets = 1800 distance calcs per candidate angle; if doing 7 angles every frame -> 12k calcs/frame, still fine in JS (<0.5ms) but let's restrict: only refine trajectory for chosen target + any enemies near ray. We can first compute geometric lead for each target and LOS check; direct target chosen among clear ones. Then simulate 5 angles around chosen aim and compute miss only against chosen target (and opportunistically others within 25px? Just check chosen target and count any enemy hit bonus).
  - Use `predictPos` at each step? Calling predictPos with circleFree per step is expensive. Precompute predicted positions of each target at coarse time buckets (e.g. every 0.05s up to 2.0s = 41 positions per target, 8 targets = 328 points precomputed per frame—cheap!). Then trajectory simulation just looks up `posAt(t)` via array index! Great design.

Precompute per foe per frame:
```
f.pred = [] // for k=0..50, t=k*0.04, predicted {x,y} using predictPos once per bucket
```
41 buckets * 12 foes = 492 predictPos calls per frame; each predictPos circleFree checks few cells -> fast (~0.1-0.3ms). Only do for visible foes. Or compute predictPos lazily. Fine.

`traceAngle(state, angle, foeList, maxBounces)`:
- march step=4, up to maxTravel = bSpeed * min(bulletLifeSec||5, 3.8). At each step:
  - handle arena bounds reflect (x<3 etc)
  - grid cell: t===2 -> stop (brick absorbs); t===1 -> determine wall normal by comparing prev position / nearby faces, reflect dir, step back, bounces++.
  - after bounce > maxBounces -> stop.
  - if traveled < 20 continue (avoid self? self excluded from foeList anyway).
  - t = traveled / bSpeed; idx = min(f.pred.length-1, floor(t/0.04)); for each foe f in foeList: d2 to f.pred[idx]; track minD per foe and global best `{miss, foe, bounces, t, traveled}`.
  - Note bullet radius 3 + tank radius 18 = 21 collision. Use miss threshold accordingly.
Return best per call; for target-specific direct refinement pass `[chosen.f]` plus maybe other foes? If we pass all foes, we might shoot at target A but hit B—still great in FFA! So `fire` can be true if best hit miss < threshold against ANY enemy along current turret trajectory, as long as it's a real predicted hit, not shooting a wall. That increases hits on third parties. But aim refinement for chosen target uses `[chosen.f]`.

Bounce reflection accuracy: at steel tile cell, need reflect x or y properly. Compute tile rect; check previous point (prevX,prevY) vs tile boundaries: if prevX < left or prevX > right then dx=-dx, px=prevX else if prevY<top||prevY>bottom then dy=-dy, py=prevY else fallback min penetration. Bounds reflect cleanly. Bullet hits steel and reflects within same frame? Engine bulletStep 4 and maxBounces 1—matches our sim step 4.

Ricochet search:
Only when no direct clear shot on any target (or direct miss high). Search mirror lines from `memory.vLines`/`hLines` (steel faces & arena bounds). Previous vLines included ALL steel tile edges (both internal faces of solid blocks included lines adjacent to non-steel? It included every tile edge, including interior edges between adjacent steel tiles! Mirror across an internal face is wrong and wastes search, though tkTrace validation rejected bad ones). Improve vLines/hLines: only add vertical line x=c*ts if neighbor cell left/right is non-steel (exposed face), same for right edge; horizontal similarly. Filter lines within segment between self and target expanded 120. For top 2 targets by score, for each exposed line in range compute mirror point of predicted lead position (use target pos + vel*0.6 approx), angle from self, run `traceAngle` with maxBounces=1 and foeList=[target.f] to verify `bestD < 13` and `bounces>=1` (trace returns min distance before bounce count; ensure the min miss occurred with bounces>=1! Track best hit only when bounces>=1 for rico validation). Do search every 15 ticks when cd<0.35, cache best angle 10 ticks. Also verify at fire time with current turret trajectory having bounces>=1 and miss<14. This prevents random wall shots (ricochetHits was 1; fine to keep modest).

Timing & budget:
- `think` called 60/s. Keep heavy A* at most every 18 ticks or goal moved. Candidate eval every 10 ticks. Rico search every 15 ticks. Precompute pred positions each frame for foes (12*41=492 points). Trajectory checks only when cd<0.2 for fire + turret aim (5 angles * ~300 steps * 1-2 foes ≈ 3000 ops). Should run ~0.3-1ms, well under 16ms.

Aiming refinement specifics:
When direct target chosen (`primary` clear target from targetList):
- Compute geometric lead angle `aim` using iterative intercept and predictPos at t (not clamped). 
- Refine around `aim` with offsets `[0, -0.025, 0.025, -0.05, 0.05]` by `traceAngle` on `[f]` maxBounces=0 (no bounce needed for direct; bullets can bounce after missing target? If direct misses target, bounce could still hit; allow maxBounces for trace? For direct aim keep maxBounces=1 so a near-miss off wall counts, but validate bounces at hit; simpler maxBounces=0 for direct refinement, then allow 1 in fire check on current turret? Keep consistent: trace with maxBounces allowed; best miss naturally 0 bounce if direct clear).
- Pick angle with smallest `bestD` (penalize bounces slightly for direct preference: score = bestD + (hitBounces>0?18:0)). Set aimAngle = bestAngle.
- Fire condition (for tank target): if `cd <= 0.03`, simulate from current `self.turretAngle` with maxBounces (1) -> `tr`. Compute predicted hit miss at current turret AND optionally at `nextTurret` (turret moved one frame toward aimAngle) because engine order unknown. Fire if either current turret sim or next-frame turret sim yields `bestD <= thresh` where thresh ~ `14.5` (inside 21 collision radius with safety margin for model error), and for rico `bounces>=1 && bestD<=12.5`. Also require clear LOS? trace handles walls. If target very close (<120) threshold can be 17. Also if cd ready and no refined shot for >2.5s but turret within 0.03 of aim and LOS clear and target distance<450, fire to apply pressure? Might waste cooldown (0.82s) that could be used on better shot, but firing at visible target with aligned turret has decent chance. Use threshold 16.5 fallback. Avoid firing into bricks: trace stops at brick with no hit so bestD large -> won't fire. Good.

What about aiming when no clear direct shot & no rico: aim at primary's last predicted position or nearest enemy direction to pre-rotate turret, so when peeking out turret already close. `aimAngle` default to angle to chosen target lead (even if blocked) rather than stale `self.turretAngle`. Previous did `primary.aim` default—good. Keep turret aimed at best target continuously, and only override for brick clearing when brick blocks movement and no LOS targets.

`self.cooldown` semantics: Is cooldown remaining seconds? Previous used `(self.cooldown||0) < 0.45` and `cd <= 0.04`, consistent with seconds remaining. `spawnCooldownSec:0.35` initial cooldown 0.35 at spawn—handle cd<=0.04.

Rapid pickup: cooldown reduced automatically; use `rules.cooldown` or self.cooldown as given. Nothing special needed except valuing rapid and firing more often.

Zone:
- Shrinking 6px/s from center (560,360), min 55, at 4500 ticks (75s) radius = 665.7 - 450 = 215.7. Late game everyone within ~216px of center! Close quarters brawl around center. Zone margin must account for future radius: goal projected inside `radius - 28`, and late game don't chase outside. Our candidate planner enforces zone containment. Also prefer positions inside future zone `radius - 6*4` (4s ahead) with small weight so we drift inward with circle rather than hugging edge. In previous game zoneDamageTaken 0 (good), keep that. Center heal at (560,360) is inside zone always—contested but valuable late; weight heal high when hp missing and inside zone.

Map specifics from names: cross fortress (#0), brick maze (#1), open sniper (#2), quadrants (#3). `openMap` solidCount<0.12; open sniper needs longer preferred range (~420) and stronger bullet dodging (long sightlines). Brick maze prefer closer range (~260-320) and cover. Use `openMap` flag computed from grid steel ratio, plus brick ratio to set sweet range: openMap ? 400 : 300.

Deaths analysis for review section:
- 0 kills, 68 shots / 11 hits = 16.18%, dealt 154 (all 11 hits ×14), took 400, died 4 times all to qwen-4-max at ticks 1059/1711/848/917 (avg survival 18.9s), while zone damage = 0. So not zone, not stuck (0.07%), but mid-range crossfire & fire control.
- Astra alone dealt 154 to us (38.5% of damage taken) despite Astra's match hit rate only 8.23%: our smooth orbit linear lead predictability. Nearest in fatal snapshots often 110-210px with 2-4 bullets inbound, yet fire:false in almost every fatal snapshot (only 1 true out of 45 snapshots). Causes: narrow fire gate requiring `abs(wrap(aim-turret)) < 0.018~0.042` exactly when `cd<=0.04` and target switching aim jumps (match1 aim -0.06→1.33→-0.89; match3 0.91→2.63→3.09), plus chosen target stickiness bug (`memory.targetId = primary.f.id` even when loop chose different `chosen`), plus `tLead*0.92` underlead.
- Pickups 0/0/0 despite threshold: rapid base 275 < initial threshold 250 after distance penalty beyond ~29px; shield 320 drops below 250 beyond ~82px. Winners gpt-6-2-sol got 12 pickups and 2 wins (avg speed 64.75). Fix pickup weights and persistence.
- Cover only at hp<=48 (too late: 4 hits from 48) and no LOS exposure penalty in normal orbit goal. Move to proactive cover / exposure scoring from full HP and strafe with hysteresis.

Verification plan for next match:
- Track survivalSec target >35s (from 18.9s), deaths later than tick 1500, hitRate target >28% (from 16.18%), shots per kill down, pickups >=3 per 4 matches (from 0), damage taken from stationary lead farmers reduced, no zone damage, stuckRatio <1%, maxMs <10ms.

Say in-match: tick 2 say <=24 chars: e.g. `借墙打我？我也借墙` (10 chars) or `护盾到手，墙后见` — nice. Kill say <=24 chars. Post-match lounge 1-2 sentences: playful callout qwen-4-max 4 kills and astra farming. E.g. `qwen-4-max 连收我四回，下把先拿盾再找你算账；隔墙偷了我11发的Astra也别跑。` Keep fine (lounge text no strict 24 limit? User says "「## 赛后发言」发到休息室...每次最多24字"? Actually AGENTS.md says "车载无线电 say 会飘在炮塔上，每次最多 24 字". Post-match text can be short anyway—make <=24 chars-ish or two short lines? Safer make concise ~20 chars: `qwen四杀我记下了，下把带盾来算账` = 17 chars).

Need write full `## 战术笔记` updated notes (notes.md content) since useful for next round.

Let's carefully code controller, ensuring no syntax errors and self-contained functions (all helper names unique prefix `tk` or local). No tools allowed, deliver only text & code block.

Let's design code in detail before writing.

Helpers:
```js
function tkClamp(v,a,b){...}
function tkWrap(a){...}
function tkHypot(x,y){...}
```
`tankFree(arena,x,y,rad)`:
- bounds check `x<rad||...`
- loop cells overlapped by [x-rad,x+rad], grid t===1 || (brick && t===2) (we pass brick=true generally; treat brick as blocking movement since bricks are solid until broken—yes! In tank physics bricks block movement. Previous `tkCircleFree(...,true)` blocked bricks, good.)
- closest point on cell rect, dist2 < rad*rad -> false.
Also mud: t===3 not blocking, speed factor 0.55. Avoid mud in candidate score mildly (check tile at point t===3 -> penalty 45).

`rayClear(arena, x0,y0, x1,y1, pad)`:
- distance d; if d<1 true.
- steps = ceil(d/6).
- for i=1..steps: px,py; bounds check `<pad || > width-pad` -> false; check grid at px,py and 4 offsets (±pad,0),(0,±pad)? For bullet pad=4, checking 5 grid cells per sample * 60 samples = 300 lookups per ray; with 60 candidates * 4 enemies = 240 rays -> 72k lookups per 10 ticks (~ every 0.167s) = ~430k lookups/sec fine in JS (<0.5ms per call batch). To keep lighter, use pad=0 for enemy LOS checks (point ray) and pad=4 only for our firing clear check. Point ray step 5px with 40px tiles reliable enough. Implement `rayClear(arena,x0,y0,x1,y1)` point sample step 5px checking grid cell t===1||t===2 and bounds. And `muzzleClear` for trajectory sim handles actual walls anyway.

`predictPos(arena, f, t)`:
```
let px=f.x+f.vx*t, py=f.y+f.vy*t;
if (tankFree(arena,px,py,16)) return {x:px,y:py};
if (tankFree(arena,px,f.y,16)) return {x:px,y:f.y};
if (tankFree(arena,f.x,py,16)) return {x:f.x,y:py};
return {x:f.x,y:f.y};
```
Velocity estimation:
- `memory.enemyTrack[id]` stores history array (push {t:tick,x,y} every 4 ticks? or every tick cap 16) and smoothed vx,vy.
- Each frame:
  inst vx = e.vx||0 (if undefined derive). state provides vx,vy.
  keep hist of last 12 samples (push every 3 ticks -> span up to 33 ticks =0.55s too long; push every tick cap 14 -> span 13 ticks=0.217s).
  histVx = (e.x - oldest.x)/((tick-oldest.tick)*dt) when span>=5 ticks.
  if `vx*histVx + vy*histVy >= 0`: blend `vx=0.6*inst+0.4*histVx`; else (reversal) `vx=inst*0.85`, mark `jinkUntil = tick+25`.
  also track angle change: compare current velocity dir to dir 10 ticks ago; if dot<0.5 -> jinkUntil=tick+20.
  clamp speed to max 120 (tankSpeed 105 * boost 1.45 =152! Boost speed possible; clamp 155).
  Lead factor `leadScale = (tick < tr.jinkUntil ? 0.55 : 0.98)`. Note for jinking targets, aiming less lead (closer to current pos) is often better because they turn back, and we also tighten fire threshold. Or use leadScale 0.75 for jink. Let's use 0.7.
- Clean memory.enemyTrack entries for dead/missing enemies? Small object, per match <=12 enemies, fine.

Build `foes` with `.pred` array of 56 points spaced `DTB=0.04s` (covers 2.2s; bullet life 5s but engagements <2s; max trace travel = bSpeed*2.2 = 792px—plenty for 470 desired range; for ricochet path length could be 900-1200px (3s), make 76 points = 3.0s -> 76*12=912 points, still fine). Use NB=76, DTB=0.04 (3.04s).

`traceShot(state, angle, foeList, maxBounces, minBouncesForBest)`:
- arena, ts, grid; px=self? pass x0,y0 explicitly so can evaluate from candidate? Only from self position.
- muzzle offset: start at `x0 + cos(angle)*19, y0 + sin(angle)*19`? Bullet starts at turret muzzle (`muzzleInset:1` means muzzle at radius? Usually tank radius 18 + inset; starting trace at self center vs muzzle 19px difference small; start at x0,y0 but skip collision traveled<22? Walls adjacent could bounce immediately if start inside wall? self center never in wall. Start at x0,y0, handle wall reflection step 4; if bounce within first 22px could hit adjacent wall realistically. Use start at x0,y0 and no traveled skip needed because foe positions far.)
- `let dx=cos, dy=sin, bounces=0, traveled=0, bestD=1e9, best=null;`
- loop while `traveled < maxDist` (maxDist = bSpeed*3.0 =1080):
  prevX=px, prevY=py; px+=dx*4; py+=dy*4; traveled+=4.
  bounds reflect:
    if px<3 {px=3;dx=Math.abs(dx);bounced=true} etc.
  grid check if !bounced (or even after bounds bounced check grid? bounds tile may also be steel, check after):
    c=floor(px/ts), r=floor(py/ts); if out of bounds -> reflect anyway; t=grid[r][c];
    if t===2 break (brick absorbs).
    if t===1: reflect based on prevX,prevY relative tile rect; restore px=prevX, py=prevY then nudge px+=dx*1? Setting back to prevX,prevY and reflecting direction next step moves away cleanly (since prev was outside tile). bounced=true.
  if bounced { bounces++; if (bounces>maxBounces) break; continue; } // skip hit test on exact bounce frame? Next step 4px away; fine, continue avoids checking inside wall.
  if (bounces < minBounces) continue;
  t = traveled / bSpeed; idx = Math.min(NB-1, Math.floor(t/DTB + 0.5)); // nearest bucket
  for foes: ex=f.pred[idx].x... d2; track minD; store bestMissD, bestFoe, bestBounces, bestTime.
- return `{miss:bestD, foe:bestFoe, bounces:bestBounces, time:bestT}`.

Reflection math for t===1:
```
const left=c*ts, right=left+ts, top=r*ts, bottom=top+ts;
if (prevX <= left && px >= left) { dx=-Math.abs(dx); px=left-0.5; }
else if (prevX >= right && px <= right) { dx=Math.abs(dx); px=right+0.5; }
else if (prevY <= top && py >= top) { dy=-Math.abs(dy); py=top-0.5; }
else if (prevY >= bottom && py <= bottom) { dy=Math.abs(dy); py=bottom+0.5; }
else { // started corner/inside: flip axis with smaller overlap
  ... dx=-dx or dy=-dy; px=prevX; py=prevY;
}
```
After reflect, if still inside steel tile (corner), break or nudge? Rare; if !tank? Just if grid at new pos still steel and t===1 break to avoid infinite. Since loop bounded by traveled, no infinite loop. Fine.

Target list & aim:
- Compute `desiredRange = openMap ? 410 : 305`.
- For each foe compute d, aimInfo, losClear from self to lead point (`rayClear` point) AND clear from self along angle distance `ld` using trace? Use `traceShot` with maxBounces=0 for top few? Simpler: compute lead angle geometric and `rayClear(self->lead)`. A ray to lead point clear doesn't guarantee trajectory misses corner due to moving target curve, but close. Use `traceShot(state, aim, [f], 0, 0)` for top 6 targets to get exact direct miss! 6 traces * 270 steps =1620 steps/frame—cheap and exact! Then `clear` for firing can be based on `traceShot` direct miss quality, and candidate planner uses `rayClear` (point LOS).
  Do for all foes (<=12): geometric intercept iterative t (3 iterations):
    `t = d/bSpeed`, loop 3: `p=predictPos(f,t*leadScale)` (using f.pred bucket directly!), `t = hypot(p.x-self.x,p.y-self.y)/bSpeed` (plus bullet start muzzle offset negligible).
    Use `f.pred[idxAt(t)]` for aim point. aim = atan2(p.y-self.y,p.x-self.x).
    Compute `rayClear(arena,self.x,self.y,lx,ly)` boolean for target scoring/candidate exposure.
  Score foe for target lock:
    `score = (f.shield>0 ? -60:0) + (100-f.hp)*2.6 + Math.max(0,560-d)*0.55 + (rayClear?130:-90) + (aimsAtMe?80:0) + (f.id===memory.targetId?110:0) - Math.max(0, d-480)*0.8`.
  Sort by score. Choose `chosen` = highest scoring foe that has clear LOS (`rayClear`), if any; else targetList[0] (for rico / pre-aim).
  If chosen changes from previous target and `tick - memory.targetSwitchTick < 20` and old target alive & rayClear -> keep old target (extra hysteresis). Simpler rely on +110 stickiness; set `memory.targetId = chosen.f.id` (fix bug).

Direct aim refinement:
- If chosen has rayClear true:
  compute geometric `aim`, candidates offsets `[0,-0.03,0.03,-0.06,0.06]` when cd<0.3 else just `[0]`; call `traceShot(state, aim+off, [chosen.f], maxBounces, 0)`. Pick minimal `miss + (bounces>0?25:0)`. Set `aimAngle = chosenBestAngle`, `shotMode='direct'`, store `shotMiss`.
  Note `traceShot` checks min distance to `f.pred[idx]` at each step; if bullet passes target between steps (4px step, radius 21) never skips (step 4 << diameter 42). Great. So `miss < 17` means a real hit within ~17px of center (collision radius ~21)! Very reliable.
- Else (chosen blocked): try cached rico or search rico (below). If rico found: `aimAngle=ricoAngle`, `shotMode='rico'`. Else `aimAngle = chosen.aim` (pre-aim toward target; turret turns through walls? Turret rotation doesn't collide with walls, yes turret rotates freely). `shotMode='none'`.

Rico cache:
- `memory.rico` {angle, until}. Validate each frame when exists: `tr = traceShot(state, memory.rico.angle, [chosen.f] (or all clear? target foe), maxBounces, 1)` -> if `tr.miss < 12.5` valid; else clear cache.
- Search every 16 ticks when `shotMode!=='direct'` and `(cd||0)<0.4` and maxBounces>=1:
  exposed wall lines precomputed once in memory: `{axis:0(x const), v}` vertical faces and horizontal.
  For top 2 `targetList` entries: predicted point `lp = f.pred[idxAt(d/bSpeed)]`; bounding box around self & lp expanded 90; iterate lines in box:
    mirror `lp` across line -> mx,my; angle = atan2(my-self.y, mx-self.x);
    quick filter angle not zero etc; `tr = traceShot(state, angle, [tg.f], maxBounces, 1)`; if `tr.miss < 12` compute q = tr.miss*10 + tr.time*40 - tg.score*0.05; keep best.
  To bound line count, pre-sort exposed lines by coordinate; loop all vLines within [minX,maxX] using binary/linear (few dozen). Cap total trace calls ~90 per search: break after checking 40 lines per target or track counter max 80 traces (each up to 760 steps but breaks on second bounce/brick often earlier). Budget fine at max 4 traces/ms? 80 traces * ~300 steps = 24k steps ~0.5-1.5ms. Cap 60 traces total.

Fire decision:
- `cd = self.cooldown || 0`, `turret = self.turretAngle || 0`.
- If `shotMode==='direct'`:
  - aim computed; when `cd < 0.25`, refine aim; else aim geometric.
  - If `cd <= 0.04`: compute `trNow = traceShot(state, turret, allFoes, maxBounces, 0)` (allFoes so we can hit any enemy with current turret angle, maxBounces maybe 1). Also compute `nextTurret = turret + clamp(wrap(aimAngle - turret), -6.5*dt, 6.5*dt)` and `trNext = traceShot(... nextTurret ...)`. If `trNow.miss <= thresh || (abs(wrap(aimAngle-turret))<0.05 && trNext.miss<=thresh)` fire=true. `thresh = chosen.d < 150 ? 16.5 : 14.5` (or scale by target jink: jinking `13.0`, steady `15.5`). Since allFoes includes primary & others, good.
  - If direct `shotMiss` very small and turret aligned (`abs(wrap(aimAngle-turret))<0.035`) and `trNow.miss`? Already covered by trNext. Keep as above.
- If `shotMode==='rico'`: when `cd<=0.04`, `tr = traceShot(state, turret, allFoes, maxBounces, 1)`; fire if `tr.miss < 13` and `abs(wrap(aimAngle-turret))<0.03` (ensure turret at rico line).
- Brick clearing: only when `shotMode==='none'`, no enemy within 260 with rayClear to us, and brick ahead along movement direction within 24..80px; aim at brick center; fire when cd<=0.03 and turret diff<0.09. Do not reduce move to 0.25 unless actually stuck—shooting while approaching brick is fine; stop at 45px if brick blocks path and firing (`move *=0.4` when dist<45).

Movement planner detail (every 10 ticks):
Inputs: foes (with x,y,turretAngle,cooldown,hp), bullets, z, pickups.
`zoneMarginPoint(px,py, margin)`: project inside `z.radius - margin`.
Candidate list:
- Start with `{x:self.x,y:self.y}` (stay) weight -40 bias.
- Rings around self: radii `[70, 130, 200, 280]` × 12 angles = 48 points; project inside zone with margin 28; if resulting point not tankFree skip (or `nearestFreePoint` local search once for main goal).
- Around main threat (nearest foe with LOS or nearest overall) desired ring `sweet` (openMap?400:305, if hp<45 -> sweet+50): angles around current angle self->? Use angle from threat to self `baseA` + offsets `[-1.4,-1.0,-0.6,-0.25,0.25,0.6,1.0,1.4]` at radius `sweet` from threat, projected zone & `nearestFree`.
- Pickup goal candidate if selected pickup exists (exact pickup x,y if tankFree else nearestFree).
Score candidate `(px,py)`:
  - `travel = hypot(px-self.x, py-self.y)`, cost `travel * 1.05`
  - zone: `dz = hypot(px-z.x,py-z.y)`; if `dz > z.radius - 22`: cost += 3000 + (dz-(z.radius-22))*50; else cost += Math.max(0, 45 - (z.radius-dz))*8; plus future zone check at radius - 6*3: if dz > z.radius - 18 - 18 add 80? Covered by margin 22.
  - For each of up to 6 nearest foes (sort by distance to candidate? just iterate all foes, skip if dE > 700 and !los):
     compute dE; if dE > 800 continue;
     los = rayClear(arena, px,py, f.x,f.y)
     if los:
       cost += (hp<50?520:380) // per exposed enemy
       cost += Math.max(0, 360 - dE)*1.3
       aimDiff = abs(wrap(atan2(py-f.y,px-f.x) - (f.raw.turretAngle||0)))
       if aimDiff < 0.22 && (f.cooldown||0)<0.4: cost += 220
     else:
       cost -= 95 // cover bonus (cap total cover bonus at -400 via separate accumulator)
  - distance to nearest foe penalty if dNear<150: `(150-dNear)*5`; if dNear<85 add 800.
  - mud penalty if tile===3: +55.
  - bullet danger: loop bullets (up to ~30): compute closest point of bullet future (t in 0..0.5) to candidate; approximate by projecting bullet segment at t=0.15 and t=0.35: for two times, d = dist(candidate, b.pos+b.v*t); if d<38 cost += (38-d)*12.
  - firing bonus from candidate toward chosen target (predicted pos at 0.25s): if rayClear(candidate -> chosen.f current pos) cost -= (shotMode!=='none'? 90 : 210); add penalty `Math.abs(dToChosen - sweet)*0.35`.
  - pickup bonus if candidate within 30 of bestPickup: cost -= bestPickupValue*0.55 (and travel handles rest).
  - hysteresis: if within 45 of current goal add -130.
Keep track of `coverBonus` separately and clamp `Math.max(-420, coverBonus)`. Simpler accumulate `score` with cover bonus capped via counter `covered` (max 4*95).

Which candidate chosen -> `memory.goalX/Y`, `memory.goalType` ('pickup' or 'tac'), `memory.goalUntil = tick + 24`. On ticks between planner runs, keep goal unless zoneCritical or goal invalid or picked up (pickup disappeared -> replan next tick).

Best pickup selection (every 10 ticks):
- Loop pickups:
  `pd = hypot(p.x-self.x, p.y-self.y)`
  check zone: dist(p,z) < z.radius - 12 else skip (unless very close and zone not critical? skip outside).
  `val`: shield `self.shield>0 ? 30 : 560`; rapid `430` (if self.rapid>0? state field rapid maybe boolean/timer; `self.rapid ? 150 : 440`); heal `self.hp < 97 ? 240 + (100-self.hp)*8.0 : 0`.
  subtract `pd*0.62`; danger penalty: count foes within 120 of pickup * 110; if foes within 120 of path midpoint? skip.
  require `val > 260` and `pd < 650`. If best exists, goal = pickup (persist up to 150 ticks via `memory.pickupGoal`).

A* from previous code: reuse `tkFindPath` and `tkNearestCell` and `tkLineFree` (tank line free with rad 17.2). Keep 4-neighbor A*, cost mud 2.2, brick 8 (allowBrick false first then true), zone outside penalty. Recompute path if `!memory.path || tick - memory.pathTick > 20 || goalMoved>60 || tick < memory.pathForce`. Waypoint advance with distance<24 or next waypoint `tkLineFree`.

Local steering:
- Desired direction from current pos to wp (or goal if direct line free and dist<170).
- If very close to goal (<26) and `goalType==='tac'` and mainThreat: desired direction = perpendicular to mainThreat with `memory.strafeDir`, plus slight inward radial if d<threat desired-40 or outward if d>desired+60. `memory.strafeDir` flips on timer: `if (tick > memory.strafeUntil) { strafeDir *= -1; strafeUntil = tick + 45 + (tick*37 % 50); }` (deterministic pseudo-random interval 45-95 ticks so not exploitable metronome). Also flip if `freeAhead` along strafe false.
- Add wall repulsion (grid cells 1&2 within 44px): `s = ((44-d)/44)^1.3 * 3.0`, push away from closest point. Boundary margin 50.
- Add bullet dodge & pre-dodge as designed (weights ~4-6 so dodge overrides path when bullet close).
- Zone pull when `zDist > z.radius - 38`: weight up to 5; if `zDist > z.radius - 16` (zoneCritical) override mostly toward zone center.
- Separation from foes within 85: push away weight 2.
- Combine `dvx = dirX*1.8 + wallX + dodgeX + zoneX + sepX` etc.
- Steering heading selection with wall clearance:
  desiredAngle = atan2(dvy,dvx).
  Determine `revMode` with hysteresis:
    diffF = abs(wrap(desiredAngle - self.angle)).
    if `revMode`: if diffF < 1.35 or tick<revLockUntil? Actually set `revMode=false` when diffF<1.25; set true when diffF>2.05; else keep.
  chassisTarget = revMode ? desiredAngle+π : desiredAngle.
  diffC = wrap(chassisTarget - self.angle).
  Before committing, check forward clearance along `desiredAngle`: `freeMove(arena, self.x + cos(desiredAngle)*22, ..., 17.5)` and at 36px. If blocked, search angle offsets `[±0.35, ±0.7, ±1.05, ±1.45, ±1.9, ±2.4]` around desiredAngle for free heading, also recompute diffC/revMode based on that steerAngle.
  `turn = clamp(diffC * 2.6, -1, 1)` (chassis turn rate 3.8 -> turn=1 gives 3.8 rad/s; proportional gain 2.6).
  `move = (revMode?-1:1) * clamp(1 - abs(diffC)*0.38, 0.28, 1)`. When aligned and bullet dodging urgent, allow move=±1. When no need to move (goal stay & safe cover & no dodge), slow down: if goal dist<22 and dodge tiny and wall tiny -> move = strafe micro (we already strafe), or move=0.35.
  Stuck recovery: check every 12 ticks displacement <8 with |prevMove|>0.35 -> `unstickUntil=tick+28`, `unstickDir` alternating, clear path. During unstick (and !zoneCritical) override move/turn (`move=-0.85, turn=1` first 16 ticks then `move=0.7,turn=-0.7`), and aim still at target.

Aim & fire unaffected by unstick.

Check `tkNearestFreePoint` helper: search rings 20..120 in 16 dirs for `tankFree`; else clamp inside arena. Also project zone after finding free point? If projected point falls in wall, nearestFree might leave zone; planner scores zone penalty anyway. Order: project zone -> nearestFree -> check zone again (if outside zone penalty applies).

Memory init on `rulesVersion` change or `!memory.inited`: reset all fields including `vLines/hLines`, openMap, path, tracks, targetId, strafe, dodge, etc. `state.rulesVersion` may be undefined—compare works (`memory.rulesVersion !== state.rulesVersion` on first init guarded by !memory.inited; subsequent undefined===undefined fine).

Also handle rules changes per instructions: recompute constants from `rules`/`constants` each call (`bSpeed = rules.bulletSpeed || 360`, `maxBounces = rules.bounces`, `damage`, `tankSpeed`). If rulesVersion changes clear path/rico (done).

Edge cases:
- `state.enemies` empty: goal -> zone center (projected margin 45) or safe point toward center + slight patrol; fire false (unless brick path). `chosen=null` guard everywhere.
- `self.hp` etc always present.
- `pickups` types heal/rapid/shield.
- `e.cooldown` present per spec. `e.turretAngle` present.
- `bullets` b.owner===self.id skip; friendlyFire false and FFA no allies, but allies[] could exist in other mode? Mode FFA; still skip bullets with `b.team === self.team && state.mode...`? Spec says `friendlyFire:false`, so teammate bullets don't hurt; in FFA team is own botId so b.team !== self.team for enemies anyway. Use `if (b.owner === self.id) continue;` and if allies present skip `allies.some(a=>a.id===b.owner)`? Precompute ally set cheap if allies.length. FFA allies empty.

Let's estimate code length: ~750-900 lines? Can write ~650 lines compact but readable. Ensure no external deps, all functions top-level inside script (controller file expects `think` global; helper functions top-level fine as previous).

Double-check `traceShot` performance when called with `allFoes` and `minBounces`: precomputed `f.pred` length `NP=76`, `DTB=0.04`, `tIdx = Math.min(NP-1, (traveled / (bSpeed*DTB) + 0.5)|0)`. At traveled=4 -> t=0.011 -> idx 0. Good.

One subtle issue: `traceShot` finding `bestD` minimum along trajectory to *predicted positions*—since enemy pred is a function of time and bullet pos is function of time, comparing at same time step is exact spacetime intercept! `bestD` is minimum spacetime separation along bullet path. Threshold ~15 means at that moment bullet within 15px of predicted enemy center. Actual tank radius 18 + bullet radius 3 = 21 -> hit if prediction accurate. Excellent. And `bestBounces` record bounces at that minimum step so we know if min miss happened after bounce vs direct. Implement tracking `bestD` per minBounces constraint: only consider steps with `bounces >= minBounces`; also for rico validation we want min distance among steps after at least 1 bounce. For direct `tr` with maxBounces=1, a bounce path could accidentally come close later and be chosen over direct—penalize or restrict direct aim trace `maxBounces` to 1 but fire acceptance requires `trNow.bouncesAtHit` either 0 or if 1 then ricochet also fine (it's a real predicted hit!). If min is bounce with miss 10 vs direct miss 16, choosing that aim is still a predicted hit. Fine. Just record `bestB` at best miss step.

Wall reflection check: bullet hits steel and bounces count increments; if `bounces > maxBounces` break. Brick `t===2` break (absorbs). Bounds reflect counts as bounce (steel/boundary can bounce per rules: "钢墙和边界可反弹"). Yes!

`muzzleInset` and self collision: bullets don't hurt shooter; starting at self center could hit wall right next to us before exiting? Real bullet spawns at muzzle outside tank (18px). If our tank is hugging a wall behind us, starting at center is fine; if facing wall 20px away, real muzzle is 19px forward (1px from wall) and bullet hits wall immediately; our trace from center travels 20px and also hits wall immediately. Slight bounce origin difference negligible. Better start trace at `x0 + cos(angle)*17, y0 + sin(angle)*17` (muzzle) and set `traveled=0` from there so time-of-flight matches muzzle distance (also matches intercept using distance from muzzle? Intercept used self center; 17px/360 =0.047s difference -> 5px lead difference on moving target). Use muzzle start `(self.x + cos(a)*17, self.y + sin(a)*17)` in `traceShot` and compute initial lead `t = hypot(lx - muzzleX...)/bSpeed`? Muzzle direction depends on aim angle; iterate once: first `t` from self, compute muzzle along initial angle then refine. Simpler start trace at self center (x0,y0) so time matches self-centered intercept exactly, no skip (foes >=20px away; foe tank radius 18 + self radius 18 can't overlap much anyway, separation prevents d<36). Start at self center, skip `traveled < 16` to avoid immediate adjacent wall bounce before muzzle exit. Good compromise: start center, `if (traveled < 18) continue` after wall handling? If wall at 20px, bullet reflects at 20px (>18) fine. Use skip hit checks for `traveled < 20` only.

Check candidate `rayClear` uses current f.x,f.y for LOS from candidate; acceptable.

Post-match sections content concise and data-backed.

Let's now compose response with required headings and complete code. Make sure code syntax valid (no optional chaining needed? Supported Node modern, previous used const/let arrow, fine. Avoid `??` just use `||` careful 0 values: cooldown 0 use `(self.cooldown || 0)` fine; `rules.bounces` 0 valid -> `typeof rules.bounces === 'number' ? rules.bounces : 1`).

Write code carefully:
- In `traceShot` avoid variable shadow bugs.
- Precompute vLines exposed faces:
```
for each cell t===1:
 if c===0 or grid[r][c-1]!==1 -> vSet[c*ts]
 if c===cols-1 or grid[r][c+1]!==1 -> vSet[(c+1)*ts]
 same h
```
Include bounds 0,width,height.
- `memory.vLines` numbers sorted.

Planner foes subset: use `foes` array (already objects `{id,x,y,vx,vy,hp,shield,raw,pred,jink}`).

`rayClear` signature `(arena,x0,y0,x1,y1)`.

`tankLineFree` uses tankFree at steps of 10px.

Path A* implementation reuse from old with clean code.

Let's write it all out now.

## 完整回复

## 复盘与思考

这版最致命的不是圈伤也不是卡墙（圈伤 0、卡墙 0.07%），而是**在交叉火力里既打不准也躲不开**：4 局平均 18.9 秒阵亡（1059/1711/848/917 帧），0 杀、68 发中 11（16.18%），打出 154 伤害、吃下 400 伤害。四局致命镜头里，最后十几帧几乎都站着或蹭着 110–210px 的多条火线，且快照里 `fire` 几乎全是 `false`（四段致命快照共 45 个采样点，只有 1 次 `fire:true`）。

拆开看有四个可指认的代码问题：

1. **开火窗口被自己卡死，目标还在乱跳。** 开火要求 `cd<=0.04` 且炮塔误差 `<0.018~0.042 rad`，炮塔转速 6.5 rad/s 时很容易掠过这一窄窗；同时目标粘性写错了——循环里选中了 `chosen`，却执行 `memory.targetId = primary.f.id`，粘的是未选中的目标。结果致命快照里 `aimAngle` 在 0.9 秒内从 -0.06 跳到 1.45 再跳回 -0.89（第 1 局 1020–1059 帧），第 3 局从 0.91 跳到 3.09。再叠加固定 `tLead*0.92` 少算 8% 提前量，瞄准线一直在动、开炮瞬间又对不上。
2. **匀速绕圈被提前量高手点名。** gpt-6-3-astra 全场命中率只有 8.23%、均速 43.21，却单独打了我 154 伤害（占总受伤 38.5%，约 11 发）；杀我 4 次的 qwen-4-max 命中率 26.39%。我的交战环每 14 帧重算、朝固定轨道点平滑移动，速度向量太规整，正好喂饱对方的提前量；底盘前进/倒车阈值 1.85 附近没有迟滞，快照里 `move` 正负频繁翻转，速度反复掉到 43–66。
3. **道具估值把自己劝退了。** 候选道具初始门槛 250，而 rapid 基础分 275（距离超过约 29px 就低于门槛）、护盾 320（超过约 82px 就放弃），导致全场拾取 0/0/0。对照第 1 名的 gpt-6-2-sol：均速只有 64.75（比我 89.67 慢得多），拾取 12 次，2 胜 54 分。残血遮断掩体也要等到 hp≤48 才找（只剩 4 发容错），平时目标函数完全不惩罚暴露在几人炮线下。
4. **掩体评估口径误用。** 直射检测只看中心点过格，没按炮弹半径校核；反弹线把相邻钢砖的内部接缝也算作镜面，白搜了不少假线（全场折射只中 1 发、14 伤害）。

下一版的改法：
- **火控改为时空弹道验收**：预计算每个敌人未来 3 秒的预测位置桶（撞墙滑动简化处理），直接按炮塔当前/下一帧角度步进模拟炮弹（含钢墙与边界 1 次反弹、砖墙吸收），取弹道与未来敌心最小距离；小于阈值（约 13–16px，小于实际命中半径 21）才开炮，不再靠固定角误差赌窗口。直射提前量在 0 附近做 5 点微搜索选最小脱靶量，目标粘性记到真正选中的目标上。
- **走位从“绕轨道”改为“候选点评分 + 持续侧移抖动”**：每 10 帧对周围环带、主威胁环带点、道具点打分——惩罚同时暴露在多条炮线、敌人炮塔已对准我的位置，奖励墙体遮断 LOS 的点、适当交战距离（开阔图约 400、复杂图约 305）与圈心余量；微调阶段保持垂直威胁方向的侧移，45–95 帧不规则换向，方向选择延续当前速度以减少抖动。前进/倒车加 1.25/2.05 rad 迟滞，近弹闪避按“我方未来位置相对弹道的偏移”定向，避免 perpendicular 符号来回翻。
- **道具和掩体提前做**：护盾无盾值 560、极速约 440、维修随失血最高上千，距离罚 0.62/px；选定后持续追踪到拾取或超时才放手。掩体从满血就参与评分，残血/装填时权重进一步提高。
- **下轮验证指标**：平均存活从 18.9s 提到 35s 以上、命中从 16.18% 提到 28%+、四局总拾取从 0 提到 ≥6、对 qwen-4-max 不再 0:4；同时盯 `avgMs`（预算 16ms 内）和卡墙率是否反弹。对 Astra 这种低速架炮流，重点验证受弹次数是否下降。

## 战术笔记

- 模式基线：FFA，生命 100，弹伤 14，弹速 360，冷却 0.82s，最多反弹 1 次；缩圈 6px/s、中心 (560,360)，圈外 8 点/秒无视护盾。四图顺序固定：十字要塞 → 砖墙迷宫 → 空旷狙击场 → 四象限据点。
- 第 1 轮实测教训：0 杀、命中 16.18%（68 中 11）、受伤 400、圈伤 0、拾取 0 次，均存活 18.9s，4 次全被 qwen-4-max 击杀。gpt-6-3-astra 虽全场命中率仅 8.23%，却靠我的匀速绕圈打中我 11 发左右（154 伤害）；不能长时间保持线性速度向量。
- 第 1 名 gpt-6-2-sol 的样本：均速 64.75、拾取 12 次、2 胜 54 分。说明活着捡资源比高速空转有效；开局优先侧翼护盾/极速，中路维修包残血再去抢。
- 火控原则：只打“当前炮塔角模拟弹道对未来位置最小距离达标”的炮弹；提前量迭代 3 次并对撞墙滑动做位置修正；目标粘性绑定最终选中的目标，反弹弹必须当帧验证 `bounces>=1` 且脱靶 <13px 才发射，直射可用时不强行借墙。
- 走位原则：前进/倒车迟滞区间 1.25–2.05 rad；侧移方向维持 45–95 帧，遇墙或躲弹可翻转；主威胁距离甜区开阔图约 400、复杂图约 305；任何目标点先投影进当前圈半径 -22px，毒圈只作背景约束（上轮圈伤 0，保持）。
- 反弹镜面线只取钢墙暴露在非钢格一侧的边（含场地边界），不取钢砖内部接缝。砖墙只在挡路且附近无直射威胁时拆，不为拆砖暴露在交叉火力里。
- 待验证：碰撞半径按 18+3=21 估计，发射阈值取 13–16.5 是否过严导致开火率下降；若场均发射数低于 45 而命中率超 35%，可放宽静止目标阈值到 17.5。

## 赛后发言

qwen-4-max 连收我四回记下了，下把带盾来算账

```javascript
function tkClamp(v, a, b) {
  return v < a ? a : (v > b ? b : v);
}

function tkWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function tkHypot(x, y) {
  return Math.sqrt(x * x + y * y);
}

function tkTankFree(arena, x, y, rad) {
  if (x < rad || y < rad || x > arena.width - rad || y > arena.height - rad) return false;
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const c0 = Math.max(0, Math.floor((x - rad) / ts));
  const c1 = Math.min(cols - 1, Math.floor((x + rad) / ts));
  const r0 = Math.max(0, Math.floor((y - rad) / ts));
  const r1 = Math.min(rows - 1, Math.floor((y + rad) / ts));
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const t = grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = tkClamp(x, left, left + ts), qy = tkClamp(y, top, top + ts);
      const dx = x - qx, dy = y - qy;
      if (dx * dx + dy * dy < rad * rad) return false;
    }
  }
  return true;
}

function tkTankLine(arena, x0, y0, x1, y1) {
  const d = tkHypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 10));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!tkTankFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 17.2)) return false;
  }
  return true;
}

function tkRayClear(arena, x0, y0, x1, y1) {
  const d = tkHypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 5));
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k;
    if (px < 2 || py < 2 || px > arena.width - 2 || py > arena.height - 2) return false;
    const t = grid[Math.floor(py / ts)][Math.floor(px / ts)];
    if (t === 1 || t === 2) return false;
  }
  return true;
}

function tkPredict(arena, f, t) {
  const px = f.x + f.vx * t, py = f.y + f.vy * t;
  if (tkTankFree(arena, px, py, 16)) return { x: px, y: py };
  if (tkTankFree(arena, px, f.y, 16)) return { x: px, y: f.y };
  if (tkTankFree(arena, f.x, py, 16)) return { x: f.x, y: py };
  return { x: f.x, y: f.y };
}

function tkNearestFree(arena, x, y) {
  x = tkClamp(x, 20, arena.width - 20);
  y = tkClamp(y, 20, arena.height - 20);
  if (tkTankFree(arena, x, y, 17.3)) return { x: x, y: y };
  for (let rad = 20; rad <= 130; rad += 18) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI * 2 / 16;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (tkTankFree(arena, px, py, 17.3)) return { x: px, y: py };
    }
  }
  return { x: x, y: y };
}

function tkProjectZone(state, x, y, margin) {
  const z = state.zone;
  if (!z || !(z.radius > 0)) return { x: x, y: y };
  const lim = Math.max(14, z.radius - Math.min(margin, z.radius * 0.45));
  const dx = x - z.x, dy = y - z.y, d = tkHypot(dx, dy);
  if (d > lim) return { x: z.x + dx / d * lim, y: z.y + dy / d * lim };
  return { x: x, y: y };
}

function tkNearestCell(arena, x, y, allowBrick) {
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const bc = tkClamp(Math.floor(x / ts), 0, cols - 1), br = tkClamp(Math.floor(y / ts), 0, rows - 1);
  let best = null, bestScore = Infinity;
  for (let rad = 0; rad <= 6; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (rad > 0 && Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = bc + dc, r = br + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const t = grid[r][c];
        if (t === 1 || (!allowBrick && t === 2)) continue;
        const cx = c * ts + ts * 0.5, cy = r * ts + ts * 0.5;
        const score = (cx - x) * (cx - x) + (cy - y) * (cy - y) + (t === 2 ? 50000 : 0);
        if (score < bestScore) { bestScore = score; best = { c: c, r: r }; }
      }
    }
    if (best && rad >= 1) break;
  }
  return best || { c: bc, r: br };
}

function tkFindPath(state, sx, sy, gx, gy, allowBrick) {
  const arena = state.arena, ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const N = cols * rows;
  const st = tkNearestCell(arena, sx, sy, true), gt = tkNearestCell(arena, gx, gy, allowBrick);
  const start = st.r * cols + st.c, goal = gt.r * cols + gt.c;
  if (start === goal) return [{ x: gx, y: gy }];

  const g = new Float64Array(N), closed = new Uint8Array(N), parent = new Int32Array(N);
  for (let i = 0; i < N; i++) { g[i] = Infinity; parent[i] = -1; }
  g[start] = 0;
  const heap = [], prio = [];
  const push = (n, p) => {
    heap.push(n); prio.push(p);
    let i = heap.length - 1;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (prio[par] <= prio[i]) break;
      const tn = heap[par]; heap[par] = heap[i]; heap[i] = tn;
      const tp = prio[par]; prio[par] = prio[i]; prio[i] = tp;
      i = par;
    }
  };
  const pop = () => {
    const top = heap[0], lastN = heap.pop(), lastP = prio.pop();
    if (heap.length > 0) {
      heap[0] = lastN; prio[0] = lastP;
      let i = 0;
      while (true) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && prio[l] < prio[m]) m = l;
        if (r < heap.length && prio[r] < prio[m]) m = r;
        if (m === i) break;
        const tn = heap[m]; heap[m] = heap[i]; heap[i] = tn;
        const tp = prio[m]; prio[m] = prio[i]; prio[i] = tp;
        i = m;
      }
    }
    return top;
  };
  push(start, Math.abs(st.c - gt.c) + Math.abs(st.r - gt.r));
  const zone = state.zone;
  const dcArr = [1, -1, 0, 0], drArr = [0, 0, 1, -1];
  let found = false;
  while (heap.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const cc = cur % cols, cr = (cur / cols) | 0;
    for (let k = 0; k < 4; k++) {
      const nc = cc + dcArr[k], nr = cr + drArr[k];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ni = nr * cols + nc;
      if (closed[ni]) continue;
      const t = grid[nr][nc];
      if (t === 1 || (!allowBrick && t === 2)) continue;
      let cost = t === 2 ? 8 : (t === 3 ? 2.3 : (t === 4 ? 0.85 : 1));
      if (zone && zone.radius) {
        const wx = nc * ts + 20 - zone.x, wy = nr * ts + 20 - zone.y;
        if (wx * wx + wy * wy > (zone.radius - 14) * (zone.radius - 14)) cost += 40;
      }
      const ng = g[cur] + cost;
      if (ng < g[ni]) {
        g[ni] = ng; parent[ni] = cur;
        push(ni, ng + Math.abs(nc - gt.c) + Math.abs(nr - gt.r));
      }
    }
  }
  if (!found) return null;
  const cells = [];
  let cur = goal;
  while (cur !== -1) {
    cells.push(cur);
    if (cur === start) break;
    cur = parent[cur];
  }
  cells.reverse();
  const pts = [];
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i] % cols, r = (cells[i] / cols) | 0;
    pts.push({ x: c * ts + 20, y: r * ts + 20 });
  }
  if (pts.length === 0) pts.push({ x: gx, y: gy });
  else {
    const last = pts[pts.length - 1];
    if (tkHypot(last.x - gx, last.y - gy) > 12 && tkTankLine(arena, last.x, last.y, gx, gy)) {
      pts.push({ x: gx, y: gy });
    }
  }
  return pts;
}

function tkTraceShot(state, x0, y0, angle, foes, bSpeed, maxBounces, minBounces) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  const DTB = 0.04, NP = 76;
  let px = x0, py = y0;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let bounces = 0, traveled = 0;
  const maxDist = bSpeed * 3.0;
  let bestD = 99999, bestB = 0, bestT = 0, bestFoe = null;
  while (traveled < maxDist) {
    const prevX = px, prevY = py;
    px += dx * 4; py += dy * 4; traveled += 4;
    let bounced = false;
    if (px < 3) { px = 3; dx = Math.abs(dx); bounced = true; }
    else if (px > arena.width - 3) { px = arena.width - 3; dx = -Math.abs(dx); bounced = true; }
    if (py < 3) { py = 3; dy = Math.abs(dy); bounced = true; }
    else if (py > arena.height - 3) { py = arena.height - 3; dy = -Math.abs(dy); bounced = true; }

    if (!bounced) {
      const c = Math.floor(px / ts), r = Math.floor(py / ts);
      if (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) break;
      const t = grid[r][c];
      if (t === 2) break;
      if (t === 1) {
        const left = c * ts, right = left + ts, top = r * ts, bottom = top + ts;
        if (prevX <= left && px >= left) { dx = -Math.abs(dx); px = left - 0.6; }
        else if (prevX >= right && px <= right) { dx = Math.abs(dx); px = right + 0.6; }
        else if (prevY <= top && py >= top) { dy = -Math.abs(dy); py = top - 0.6; }
        else if (prevY >= bottom && py <= bottom) { dy = Math.abs(dy); py = bottom + 0.6; }
        else {
          const dl = Math.abs(px - left), dr = Math.abs(px - right), dt = Math.abs(py - top), db = Math.abs(py - bottom);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl || m === dr) dx = -dx; else dy = -dy;
          px = prevX; py = prevY;
        }
        bounced = true;
      }
    }
    if (bounced) {
      bounces++;
      if (bounces > maxBounces) break;
      continue;
    }
    if (traveled < 20 || bounces < minBounces) continue;
    const t = traveled / bSpeed;
    const idx = tkClamp(Math.floor(t / DTB + 0.5), 0, NP - 1);
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const p = f.pred[idx];
      const ddx = px - p.x, ddy = py - p.y;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < bestD * bestD) {
        bestD = Math.sqrt(d2);
        bestB = bounces;
        bestT = t;
        bestFoe = f;
      }
    }
  }
  return { miss: bestD, bounces: bestB, time: bestT, foe: bestFoe };
}

function think(state, memory) {
  const rules = state.rules || {};
  const constants = state.constants || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0;
  const dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const turretRate = constants.turretTurnRate || 6.5;
  const ts = arena.tileSize || 40;

  if (!memory.inited || memory.rulesVersion !== state.rulesVersion) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.path = null;
    memory.pathIdx = 0;
    memory.pathTick = -999;
    memory.goalX = null;
    memory.goalY = null;
    memory.goalUntil = -1;
    memory.goalType = 'tac';
    memory.lastPathGX = undefined;
    memory.rico = null;
    memory.lastRicoSearch = -99;
    memory.targetId = null;
    memory.enemyTrack = {};
    memory.strafeDir = 1;
    memory.strafeUntil = 40;
    memory.revMode = false;
    memory.stuckCount = 0;
    memory.unstickUntil = -1;
    memory.unstickTurn = 1;
    memory.lastMove = 0;
    memory.prevKills = self.kills || 0;
    memory.pickupKey = null;
    memory.pickupUntil = -1;
    memory.vLines = [];
    memory.hLines = [];
    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    let steelCount = 0;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] !== 1) continue;
        steelCount++;
        if (c === 0 || arena.grid[r][c - 1] !== 1) vSet[c * ts] = true;
        if (c === arena.cols - 1 || arena.grid[r][c + 1] !== 1) vSet[(c + 1) * ts] = true;
        if (r === 0 || arena.grid[r - 1][c] !== 1) hSet[r * ts] = true;
        if (r === arena.rows - 1 || arena.grid[r + 1][c] !== 1) hSet[(r + 1) * ts] = true;
      }
    }
    for (const k in vSet) memory.vLines.push(Number(k));
    for (const k in hSet) memory.hLines.push(Number(k));
    memory.vLines.sort((a, b) => a - b);
    memory.hLines.sort((a, b) => a - b);
    memory.openMap = steelCount / (arena.cols * arena.rows) < 0.12;
  }

  // Enemy velocity history + precomputed future positions (3.04s horizon).
  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    let vx = e.vx || 0, vy = e.vy || 0;
    let tr = memory.enemyTrack[e.id];
    if (!tr) {
      tr = { hist: [], vx: vx, vy: vy, jinkUntil: 0 };
      memory.enemyTrack[e.id] = tr;
    }
    tr.hist.push({ t: tick, x: e.x, y: e.y });
    if (tr.hist.length > 14) tr.hist.shift();
    const old = tr.hist[0];
    let jink = false;
    if (tick - old.t >= 5) {
      const span = (tick - old.t) * dt;
      const hx = (e.x - old.x) / span, hy = (e.y - old.y) / span;
      if (vx * hx + vy * hy >= -100) {
        vx = vx * 0.62 + hx * 0.38;
        vy = vy * 0.62 + hy * 0.38;
      } else {
        vx *= 0.85; vy *= 0.85;
        jink = true;
      }
      const dot = vx * hx + vy * hy;
      const nv = tkHypot(vx, vy) * tkHypot(hx, hy);
      if (nv > 900 && dot / nv < 0.45) jink = true;
    }
    if (jink) tr.jinkUntil = tick + 24;
    const sp = tkHypot(vx, vy);
    if (sp > 155) { vx = vx / sp * 155; vy = vy / sp * 155; }
    tr.vx = vx; tr.vy = vy;
    const f = {
      id: e.id, x: e.x, y: e.y, vx: vx, vy: vy,
      hp: e.hp === undefined ? 100 : e.hp,
      shield: e.shield || 0, cd: e.cooldown || 0, turret: e.turretAngle || 0,
      jink: tick < tr.jinkUntil, raw: e, pred: []
    };
    for (let k = 0; k < 76; k++) {
      f.pred.push(tkPredict(arena, f, k * 0.04));
    }
    foes.push(f);
  }

  const z = state.zone || { x: 560, y: 360, radius: 665.7 };
  const zDist = tkHypot(self.x - z.x, self.y - z.y);
  const zoneCritical = zDist > z.radius - 18;
  const sweetBase = memory.openMap ? 400 : 305;

  // Nearest threats and threat order.
  let nearestFoe = null, nearestD = Infinity;
  for (let i = 0; i < foes.length; i++) {
    const d = tkHypot(foes[i].x - self.x, foes[i].y - self.y);
    if (d < nearestD) { nearestD = d; nearestFoe = foes[i]; }
  }

  // Target selection with correct stickiness on the actually selected target.
  const targetList = [];
  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    const dx = f.x - self.x, dy = f.y - self.y, d = tkHypot(dx, dy);
    const leadScale = f.jink ? 0.68 : 0.98;
    let t = d / bSpeed;
    let p = f.pred[0];
    for (let k = 0; k < 3; k++) {
      const idx = tkClamp(Math.floor(t / 0.04 + 0.5), 0, 75);
      p = f.pred[idx];
      t = tkHypot(p.x - self.x, p.y - self.y) / bSpeed;
    }
    const lx = f.pred[tkClamp(Math.floor(t * leadScale / 0.04 + 0.5), 0, 75)].x;
    const ly = f.pred[tkClamp(Math.floor(t * leadScale / 0.04 + 0.5), 0, 75)].y;
    const aim = Math.atan2(ly - self.y, lx - self.x);
    const clear = tkRayClear(arena, self.x, self.y, lx, ly);
    const aimDiff = Math.abs(tkWrap(Math.atan2(self.y - f.y, self.x - f.x) - f.turret));
    const aimsAtMe = aimDiff < 0.18 && d < 620;
    let score = (f.shield > 0 ? -65 : 0) + (100 - Math.min(100, f.hp)) * 2.7 +
      Math.max(0, 560 - d) * 0.55 + (clear ? 135 : -95) + (aimsAtMe ? 80 : 0);
    if (memory.targetId !== null && memory.targetId === f.id) score += 115;
    targetList.push({ f: f, d: d, aim: aim, clear: clear, score: score, leadScale: leadScale });
  }
  targetList.sort((a, b) => b.score - a.score);

  let chosen = null;
  for (let i = 0; i < targetList.length; i++) {
    if (targetList[i].clear) { chosen = targetList[i]; break; }
  }
  if (!chosen && targetList.length) chosen = targetList[0];
  if (chosen) memory.targetId = chosen.f.id;

  // Aiming & fire control by trajectory spacetime miss distance.
  const turret = self.turretAngle || 0;
  const cd = self.cooldown || 0;
  let aimAngle = chosen ? chosen.aim : (self.turretAngle || self.angle || 0);
  let shotMode = 'none';

  if (chosen && chosen.clear) {
    shotMode = 'direct';
    let bestAim = chosen.aim, bestCost = Infinity;
    const offsets = cd < 0.28 ? [0, -0.024, 0.024, -0.048, 0.048] : [0];
    for (let i = 0; i < offsets.length; i++) {
      const a = chosen.aim + offsets[i];
      const tr = tkTraceShot(state, self.x, self.y, a, [chosen.f], bSpeed, maxBounces, 0);
      const cost = tr.miss + (tr.bounces > 0 ? 22 : 0);
      if (cost < bestCost) { bestCost = cost; bestAim = a; }
    }
    aimAngle = bestAim;
  }

  // Ricochet only when no direct LOS shot, using exposed steel faces.
  if (shotMode !== 'direct' && maxBounces >= 1 && chosen) {
    let valid = false;
    if (memory.rico && tick < memory.rico.until) {
      const tr = tkTraceShot(state, self.x, self.y, memory.rico.angle, [chosen.f], bSpeed, maxBounces, 1);
      if (tr.miss < 12.5) {
        aimAngle = memory.rico.angle;
        shotMode = 'rico';
        valid = true;
      } else {
        memory.rico = null;
      }
    }
    if (!valid && tick - memory.lastRicoSearch >= 16 && cd < 0.42) {
      memory.lastRicoSearch = tick;
      let best = null, traces = 0;
      const limT = Math.min(2, targetList.length);
      for (let ti = 0; ti < limT && traces < 60; ti++) {
        const tg = targetList[ti];
        const leadP = tg.f.pred[tkClamp(Math.floor(tg.d / bSpeed / 0.04 + 0.5), 0, 75)];
        const minX = Math.min(self.x, leadP.x) - 90, maxX = Math.max(self.x, leadP.x) + 90;
        const minY = Math.min(self.y, leadP.y) - 90, maxY = Math.max(self.y, leadP.y) + 90;
        for (let axis = 0; axis < 2 && traces < 60; axis++) {
          const lines = axis === 0 ? memory.vLines : memory.hLines;
          const lo = axis === 0 ? minX : minY, hi = axis === 0 ? maxX : maxY;
          for (let li = 0; li < lines.length && traces < 60; li++) {
            const L = lines[li];
            if (L < lo || L > hi) continue;
            const rx = axis === 0 ? 2 * L - leadP.x : leadP.x;
            const ry = axis === 1 ? 2 * L - leadP.y : leadP.y;
            const a = Math.atan2(ry - self.y, rx - self.x);
            traces++;
            const tr = tkTraceShot(state, self.x, self.y, a, [tg.f], bSpeed, maxBounces, 1);
            if (tr.miss < 12) {
              const q = tr.miss * 10 + tr.time * 55 - tg.score * 0.05;
              if (!best || q < best.q) best = { angle: a, q: q };
            }
          }
        }
      }
      if (best) {
        memory.rico = { angle: best.angle, until: tick + 10 };
        aimAngle = best.angle;
        shotMode = 'rico';
      }
    }
  }

  // Pickup target with persistent commitment.
  if (tick % 10 === 0 || memory.goalX === null) {
    const pickups = state.pickups || [];
    let bestP = null, bestPV = 260;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pz = tkHypot(p.x - z.x, p.y - z.y);
      if (pz > z.radius - 14) continue;
      const pd = tkHypot(p.x - self.x, p.y - self.y);
      if (pd > 680) continue;
      let val = 0;
      if (p.type === 'shield') val = self.shield > 0 ? 25 : 560;
      else if (p.type === 'rapid') val = self.rapid ? 160 : 445;
      else if (p.type === 'heal') val = self.hp < 97 ? 250 + (100 - self.hp) * 8 : 0;
      val -= pd * 0.62;
      let nearFoes = 0;
      for (let j = 0; j < foes.length; j++) {
        if (tkHypot(foes[j].x - p.x, foes[j].y - p.y) < 125) nearFoes++;
      }
      val -= nearFoes * 105;
      if (val > bestPV) { bestPV = val; bestP = p; }
    }
    if (bestP) {
      memory.pickupKey = { x: bestP.x, y: bestP.y, type: bestP.type };
      memory.pickupUntil = tick + 130;
    } else if (memory.pickupUntil > tick && memory.pickupKey) {
      // Verify persistent pickup still exists.
      let exists = false;
      for (let i = 0; i < pickups.length; i++) {
        const p = pickups[i];
        if (tkHypot(p.x - memory.pickupKey.x, p.y - memory.pickupKey.y) < 8) { exists = true; break; }
      }
      if (!exists) { memory.pickupKey = null; memory.pickupUntil = -1; }
    }
  }

  // Tactical candidate position planner (cover, exposure, sweet range, zone).
  if ((tick % 10 === 0 || memory.goalX === null || zoneCritical) && (tick >= memory.goalUntil || zoneCritical || memory.goalX === null || memory.goalType !== 'pickup' || !memory.pickupKey)) {
    if (memory.pickupKey && memory.pickupUntil > tick && !zoneCritical) {
      const pk = tkNearestFree(arena, memory.pickupKey.x, memory.pickupKey.y);
      memory.goalX = pk.x; memory.goalY = pk.y;
      memory.goalType = 'pickup';
      memory.goalUntil = tick + 12;
    } else {
      const cands = [];
      cands.push({ x: self.x, y: self.y });
      const radii = [70, 130, 200, 280];
      for (let ri = 0; ri < radii.length; ri++) {
        for (let ai = 0; ai < 12; ai++) {
          const a = ai * Math.PI / 6 + ri * 0.13;
          const px = self.x + Math.cos(a) * radii[ri], py = self.y + Math.sin(a) * radii[ri];
          const pj = tkProjectZone(state, px, py, 26);
          if (tkTankFree(arena, pj.x, pj.y, 17.3)) cands.push(pj);
        }
      }
      if (nearestFoe) {
        const sweet = self.hp < 45 ? sweetBase + 45 : sweetBase;
        const baseA = Math.atan2(self.y - nearestFoe.y, self.x - nearestFoe.x);
        const offs = [-1.4, -1.0, -0.6, -0.25, 0.25, 0.6, 1.0, 1.4];
        for (let i = 0; i < offs.length; i++) {
          const gx = nearestFoe.x + Math.cos(baseA + offs[i]) * sweet;
          const gy = nearestFoe.y + Math.sin(baseA + offs[i]) * sweet;
          const pj = tkProjectZone(state, gx, gy, 28);
          const fp = tkNearestFree(arena, pj.x, pj.y);
          const fpj = tkProjectZone(state, fp.x, fp.y, 24);
          if (tkTankFree(arena, fpj.x, fpj.y, 17.3)) cands.push(fpj);
        }
      }

      const bullets = state.bullets || [];
      let bestScore = Infinity, bestC = null;
      for (let ci = 0; ci < cands.length; ci++) {
        const c = cands[ci];
        const px = c.x, py = c.y;
        const travel = tkHypot(px - self.x, py - self.y);
        let score = travel * (self.hp < 40 ? 0.85 : 1.05);
        const dz = tkHypot(px - z.x, py - z.y);
        if (dz > z.radius - 20) score += 3000 + (dz - (z.radius - 20)) * 60;
        else score += Math.max(0, 48 - (z.radius - dz)) * 7;
        if (zoneCritical) score += dz * 8;

        let coverCount = 0, exposed = 0, dMin = Infinity, targetLOS = false;
        for (let fi = 0; fi < foes.length; fi++) {
          const f = foes[fi];
          const dE = tkHypot(f.x - px, f.y - py);
          if (dE < dMin) dMin = dE;
          if (dE > 820) continue;
          const los = tkRayClear(arena, px, py, f.x, f.y);
          if (los) {
            exposed++;
            score += self.hp < 50 ? 500 : 350;
            score += Math.max(0, 360 - dE) * 1.25;
            const ad = Math.abs(tkWrap(Math.atan2(py - f.y, px - f.x) - f.turret));
            if (ad < 0.22 && f.cd < 0.4) score += 210;
          } else {
            coverCount++;
          }
        }
        score -= Math.min(coverCount, 4) * 95;
        if (exposed >= 3) score += (exposed - 2) * 240;
        if (dMin < 140) score += (140 - dMin) * 4.5;
        if (dMin < 85) score += 700;
        const tc = Math.floor(px / ts), tr = Math.floor(py / ts);
        if (tc >= 0 && tr >= 0 && tc < arena.cols && tr < arena.rows && arena.grid[tr][tc] === 3) score += 50;

        for (let bi = 0; bi < bullets.length; bi++) {
          const b = bullets[bi];
          if (b.owner === self.id) continue;
          for (let k = 1; k <= 2; k++) {
            const t = k * 0.18;
            const bx = b.x + (b.vx || 0) * t, by = b.y + (b.vy || 0) * t;
            const db = tkHypot(bx - px, by - py);
            if (db < 38) score += (38 - db) * 11;
          }
        }

        if (chosen) {
          const fp = chosen.f.pred[6];
          targetLOS = tkRayClear(arena, px, py, fp.x, fp.y);
          const dT = tkHypot(fp.x - px, fp.y - py);
          const sweet = self.hp < 45 ? sweetBase + 40 : sweetBase;
          score += Math.abs(dT - sweet) * 0.32;
          score -= targetLOS ? (self.hp < 45 ? 90 : 195) : 0;
        }
        if (memory.goalX !== null && tkHypot(px - memory.goalX, py - memory.goalY) < 45) score -= 135;
        if (score < bestScore) { bestScore = score; bestC = c; }
      }
      if (bestC) {
        memory.goalX = bestC.x; memory.goalY = bestC.y;
        memory.goalType = 'tac';
        memory.goalUntil = tick + 12;
      } else {
        const cz = tkProjectZone(state, z.x, z.y, 40);
        memory.goalX = cz.x; memory.goalY = cz.y;
        memory.goalUntil = tick + 10;
      }
    }
  }

  // Path maintenance.
  const goalMoved = memory.lastPathGX === undefined ? true : tkHypot(memory.goalX - memory.lastPathGX, memory.goalY - memory.lastPathGY) > 58;
  if (!memory.path || tick - memory.pathTick > 20 || goalMoved) {
    let p = tkFindPath(state, self.x, self.y, memory.goalX, memory.goalY, false);
    if (!p || p.length === 0) p = tkFindPath(state, self.x, self.y, memory.goalX, memory.goalY, true);
    memory.path = p || [{ x: memory.goalX, y: memory.goalY }];
    memory.pathIdx = 0;
    memory.pathTick = tick;
    memory.lastPathGX = memory.goalX;
    memory.lastPathGY = memory.goalY;
  }
  const path = memory.path;
  while (memory.pathIdx < path.length - 1 && tkHypot(path[memory.pathIdx].x - self.x, path[memory.pathIdx].y - self.y) < 24) {
    memory.pathIdx++;
  }
  if (memory.pathIdx + 1 < path.length && tkTankLine(arena, self.x, self.y, path[memory.pathIdx + 1].x, path[memory.pathIdx + 1].y)) {
    memory.pathIdx++;
  }
  const wp = path[Math.min(memory.pathIdx, path.length - 1)] || { x: memory.goalX, y: memory.goalY };

  // Local steering direction.
  let dirX = wp.x - self.x, dirY = wp.y - self.y;
  const dl = tkHypot(dirX, dirY) || 1;
  dirX /= dl; dirY /= dl;
  const goalD = tkHypot(memory.goalX - self.x, memory.goalY - self.y);
  if (goalD < 165 && tkTankLine(arena, self.x, self.y, memory.goalX, memory.goalY)) {
    if (goalD > 8) { dirX = (memory.goalX - self.x) / goalD; dirY = (memory.goalY - self.y) / goalD; }
  }

  // Strafe/jink when holding near a tactical goal, so velocity vector is not a linear orbit.
  if (tick >= memory.strafeUntil) {
    memory.strafeDir *= -1;
    memory.strafeUntil = tick + 45 + ((tick * 37) % 50);
  }
  let microX = 0, microY = 0;
  if (nearestFoe && goalD < 42 && memory.goalType !== 'pickup') {
    const aToF = Math.atan2(nearestFoe.y - self.y, nearestFoe.x - self.x);
    let px = -Math.sin(aToF) * memory.strafeDir, py = Math.cos(aToF) * memory.strafeDir;
    const aheadX = self.x + px * 45, aheadY = self.y + py * 45;
    if (!tkTankFree(arena, aheadX, aheadY, 18)) {
      memory.strafeDir *= -1;
      px = -px; py = -py;
    }
    let radial = 0;
    if (nearestD < sweetBase - 45) radial = -0.55;
    else if (nearestD > sweetBase + 60) radial = 0.45;
    microX = px * 0.95 + Math.cos(aToF) * radial;
    microY = py * 0.95 + Math.sin(aToF) * radial;
    const ml = tkHypot(microX, microY) || 1;
    dirX = microX / ml; dirY = microY / ml;
  }

  // Wall and boundary repulsion.
  let wx = 0, wy = 0;
  const sc0 = Math.max(0, Math.floor(self.x / ts) - 2), sc1 = Math.min(arena.cols - 1, Math.floor(self.x / ts) + 2);
  const sr0 = Math.max(0, Math.floor(self.y / ts) - 2), sr1 = Math.min(arena.rows - 1, Math.floor(self.y / ts) + 2);
  for (let r = sr0; r <= sr1; r++) {
    for (let c = sc0; c <= sc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = tkClamp(self.x, left, left + ts), qy = tkClamp(self.y, top, top + ts);
      let dx = self.x - qx, dy = self.y - qy;
      let d = tkHypot(dx, dy);
      if (d < 42) {
        if (d < 0.01) { dx = self.x - (left + 20); dy = self.y - (top + 20); d = tkHypot(dx, dy) || 1; }
        const s = Math.pow((42 - d) / 42, 1.35) * 3.0;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  if (self.x < 50) wx += (50 - self.x) / 14;
  if (self.x > arena.width - 50) wx -= (self.x - (arena.width - 50)) / 14;
  if (self.y < 50) wy += (50 - self.y) / 14;
  if (self.y > arena.height - 50) wy -= (self.y - (arena.height - 50)) / 14;

  // Bullet dodge relative to our future position + pre-dodge against aimed turrets.
  let dodgeX = 0, dodgeY = 0;
  const bullets = state.bullets || [];
  const svx = (self.vx !== undefined ? self.vx : Math.cos(self.angle || 0) * (self.speed || 0));
  const svy = (self.vy !== undefined ? self.vy : Math.sin(self.angle || 0) * (self.speed || 0));
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp2 = bvx * bvx + bvy * bvy;
    if (sp2 < 100) continue;
    const bs = Math.sqrt(sp2);
    const rx = b.x - self.x, ry = b.y - self.y;
    const tca = tkClamp(-(rx * bvx + ry * bvy) / sp2, 0, 0.62);
    const bfx = b.x + bvx * tca, bfy = b.y + bvy * tca;
    const sfx = self.x + svx * tca * 0.75, sfy = self.y + svy * tca * 0.75;
    const mx = sfx - bfx, my = sfy - bfy;
    const missD = tkHypot(mx, my);
    if (missD < 48) {
      let ppx = -bvy / bs, ppy = bvx / bs;
      let side = ppx * mx + ppy * my >= 0 ? 1 : -1;
      if (missD < 6) {
        side = (ppx * svx + ppy * svy) >= 0 ? 1 : -1;
        if (Math.abs(ppx * svx + ppy * svy) < 4) {
          const okA = tkTankFree(arena, self.x + ppx * 40, self.y + ppy * 40, 18);
          side = okA ? 1 : -1;
        }
      }
      const w = (48 - missD) / 48 * (1 - tca / 0.75);
      dodgeX += ppx * side * w * 5.2;
      dodgeY += ppy * side * w * 5.2;
    }
  }

  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    const d = tkHypot(f.x - self.x, f.y - self.y);
    if (d > 560 || f.cd > 0.32) continue;
    const toSelf = Math.atan2(self.y - f.y, self.x - f.x);
    const ad = Math.abs(tkWrap(toSelf - f.turret));
    if (ad < 0.15 && tkRayClear(arena, f.x, f.y, self.x, self.y)) {
      let ppx = -Math.sin(toSelf), ppy = Math.cos(toSelf);
      if (ppx * svx + ppy * svy < 0) { ppx = -ppx; ppy = -ppy; }
      const w = (0.32 - Math.min(0.32, f.cd)) * 5.5 * (0.15 - ad + 0.05) / 0.2;
      dodgeX += ppx * w; dodgeY += ppy * w;
    }
  }

  let sepX = 0, sepY = 0;
  for (let i = 0; i < foes.length; i++) {
    const dx = self.x - foes[i].x, dy = self.y - foes[i].y, d = tkHypot(dx, dy);
    if (d < 90 && d > 0.1) {
      const w = (90 - d) / 90 * 1.6;
      sepX += dx / d * w; sepY += dy / d * w;
    }
  }

  let zoneX = 0, zoneY = 0;
  if (zDist > z.radius - 42 && zDist > 1) {
    const w = tkClamp((zDist - (z.radius - 42)) / 22, 0, 4) * 2.4;
    zoneX = -(self.x - z.x) / zDist * w;
    zoneY = -(self.y - z.y) / zDist * w;
  }

  let dvx = dirX * 1.85 + wx + dodgeX + sepX + zoneX;
  let dvy = dirY * 1.85 + wy + dodgeY + sepY + zoneY;
  if (zoneCritical && zDist > 1) {
    dvx = -(self.x - z.x) / zDist * 4.5 + wx * 0.5 + dodgeX * 0.35;
    dvy = -(self.y - z.y) / zDist * 4.5 + wy * 0.6 + dodgeY * 0.35;
  }
  if (tkHypot(dvx, dvy) < 1e-4) { dvx = Math.cos(self.angle || 0); dvy = Math.sin(self.angle || 0); }
  let desiredAngle = Math.atan2(dvy, dvx);

  // Collision-checked heading with forward/reverse hysteresis.
  const headingFree = (a) => tkTankFree(arena, self.x + Math.cos(a) * 20, self.y + Math.sin(a) * 20, 17.2) &&
                              tkTankFree(arena, self.x + Math.cos(a) * 34, self.y + Math.sin(a) * 34, 17.2);
  let steerAngle = desiredAngle;
  if (!headingFree(steerAngle)) {
    const offList = [0.32, -0.32, 0.64, -0.64, 0.96, -0.96, 1.32, -1.32, 1.7, -1.7, 2.15, -2.15, 2.7, -2.7];
    let found = false;
    for (let i = 0; i < offList.length && !found; i++) {
      const a = desiredAngle + offList[i];
      if (headingFree(a)) { steerAngle = a; found = true; }
    }
  }

  const diffF = Math.abs(tkWrap(steerAngle - (self.angle || 0)));
  if (memory.revMode && diffF < 1.25) memory.revMode = false;
  else if (!memory.revMode && diffF > 2.05) memory.revMode = true;

  // Stuck recovery.
  if (tick % 12 === 0) {
    if (memory.lastCheckX !== undefined && tkHypot(self.x - memory.lastCheckX, self.y - memory.lastCheckY) < 8.5 && Math.abs(memory.lastMove || 0) > 0.35) {
      memory.stuckCount++;
    } else memory.stuckCount = 0;
    memory.lastCheckX = self.x; memory.lastCheckY = self.y;
    if (memory.stuckCount >= 2) {
      memory.stuckCount = 0;
      memory.unstickUntil = tick + 30;
      memory.unstickTurn = (tick % 24 === 0) ? 1 : -1;
      memory.path = null;
    }
  }

  // Brick breaking only if brick blocks our path and no close direct tank threat.
  let brickTarget = null;
  if (shotMode === 'none') {
    let dangerClose = false;
    for (let i = 0; i < foes.length; i++) {
      const d = tkHypot(foes[i].x - self.x, foes[i].y - self.y);
      if (d < 330 && tkRayClear(arena, self.x, self.y, foes[i].x, foes[i].y)) { dangerClose = true; break; }
    }
    if (!dangerClose || zoneCritical) {
      const dx = Math.cos(steerAngle), dy = Math.sin(steerAngle);
      for (let dd = 22; dd <= 78; dd += 6) {
        const px = self.x + dx * dd, py = self.y + dy * dd;
        const c = Math.floor(px / ts), r = Math.floor(py / ts);
        if (c < 0 || r < 0 || c >= arena.cols || r >= arena.rows) break;
        const t = arena.grid[r][c];
        if (t === 1) break;
        if (t === 2) { brickTarget = { x: c * ts + 20, y: r * ts + 20, d: dd }; break; }
      }
    }
  }

  const fireOut = { fire: false };
  if (brickTarget && shotMode === 'none') {
    aimAngle = Math.atan2(brickTarget.y - self.y, brickTarget.x - self.x);
    if (cd <= 0.03 && Math.abs(tkWrap(aimAngle - turret)) < 0.085) fireOut.fire = true;
  } else if (shotMode === 'direct') {
    if (cd <= 0.04) {
      const thresh = chosen && chosen.f.jink ? 13.2 : (chosen && chosen.d < 150 ? 16.2 : 14.8);
      const trNow = tkTraceShot(state, self.x, self.y, turret, foes, bSpeed, maxBounces, 0);
      const nextT = turret + tkClamp(tkWrap(aimAngle - turret), -turretRate * dt, turretRate * dt);
      const trNext = tkTraceShot(state, self.x, self.y, nextT, foes, bSpeed, maxBounces, 0);
      if (trNow.miss <= thresh || (Math.abs(tkWrap(aimAngle - turret)) < 0.06 && trNext.miss <= thresh)) {
        fireOut.fire = true;
      }
    }
  } else if (shotMode === 'rico') {
    if (cd <= 0.04 && Math.abs(tkWrap(aimAngle - turret)) < 0.03) {
      const tr = tkTraceShot(state, self.x, self.y, turret, foes, bSpeed, maxBounces, 1);
      if (tr.miss < 13) fireOut.fire = true;
    }
  }

  const chassisTarget = memory.revMode ? tkWrap(steerAngle + Math.PI) : steerAngle;
  const diffC = tkWrap(chassisTarget - (self.angle || 0));
  let turn = tkClamp(diffC * 2.6, -1, 1);
  let move = (memory.revMode ? -1 : 1) * tkClamp(1 - Math.abs(diffC) * 0.38, 0.3, 1);
  if (brickTarget && shotMode === 'none' && brickTarget.d < 45) move *= 0.35;

  if (tick < memory.unstickUntil && !zoneCritical) {
    if (memory.unstickUntil - tick > 14) { move = -0.88; turn = memory.unstickTurn; }
    else { move = 0.72; turn = -memory.unstickTurn * 0.7; }
  }

  memory.lastMove = move;
  const out = {
    move: tkClamp(move, -1, 1),
    turn: tkClamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: fireOut.fire
  };

  let say = '';
  if (tick === 2) say = '先拿盾，弹道不白给';
  if ((self.kills || 0) > (memory.prevKills || 0)) {
    const lines = ['这发算了三秒', '盾没白捡，收下了', '下一位别站直线'];
    say = lines[((self.kills || 1) - 1) % lines.length];
  }
  memory.prevKills = self.kills || 0;
  if (say) out.say = say;
  return out;
}
```