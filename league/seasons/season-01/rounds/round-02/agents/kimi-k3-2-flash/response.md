## RAW COT 原始思考链

We need answer only text deliverables, no tools. Need analyze round 2 data, prior bot flaws, ricochet mode bounces 3 bonus 0.35 maps [4,0,1,3], shrinking true. Need deliver Chinese sections exactly requested: ## 复盘与思考, optional/update ## 战术笔记 full text, ## 赛后发言, full javascript independent controller.

Need identify real cause from stats/snapshots. Round2: 74 shots 11 hits 14.86%, 0 kills, 140 dmg, 400 taken, 4 deaths, survival 20.06s, avg engagement 168.71, 0 pickups, zone damage 0. 5 ricochet hits 70 dmg—all 5 ricochet hits? ricochetHits 5, damage 70. Interesting direct hit only 6/74? blockedShotRatio 10.81. Snapshots show command aimAngle swinging wildly and fire false almost all near death; move flip-flopping +1/-1 every 15 ticks, turn ±1, reverse toggling; aiming at brick? In death snapshots fire false throughout because cd? HP dropping, aim angle jumping 2.9 to 0.16 etc. Primary issues:
- Local goal scoring radii centered on self with 14-tick recompute + hysteresis weak, move reverses/turns, oscillation (snapshots move sign flipping, displacement tiny around x~520-535 or x~370-390 y~300, x~460 y~53 edge pinned). In match 4 stuck near top y=40-59 from tick 900-1042, taking M4 shots repeatedly; low HP stays at map edge y~50 and exposure.
- Target/aim changes too frequently among foes (aimAngle in snapshots changes to different angles within 15 ticks), turret rate 6.5 rad/s so never settles; fire gate requires current turret trace bestD<17.2 across all foes with predicted positions, while target switching and brickAim overriding outAim cause misses/no shots. 74 shots over ~80s alive, low rate; 10.81% blocked within 120px steel (firstWallDist>24 insufficient). Shots hitting steel after 20-120px bounce unpredictably? Ricochet actually 5 hits 70 damage = half total damage from ricochets.
- Mode ricochet now 3 bounces and +35% per bounce: damage 14*(1+0.35*b): b1=18.9, b2=23.8, b3=28.7. Steel bounces valuable; direct shot 14. A 2-bounce shot does 23.8 (8.5? kill 100 needs 5 vs 8 direct; 4x? Actually 100/23.8 = 4.2 -> 5 shots, 1-bounce 18.9 -> 6 shots, 3-bounce 28.7 -> 4 shots). Ricochet firing should be primary weapon, not fallback only when no direct LOS. Also enemy shells bounce 3 times -> incoming danger from behind/side, need dodge simulated reflected trajectories not just straight current velocity, and don't sit in corridors aligned with steel. Arena boundary also reflects; steel lines. Ricochet mode map #4 折射密室 unknown layout, steel heavy likely. Need geometry-based bounce solver and live multi-bounce trajectory simulation, plus avoid shooting steel at point-blank into ourselves? Shells don't hurt shooter ("炮弹不伤发射者") so self-hit not concern, but steel blocks shot if impact angle bad? We simulate.

Need controller within 16ms per frame, JS. Prior avgMs 0.72 max 13ms. Must optimize carefully, avoid huge kTrace loops per candidate. We can build fast analytic ray reflection simulator for steel tiles and boundaries using grid DDA or small steps. Grid 28x18 =504 cells, tileSize 40. Bounces max 3. Bullet life 5s, speed 360 => max 1800px. Simulating 5px steps up to 360 steps per trace; doing hundreds traces each frame too expensive. Analytic ray vs tile grid with DDA and bounce reflection: trace segment to next steel/boundary/brick, handle brick absorb (for aiming block; brick can be destroyed by shooting if intentional), find intersection with target circle along segment(s) accounting target movement. DDA exact and very fast (~30 cells/segment). For ricochet aiming, candidate generation via virtual target mirror images across steel boundary lines is tricky for arbitrary steel blocks, but can sample candidate angles (e.g., 180-240 angles around circle, coarse 1.5° then refine best ±) and simulate exact ray bounce; check min distance to predicted target positions at segment times, bounces>=0. With 3 bounces and bonus, we can choose ricochet shots even with direct LOS if bounce damage/geometry better, or mix. Need avoid firing into brick unless deliberately breaking brick blocking path (and ensure turret aligned). Direct shot line-of-sight clear of steel and brick (brick absorbs). Lead prediction accounting bounce path: for a given trace path, at travel distance s time = s/bSpeed, enemy predicted position = e.x+vx*t (bounded to arena and walls? Simple clamp and velocity damping; strafing enemies change velocity, leadScale ~0.8). Compute closest approach between bullet segment and moving target during segment [t0,t1] analytically: relative position r0 = p0 - (targetPos + vel*t0), relative velocity rv = dir*bSpeed - vel; minimize |r0+rv*u|^2 for u in [0, segDur]. If min distance <= hitRadius (tank radius 18 + bullet 3 =21 actual; require predicted miss < ~15-17 for confidence), record hit with time and bounce count and remaining path. Also account target angular radius ~18+3=21; earlier threshold 14.5 was strict and target lead inaccurate. Use threshold 16.5 direct, 15 ricochet? Actually actual collision radius ~21; predicted threshold 17-18 gives buffer. Also verify turret current angle trace before firing.

Target leading: constant velocity prediction poor because enemies jink. Can reduce lead over long range or use observed velocity smoothed and firing when angular alignment. Turret turn rate 6.5 rad/s; we output aimAngle target; turret moves toward it at max 6.5 rad/s presumably engine handles. Fire only when current turretAngle path verified. Don't switch targets every frame; lock target for ~45-60 ticks unless dead or much better. Choose target by hittability (best shot available) rather than fixed top4 with clear only. Aim solution search directly maximizes verified hit probability, and hold aim on that solution until cooldown or invalid.

Crucial: fire control architecture. Each frame or when cooldown <0.25:
- Maintain memory.shot = {angle, targetId, bounces, until, score, kind}. Revalidate candidate via trace from current position along shot.angle with predicted enemy motion; update angle continuously (re-solve for locked target near previous angle / direct intercept / bounce mirrors) to track target.
- Find best shot among:
  1. Direct intercept angles for top 3 targets (lead iterations with predicted pos), trace from muzzle. Also local angular offsets ±0.02, ±0.05 to compensate.
  2. Ricochet angles: reflect target predicted position across candidate steel surfaces (vertical lines x = tile boundary, horizontal y = tile boundary) within e.g. 700px; also arena walls. For 1 bounce exact mirror gives candidate angle; for 2 bounces reflect across pair of perpendicular/parallel lines (image method works for axis-aligned flat mirrors regardless of finite segment, verify with trace). For 3 bounces pairs/triples would be many; sample angles or 2-reflection images plus angle perturbations. Since steel tiles axis aligned and boundary, mirror method very effective. Collect wall lines from steel tile edges + arena boundaries; dedupe; limit to nearby lines (|L - x| < 650 etc). 1-bounce: reflect target across each line -> angle. 2-bounce: for pairs of lines (one vertical one horizontal or parallel separated), reflect target across L2 then L1 -> image, angle; verify kTrace. Number lines could be ~60-100 -> pairs 10k too many. Limit candidate lines to e.g. 14 nearest/relevant (within bounding region) -> 196 pairs. Plus direct angles and coarse angular fan (e.g., 72 angles step 5°) only when cooldown nearly ready or every 6 frames. Cache best candidate for 8-10 ticks and refine locally each frame with 5-9 angles around cached angle. Use actual trace to verify bounces and damage bonus.

Trace implementation fast analytic ray marching:
- Ray start at muzzle? Actual bullet spawn: self.x + cos(turretAngle)*(radius? muzzleInset?) Engine bullet spawns likely at muzzle around radius+? Prior kTrace starts sx+dx*20. Tank radius 18, muzzleInset 1; bullet probably spawn at self center + dir*(radius+? maybe 22). Starting at 20 safe; ensure segment doesn't start inside steel. Use exact ray cast DDA for grid steel/brick and boundaries.
- Simpler robust step ray with step=4 matching bulletStep=4 (constants bulletStep 4!). Engine uses bulletStep 4 per substep, so simulate step 4 (or 6 for search, 4 for final verify). At 5px and maxDist 1400 => 280 iterations; each iteration check tile O(1), and only check foes within segment? Checking 12 foes per step = 3360 ops per trace too heavy if 100 traces. Instead compute segment-to-moving-target closest approach per segment between bounces: cast ray to next wall event via DDA (events count small), then for each segment compute closest approach against foes analytically. That is ~3-10 segments per trace and 12 foes each = tiny. Let's implement exact DDA raycast!

DDA ray vs grid:
Given px,py inside map, direction dx,dy normalized.
Compute distance to next vertical grid boundary and horizontal grid boundary (tile size ts), stepX/stepY, tMaxX, tMaxY, tDeltaX=ts/|dx|, etc. Standard DDA:
- boundary walls: distance to x=0 or x=W if dx<0 or >0: tBoundaryX; y similarly.
- iterate: tNext = min(tMaxX,tMaxY, tWallX, tWallY). Advance cell c,r by stepX/stepY if tile grid crossing; handle boundary if tWall smaller.
Simpler robust: use incremental ray with exact grid line intersections:
Maintain current cell c=floor(px/ts), r=floor(py/ts). Compute next vertical grid line x boundary in direction dx, next horizontal y boundary. tV = (vxBound - px)/dx (if |dx|>1e-9 else Inf), tH similarly. t = min(tV, tH, remainingMax). Check boundary crossing: if next x <3 or >W-3 etc reflect.
Because at exact boundary floating point, nudge position by 0.05 along direction after reflection. Determine hit type by entering new cell (c+stepX, r) for vertical crossing: if boundary of arena -> steel bounce; else tile t at new cell: steel=1 bounce (reflect dx=-dx for vertical crossing, dy=-dy for horizontal crossing; corner case tV≈tH handle both), brick=2 absorb (stop, record brick hit pos), empty/mud/boost pass.
Careful: if ray starts in cell adjacent to steel, crossing into steel cell reflects and position remains on boundary minus epsilon; after reflecting dx, nudge back into current cell (px = prev boundary - dx*0.2 etc). Standard algorithm:
At each iteration compute tV distance to next vertical line strictly ahead: if dx>0, nextX=(c+1)*ts; if dx<0, nextX=c*ts; tV=(nextX-px)/dx. If tV < 1e-4 set tV += ts/|dx|? Because after nudge 0.05 inside cell tV ~0.05/|dx| positive. Nudge after crossing/reflection by 0.1 back into free cell.
Loop until traveled > maxDist or bounces > maxBounces or hits brick. At crossing event:
- compute segment from (px,py) to hit point (hx,hy), length segLen = t*speed? Use param t in pixels: since dx,dy unit, t is distance in px. Segment duration = t / bSpeed. Evaluate target hits on segment from traveled to traveled+t.
- If boundary (hx<=0.01 etc) or tile steel: reflect dx or dy (both if corner and tV≈tH), bounces++. If bounces > maxBounces stop after recording segment (bullet dies on exceeding bounce). Set px = hx + dx*0.15, py = hy + dy*0.15; traveled += t (plus tiny). Record bounce event and continue.
- If brick: record segment to brick, stop with hitBrick=true and brickPos (for brick breaking). Bullets absorbed by brick regardless of durability. Note: brick durability 3; a brick cell blocks until 3 hits. Our trace treats brick as stopper, good. If shooting to break brick, check turret aligned and brickAim path first brick.
- Else advance px=hx, py=hy, traveled += t, remaining -= t. To avoid infinite loop at exact boundary nudge along ray 0.05 after non-bounce crossing too.

DDA max iterations e.g. 80; maxDist min(bSpeed*bulletLife*0.95, 1750). Record closest approach per segment for foes. For each foe, predict position at time tAbs using initial velocity with damping: enemies accelerate/decelerate, use vel * factor e.g. 0.85, clamp to free area? Just ex=e.x+vx*t; clamp x between selfR and W-selfR, y similarly (doesn't account walls but okay). Compute closest point between bullet segment and moving target:
bullet(t) = p0 + u*(t - t0) where u unit dir * bSpeed, u in [t0,t1].
rel0 = p0 - targetPos(t0); relV = dir*bSpeed - tv (px/s).
u_rel in seconds [0, dtSeg]: minimize |rel0 + relV*u|^2, u* = clamp(-dot(rel0,relV)/|relV|^2,0,dtSeg).
missD = |...|. Also firstWallDist from start to first bounce/brick. Track best per foe: earliest/lowest miss; prefer hits with fewer bounces unless damage-weighted? We want maximize expected damage and hit chance: score candidate shot by expected damage * hitProb - flightTime penalty - exposure cost. A 3-bounce 28.7 dmg at 0.7 hit chance beats direct 14 at 0.8? 20 vs 11.2 yes, but long flight time means lead error bigger. Use hit quality q = clamp(1 - bestD/threshold,0,1) with threshold ~20; score = damage * (q^1.3) / (1 + flightTime*0.35) plus preference. Simpler find best trace result with bestScore per candidate angle.

Candidate shot generation:
- Always compute direct intercept for top 4 foes with clear LOS (kTrace angle gives bestD and bounces).
- Ricochet mirror candidates for top 3 foes:
  Build memory.mirrorLines on init/rebuild (brick changes don't affect steel): vertical lines {axis:0, pos:x} from steel tile left/right edges plus 0,W; horizontal similarly. Deduplicate, filter lines with at least some length? Infinite line mirror may reflect off a steel tile that isn't there along segment, trace verification rejects. Keep lines sorted; for each target pick up to 10 vertical and 10 horizontal lines nearest to midpoint/target/self? Reflection across a line far away produces huge angle detour. Filter line distance from self or target < 700. Take nearest 8 vertical and 8 horizontal to target/self midpoint.
  For 1-bounce: reflect target predicted point (at t≈dist/bSpeed iterate twice with bounce path estimate) across each line: angle = atan2(mirrorY-self.y, mirrorX-self.x). Note: aim point should be target future pos at flight time; initial lead estimate d/bSpeed, then trace finds exact t and bestD. Also add slight offsets ±0.015 rad around candidate.
  For 2-bounce: pairs (v,h) -> reflect target across h then v and vice versa; pairs of parallel lines (v1,v2) or (h1,h2) for corridor double bounce. Evaluate say 80 pair candidates total per frame (budget cap), only when cooldown <0.4 or cache expired.
  Also local refinement around memory.shot.angle: ±0.006, ±0.014, ±0.028 every few frames or when cooldown ready, re-trace and update if lower miss distance for locked target.
- Because candidate search ~150 traces * DDA (~30 segments * 5 foes) could be ~20k ops, fine (<2ms). Cache heavy search every 8 ticks or when cooldown<0.12 and no valid cached shot.

Fire logic:
- Desired aimAngle = memory.shot.angle (or direct target aim if no verified shot, smooth to reduce turret swing). Never switch outAim to brickAim while still rotating? Brick breaking only when no enemy shot candidate, path blocked, and brick within 100px; aim at brick center and fire when |turret-brickAim|<0.05 and trace shows brick hit. Don't let brickAim steal aim when enemies visible unless path stuck; brick destruction useful in maze but exposes position. Only clear brick when path to goal crosses it and no direct/rico shot and cooldown ready.
- Fire when cooldown <=0.03 (or cd<=0.05 since ticks 1/60=0.0167; cd<=0.034) AND trace from current self.turretAngle finds a foe within hit threshold (direct <18, bounce <17) and flight time valid, and bestBounces matches expected? Current turret trace naturally checks. Also require no friendly? friendlyFire false in FFA/ricochet anyway.
- Don't require firstWallDist>24 when intentional ricochet; direct accidental steel wall bounce could hit others too—trace already verifies it hits enemy after bounce! If trace with current turret hits enemy (bestD<threshold), firing is justified even after 1-3 bounces, since damage higher. That's big: previous code allowed bounces in trace lim 14.5 but shot selection aimed direct. Now any verified current-turret trajectory hitting an enemy is good, with threshold by bounce (18 direct, 17 bounce). Avoid firing at brick (trace bestId==-1 -> no fire unless brick clear).

Movement/survival overhaul:
- Snapshots show suicidal oscillation and edge pinning. Need stable goal with longer commit (35-45 ticks), goal switching penalty, hysteresis on move direction, avoid oscillating reverse: chassis turn rate 3.8 rad/s, reversing flips target angle by π causing oscillation. Simplify steering: prefer forward motion, steer chassis smoothly toward desired heading; only reverse if desired heading behind (|diff|>2.3) and stay reverse until |diff|<1.6, with minimum commit 25 ticks (memory.reverseUntil / mode lock) so it doesn't flip every 15 frames. Even better use tank-like steering: move forward when angle close, turn in place when large angle? Engine move and turn simultaneous; if move=0 and turn=±1, chassis rotates at 3.8 rad/s. We can set move = cos(diff)*... when |diff|>1.2 reduce move to 0.25 and turn toward it, avoiding orbiting wildly. Avoid negative move flips: use reverse only when goal is behind and path clear behind, or stuck recovery. Mostly forward driving reduces collisions? Tanks can reverse at same speed; oscillation caused target angle jumping. Stabilize desired heading (smooth turn rate limit on steerAngle e.g. max 0.09 rad/frame ~5.4 rad/s) and movement goal commit.
- Use global waypoint navigation to a tactical anchor chosen from safe zone ring/cover positions, not tiny self-centered rings with oscillating scores. Candidate anchors on grid of passable cells (every cell center or local around self) scored by:
  - inside future safe zone (predict radius after 2.5s and at 61s? shrinkRate 10, radius drops; safe zone margin ≥ max(45, shrinkRate*3 + 25), strongly pull toward center as zone tightens; in final circle radius <160 stay near center within radius*0.55 and avoid LOS only if cover inside zone).
  - cover from threats: count enemies with LOS to point; penalize exposure weighted by whether enemy turret points at us and distance (they shoot from ~190px! Their preferred engagement ~180-200 and hit rates 20-33%. Our avg engagement 168.7 too close and we die at 15s-35s. Need engage from 260-420px where possible, using walls and ricochets, while staying in zone). Penalize points within 150px of enemies strongly; desired range ~310 open, 260 maze.
  - not near map boundary: edgeD < 70 penalized heavily (match 4 died at y=53 near top wall, trapped by M4 at 130-160px; never hug outer wall unless zone forces).
  - mud penalty (speed ×0.55 makes dodging hard), boost bonus.
  - distance from self (travel cost + path risk).
  - pickup value integrated separately: pickups spawn at center heal (560,360), shield (220,360), rapid (900,360) tick 0. Zone center (560,360) radius 665 covers all initially (shield at dist 340, rapid 340). Heal at center high value if HP<90; shield always valuable (blocks 1 hit; in ricochet blocks high damage shell), rapid 8s cooldown halved great for damage score. Must pick up within self radius+12=30px; goal exactly pickup pos, and once close (<90px) commit until picked or dangerous. Last round 0 pickups vs helium 9 and neon 7. Fix pickup priority: shield ~420, heal when hp<=85 scaled (100-hp)*7+120, rapid 240, subtract distance*0.7 and exposure penalty; only avoid if far outside zone or enemy within 60px camping. Pickups every 7s respawn up to 6 inside zone—contest center-ish pickups when shield missing or hp low, not blindly when enemies next to it.
- Goal commitment: store goal for at least 30 ticks unless hp drops >10, zone urgent, or goal reached (<24px) or pickup gone. Add switching cost to new goal vs current.
- Movement execution: A* path on 40px cells with clearance (circleFree radius 19.6), path recalc every 30 ticks or goal change, string-pull waypoints if segment clear. Follow waypoint; local obstacle repulsion weaker so it doesn't push into opposing direction; combine heading candidates 32 directions scored by progress along desired direction, collision at 20/40/60px, zone future position, incoming bullet avoidance.
- Bullet dodging: simulate incoming bullets forward along their own bounce paths (not just straight!) for t=0.12,0.25,0.4,0.6. Since up to maybe 20-40 bullets, precompute bullet segments for next 0.55s via ray trace with maxBounces (bullets bounces left = b.maxBounces - b.bounces, life remaining) once per frame: store arrays of {x0,y0,x1,y1,t0,t1} segments (in time). Then evaluating candidate positions at time t is point-to-segment distance in space with time overlap—cheap and catches bounced shots! Implement kBulletSegments(state) using DDA trace collecting segment endpoints and times, ignoring brick (bullet stops at brick). Max 30 segments per bullet? Bounces up to 3 -> ≤4 segments. With 30 bullets -> 120 segments. Candidate heading evaluation 20 headings * 3 time samples * 120 segments = 7200 distance checks -> okay ~1ms. Also muzzle threat: enemies with turret aimed near us (<0.15 rad) and LOS or bounce capability—moving perpendicular to their firing line helps. Dodge vector from near-future bullet closest approach directly added to desired velocity: compute bullet pos at t≈0.22s along trajectory and perpendicular evade direction away from line. Better include in heading score as before with segments.
- Low HP behavior: at hp<=42 prioritize cover and heal, reduce exposure weight high, break LOS with bricks/steel. Do not stop in open to orbit at 0.42 speed—keep moving 0.8+ along tangent/cover. Last round low HP tank stayed 2 HP for 100 ticks while jinking in same spot and got hit by non-bounce shells; need distance & cover from shooter, and movement perpendicular to shooter's line rather than random reverse. When targeted/incoming, pick heading maximizing min bullet miss distance and distance from nearest aiming enemy, not orbiting close.
- A* allowBrick false for movement (can't drive through brick anyway! Prior code allowed allowBrick=true fallback which routes through brick cells as if passable cost 9—tank can't pass brick until destroyed! That causes pushing into brick walls and stuck at edges. Fix: movement A* never treats brick as passable; only empty(0), mud(3), boost(4). Brick only cleared by shooting). That is a concrete bug! In kFindPath allowBrick=true when no path found routes through bricks; kCircleFree in local goal also treats brick as blocking (brickBlocks true), but path through brick waypoints makes tank push into brick. Also kNearestCell with allowBrick true picks brick cell centers then kCircleFree false... Fine. Fix A* passable t!==1 && t!==2. Clear bricks intentionally only along desired route when adjacent and no better path? Usually maps have paths around.

- Mud and boost: kCircleFree only checks steel/brick. Path cost mud 2.2 avoids mud.

Zone:
Read state.zone active/radius/x/y. Note zone.active? shrinking true; use z.radius and shrinkRate. Future radius at t: max(55, z.radius - shrinkRate*t). Keep margin = clamp(shrinkRate*3 + 28, 38, 85) inside current radius, and candidate future pos check against radius at t+0.8: dist(px,z) < futureR - 22. In late game radius small (<110), safeLim ~radius-22. Hard pull toward zone center when zDist > safeLim. Never go for pickups outside safeLim+10 (already did). Zone damage was 0 last round—preserve.

Map #4 折射密室 unknown: steel density computed dynamically; update openMap and desiredRange from steel fraction and bounces bonus. Mode ricochet: value cover less absolute because 3-bounce shells can curve around walls; still avoid direct LOS and turret alignment. Ricochet offense strong: when no direct LOS, actively reposition to bounce angle? Our shot search finds bounces from current position; also local tactical scoring bonus for positions with verified ricochet shot? Too costly; skip or small bonus for nearby steel walls (not too close, 45-120px) which provide bounce surfaces: reward point if there's a steel wall within 60-160px (good for bank shots) while not adjacent. Also firing while moving: bullet spawn uses turretAngle independent of chassis, so we can move and shoot. Keep turret on target continuously, not brick unless necessary.

Controller performance & API details:
- Return {move, turn, aimAngle, fire}. Don't output turretTurn with aimAngle (prior output only aimAngle, good).
- turretAngle actual from self.turretAngle. Use current turret angle trace for firing; account bullet spawn point: engine spawns at muzzle maybe self.x + cos(turret)*(self.radius + muzzleInset?) Prior trace used sx+dx*20 and worked with 5 ricochet hits. Use start offset 22 (radius 18 + bulletRadius 3 =21) to avoid immediate self wall overlap, or simulate from self.x + dx*20. If muzzle inside steel? kCircleFree ensures self clear of steel by 19.6, so at 20 along turret could be inside steel if facing wall 20px away; trace checks first cell and returns blocked (bestId=-1, firstWallDist small) preventing fire. Implement trace start px=sx+dx*20, py=sy+dy*20; check if that point in steel/brick -> return invalid. Also boundary clamp.

DDA trace details robust:
Let's design function kTrace(state, sx, sy, angle, maxDist, maxBounces, foes, bSpeed, minBounces, collectSegs, bulletBouncesDone).
Actually for bullet dodge we have bullet current pos and velocity direction, bounces already done, remaining life. Write generic kRay(state, sx, sy, dx, dy, maxDist, startBounces, maxBouncesTotal, minBounces, foes, bSpeed, segOut):
- normalize dx,dy.
- px=sx+dx*18? For bullets from turret start offset 20; parameterize startInset. For existing bullets use inset=0.
- Check starting tile: if steel or brick -> return bestD=9999 etc.
- Loop while traveled < maxDist and guard++ < 90:
  c=floor(px/ts), r=floor(py/ts), clamp c,r.
  Compute tV:
    if dx>1e-9: nextX=(c+1)*ts; if nextX<=px+1e-6 nextX+=ts; tV=(nextX-px)/dx; vSide=1 (cross right)
    else if dx<-1e-9: nextX=c*ts; if nextX>=px-1e-6 nextX-=ts; tV=(nextX-px)/dx; vSide=-1
    else tV=1e9
  similarly tH.
  t = min(tV, tH); if t > maxDist-traveled -> t = maxDist-traveled; segment to end no bounce, evaluate, break.
  hx=px+dx*t, hy=py+dy*t; segLen=t.
  Evaluate foes on segment [traveled/bSpeed, (traveled+segLen)/bSpeed] if bounces>=minBounces. Note bounces count at start of segment = current bounce count (for segment before bounce). For a shell that bounces at end of segment, targets on segment before bounce have current bounces; after reflection bounces increments. Correct: bullet bounces counter increments on wall hit, so travel after bounce has bounces+1. In kTrace we want hit after k bounces => when evaluating segment before bounce, use current bounces. Initialize bounces = startBounces. At wall hit, record segment, then bounces++, if bounces > maxBouncesTotal break (bullet exceeds max bounces—does engine destroy on extra bounce or reflect? Usually if bounces > maxBounces shell removed on collision; either way stop).
  Determine crossing type:
    isVertical = tV < tH (if near equal within 1e-6 corner: check both new cells).
    next cell c2 = c + (tV<=tH ? (dx>0?1:-1) : 0), r2 = r + (tH<tV ? (dy>0?1:-1) : 0).
    Corner: if |tV-tH|<1e-5, both c and r change; tile at (c+stepX,r) and (c,r+stepY) and diagonal; if any steel or boundary reflect both dx,dy appropriately. Simplify handle: hitBoundaryX = hx<0.5 || hx>arena.width-0.5 (or crossing outside cols); check new cell tile.
  Compute nxTile = (c2 out of bounds) ? 1 : grid[r2][c2].
  If nxTile === 2 (brick): record brick point (hx,hy), evaluate segment up to hx,hy, stop (absorbed). Don't bounce. Return firstWallDist if not set.
  If nxTile === 1 (steel or out-of-bounds):
    reflect: if crossing vertical (tV<=tH) dx=-dx; if horizontal (tH<=tV) dy=-dy. For corner both reflect.
    record firstWallDist if not set = traveled + segLen? Prior firstWallDist distance to wall; used to avoid shooting wall point blank. Keep.
    advance traveled += segLen; bounces++;
    set px = hx + dx*0.2, py = hy + dy*0.2 (since dx flipped points back into previous free cell).
    if bounces > maxBouncesTotal break; else continue (also if new pos inside another steel due to corner, nudge loop or break).
  Else (passable tile):
    traveled += segLen; px = hx + dx*0.05, py = hy + dy*0.05? If we advance px slightly past grid line, floor(px/ts) becomes new cell; good. traveled includes segLen; extra 0.05 negligible. If we don't nudge, tV computed next boundary = (c+1)*ts with c updated -> correct. Using px = hx (exact line) floor(hx/ts) for crossing right gives new cell c+1; for crossing left hx=c*ts, floor gives c (old cell on left!) -> bug: if dx<0 and hx=c*ts, floor(hx/ts)=c which is the new cell (cell c spans c*ts..(c+1)*ts; old cell was c+1? Let's recompute: current px in cell c, dx<0 -> nextX = c*ts (left boundary of current cell c). Crossing it enters cell c-1. floor(nextX/ts)=c, which is old cell! So nudge by dx*0.05 into new cell c-1 solves it. Then next iteration c_new=floor(px/ts)=c-1. Good.)
- Target segment evaluation: we need for each foe find minimum miss distance and corresponding bounces/time. Track global best by quality for this trace, or per target? For candidate scoring we want best over foes (or specific target subset passed in). Pass foes array of objects {id,x,y,vx,vy,hp,shield,d}. Compute for each segment:
  t0 = traveled/bSpeed (relative to now), t1 = (traveled+segLen)/bSpeed. Use dtSeg = segLen/bSpeed.
  For foe f:
    predicted start pos at t0: fx = f.x + f.vx*t0, fy = f.y + f.vy*t0. Clamp to arena [20,W-20] (ignore wall collision in prediction, acceptable). Note f.vx already scaled by leadScale (~0.8).
    rx = px - fx, ry = py - fy (positions at start of segment, bullet relative to target).
    rvx = dx*bSpeed - f.vx, rvy = dy*bSpeed - f.vy.
    u = -(rx*rvx + ry*rvy)/(rvx*rvx+rvy*rvy), clamp 0..dtSeg.
    cx = rx+rvx*u, cy = ry+rvy*u; d = sqrt.
    If d < foeBestD for this trace? Track best overall by score. We can track bestMiss per trace overall weighted by damage and time:
      damage = baseDmg * (1 + bounces*bonus) (bounces current segment's bounces count). Hit prob estimate from d: if d <= hitRad (21) likely hit; q = clamp(1 - d/22, 0, 1). For candidate search we need compare angles even when none <21: use bestQ or minimum normalized d. Let trace return best (lowest) miss distance `bestD`, with `bestBounces` and `bestTime` and `bestId` of the event minimizing d - bounceBonus? Simpler return best metric value per trace: metric = d / (1 + bounces*0.12) + time*1.2? Then candidate with slightly larger miss at 3 bounces could rank above tighter direct. Better: trace records bestHit candidate for each bounce class? Keep simple: score each approaching hit with utility u = hitProb(d) * dmg * 10 - tSec*3, where hitProb(d)=d>=20? max(0, 1-d/30)*0.35 : (0.65+0.35*(1-d/20)). Track max utility; return bestU, bestD (of bestU event), bestBounces, bestTime, bestId. Also track minD overall for refinement. For firing verification we care whether current turret hits: compute minD over all segments (any foe, with bounces<=maxBounces) and its corresponding damage/time; fire if minD < threshold (17.5 direct, 16.5 after bounce) — high confidence.

Let's define kTrace returns {minD, minBounces, minTime, minId, bestAngleScore..., firstWallDist, brickX, brickY, hitBrick}. For angle selection evaluate quality from minD and minBounces/minTime? minD may belong to 3-bounce 4-second flight vs direct 0.5s. Use per-trace `bestQ` utility:
  For each segment compute foe minD_seg; damage = baseDmg*(1+bounces*bonus). Utility = damage * hitWeight(minD_seg) - tSec*4.5 where hitWeight(d): if d<20 -> 1.0 - d*0.012 (0.76..1); else if d<32 -> 0.76*(32-d)/12; else 0. Then bestU = max over foes/segments. Also store minD overall for final verify. That lets candidate angle selection use bestU while final fire check uses minD thresholds. And if bestU <=0 (all misses >32px), we can still use candidate with smallest minD among angles to keep turret tracking target. Return minD and minDInfo.

Trace cost: segments ≤ bounces+1 ≤ 4 typically (plus wall crossings pass-through cells—DDA segment per tile line! Important: DDA steps per grid line crossing, so a ray crossing 30 tiles produces 30 segments, most without bounce. Evaluating 5 foes on every 40px segment = 150 evaluations per trace -> 150 candidates = 22,500 evals, fine, ~0.3-1ms. We can merge straight pass-through segments: instead of stopping at every grid line that is empty, continue along ray until hitting a steel/brick/boundary! Even better: raycast step checking cells, or DDA advance through passable cells without emitting segments until event cell found. Implement inner loop that advances grid crossings, accumulating next event distance: while next cell is passable (0,3,4), continue; only break out on steel/brick/boundary or maxDist. That yields segments only between bounces/bricks—very few segments (≤5)! Do that.

Implement kRay cleanly:
```
function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, bonus, wantMin) {
  dx=cos, dy=sin; px=sx+dx*20, py=sy+dy*20;
  traveled=0; bounces=startBounces; firstWall=maxDist; firstWallSet=false;
  bestU=-1e9, minD=1e9, minB=0, minT=0, minId=-1;
  brickHit=false; bx=0,by=0;
  let guard=0;
  while (traveled < maxDist && guard++ < 200) {
    // march through passable tiles to next solid tile or boundary or maxDist
    let segDist = 0, hitType = 0; // 0 end/maxdist, 1 steel/boundary, 2 brick
    let segDx=dx, segDy=dy; // direction constant within segment until bounce
    // inner DDA loop
    while (true) {
      if (guard++ > 400) break;
      const ts=arena.tileSize;
      let c=Math.floor(px/ts), r=Math.floor(py/ts);
      // compute distances to next grid line
      ...
      // find distance to boundary along ray exactly: tBX = dx>0 ? (W-px)/dx : (0-px)/dx
      // Actually out-of-bounds cell handles boundary if DDA crosses into c<0 or c>=cols.
      tNext = min(tV,tH, remaining);
      // look at cell entered at crossing (or if tNext===remaining -> no more crossing)
      if (tV > rem || tH > rem ... ) -> advance to maxDist, segDist=rem, px=end, hitType=0 break.
      determine crossing vertical/horizontal/corner and target cell(s); if target out of bounds or steel => hitType=1, advance px,py by tNext, segDist=tNext break; if brick => hitType=2 ... break; else advance px+=dx*tNext... traveled? Accumulate segDist += tNext; px,py nudged into new cell; continue inner.
    }
    // Now have free-flight segment length segLen = segDist from startP to endP. Evaluate foes on this segment using start point sx0,sy0 and dir dx,dy, travel start t0=traveled/bSpeed (traveled tracked only on outer loop!)
```
Track `traveled` outer increments by segLen at end of segment; inner uses local `segLen` and local lx,ly starting at segment start. Cleaner:
```
let lx=px, ly=py, segLen=0;
inner:
 compute tV,tH from lx,ly; rem = maxDist - (traveled+segLen);
 if min(tV,tH) >= rem: segLen += rem; lx += dx*rem...; end=1 break;
 t = min(tV,tH); nx = lx+dx*t, ny=ly+dy*t;
 determine new cell(s), type.
 if solid/boundary/brick: segLen += t; lx=nx; ly=ny; hitType=...; break;
 else: segLen += t; lx=nx+dx*0.08; ly=ny+dy*0.08; continue;
```
Guard inner loop iterations separately or count all in one guard (<300).
After inner: evaluate segment from (px,py) to (px+dx*segLen, py+dy*segLen) at base traveled `traveled`.
If hitType===2: record brickHit at end point; traveled+=segLen; break.
If hitType===1: record firstWallDist; traveled+=segLen; bounces++ ; if bounces>maxBounces break; reflect dx/dy according to crossing flags (pass out from inner which axis: vHit,hHit booleans; for boundary out-of-bounds both flags based on which t min). Set px=lx+dx*0.25, py=ly+dy*0.25 (lx,ly currently at boundary point before nudge—keep hx,hy separately and set px=hx+dx*0.3). Continue.
If hitType===0: traveled+=segLen; break.
Corner case where after reflection px,py lands in steel (tight corner): check kTile at new pos; if steel/brick break.

For bullet dodge segments: we can reuse kRay with a `segs` array parameter; push {x0,y0,x1,y1,t0,t1} for each segment. Set maxBounces = b.bounces + remaining allowed (rules.bounces), maxDist = min(bSpeed*lifeLeft, bSpeed*0.6) — only need 0.6s ahead for dodge! Use maxTime=0.6 => maxDist=216, segments very few, fast. Also dodge bullets from other enemies; ignore own bullets (b.owner===self.id). Note "炮弹不伤发射者" confirmed.

Incoming threat from enemy turrets (pre-shot): hard to dodge un fired shells, but exposure scoring penalizes LOS and turret alignment.

Aiming math & lead for ricochet:
Mirror image method:
Given target current pos + vel estimate. Predict flight time approx via virtual image distance / bSpeed. Reflect target position (x,y) across lines: for axis 0 (vertical x=L): rx=2L-x, ry=y. For two lines l1 then l2: image of target after bounces? Standard: to bounce off wall A then wall B, reflect target across B first then across A; aim from shooter to image_A(image_B(target)). We can just generate reflections in both orders (all permutations of pair) and verify via kRay. For each pair (up to ~20 pairs per target for 1-2 bounce) and triples? Use sample: vertical lines vList (nearest 6), horizontal hList (nearest 6). Generate:
- 1 bounce: reflect across each of 12 lines -> 12 angles per target.
- 2 bounce: for i in 6 v, j in 6 h: reflect across v then h? Compute img = reflect across line2 then line1 for both (l1,l2) and (l2,l1) — for perpendicular lines reflections commute (180 rotation) so same! For parallel lines (v1,v2) order matters only direction (2*v2 - (2*v1 - x) = x + 2(v2-v1)). Generate pairs: (v,v), (h,h), (v,h) with one ordering each plus swapped for parallel offset sign; total ~3*36=108 per target too many if 3 targets (324 traces). Budget: run heavy ricochet search every 12 ticks or when cd>0.25, for top 2 targets only, pick top 8 lines (4v+4h or 5+5) -> pairs ~ (10 choose with repetition ~55) -> 55 angles per target * 2 =110 traces plus direct & refine. With segment-count small (~5 segments * 4 foes =20 checks per trace) 110*20=2200 checks, very fast (<1ms). Great.

Aim refinement around best angle:
When locked shot memory.shot exists for target, each frame compute angles [base, base±0.008, base±0.02, base±0.04] and pick bestU for that target (or global top targets). This tracks moving target smoothly. Heavy re-search when shot.bestU < threshold (not currently hittable) or target invalid or tick - shot.searchTick > 15 or cooldown nearly ready and angle stale. Keep aimAngle continuous: when we have chosen target aim (even unverified), smooth aimAngle towards desired using max step e.g. 0.25 rad/frame? Turret rate 6.5 rad/s =0.108 rad/frame; engine already turns turret toward aimAngle at max rate. Don't add extra lag unless target switching; smooth with 0.5 factor when target changes to avoid wild swings. For shot candidate angle verified by trace, output exact angle (or refined best). Only fire when current turretAngle trace confirms minD threshold and cooldown<=0.035.

Threshold tuning: actual hit radius tank 18 + bullet 3 = 21px. Prediction error due to jinking; threshold 18.5 direct and 17.5 bounce is reasonable. Last round threshold 17.2 direct /14.5 bounce too strict plus aim changing. Also allow fire if minD<20 when target distance <200 and predicted flight <0.35s (less lead error). Use time-dependent threshold: lim = bounces>0 ? 17 : 19; if minTime<0.25 lim+=1.5.

Firing at brick: only if path blocked and brick close (<90) and no verified enemy shot and turret aligned with brick angle (<0.04). Trace kRay will hit brick (minD 9999, hitBrick true). Fire if angle aligned and hitBrick and brick within 95px. Don't set outAim=brickAim constantly when enemies exist unless brick blocks our escape and no shot candidate; even then limit brickAim duration to e.g. until brick broken or 45 ticks.

Enemy velocity smoothing: prior track logic weirdly overwrote vx with position delta only if |vx|<1. Use raw vx,vy blended with measured position delta for responsiveness: svx = vx*0.7 + prevMeasured*0.3, or simply exponential smoothing of e.vx with 0.65 current + 0.35 prev and clamp speed 110. Lead factor ~0.82 (enemies change direction often). Intercept angle iterations: compute t = dist/bSpeed, predict pos = e.pos + sv*t*leadFactor? Better standard intercept gives t, then aim point = e.pos + sv * t * leadScale where leadScale 0.85. Our kRay already advances foe by f.vx*tSec inside closest approach; so pass foes with vx=svx*leadScale (e.g. 0.85) and aim angle computed by intercept with those velocities. Consistent: in kRay target(t) = f.x + f.vx*t. So set f.vx = smoothedVx * leadScale (0.88), f.vy likewise. Intercept angle for direct uses same f.vx/f.vy and muzzle start ~self pos (offset 20 negligible). Clamp predicted positions not outside arena? If target near wall moving into wall, actual target will bounce/stop; kRay should clamp predicted position into arena bounds and also avoid walls? Clamping x to [20,W-20] and y to [20,H-20] helps boundary cases.

Goal selection detail:
Precompute list of passable cell centers on init (cells t!=1 && t!=2 and circleFree clearR), ~300 cells. Every 25 ticks (or hp drop, zoneUrgent, pickup goal) evaluate subset of candidate cells near self within 420px plus cells near good pickups plus current goal, capped ~90 candidates. Score:
- zone: futureR = max(zoneMin, z.radius - shrinkRate*2.5). dSelf? dGoalToCenter zd. margin = min(z.radius*0.3, 55+shrinkRate*1.5). If zd > z.radius - margin -> huge penalty (3000 + (zd - limit)*30). Even for non-urgent prefer zd < safeLim (soft penalty (zd-safeLim)*2 if positive).
- edge: min(px,py,W-px,H-py); if <75 penalty (75-edgeD)*6 (match4 y=40 edgeD 40 -> 210 penalty plus near-wall repulsion).
- exposure: for each foe (up to all enemies):
  fd = dist(f, pt). If fd<140 penalty (140-fd)*4.
  LOS via kSegClear (steps every 10px with circleFree rad 4, distance <700 -> ~50 steps*foes*90 = too heavy!). Optimize LOS check with grid DDA or kTile sampling step 12 (not circleFree 9-step heavy). Write kLosClear(arena,x0,y0,x1,y1) using DDA/raycast for steel/brick along line with small bullet radius check: simply sample kTile at step 10; steel or brick blocks. For tank movement LOS, enemy shell needs clear line of bullet radius ~3, sample kTile step 8 is fine and O(50) simple lookups. Use that instead of kSegClear (which called kCircleFree looping 9 cells per point!). Prior kSegClear with kCircleFree was expensive and called thousands times/frame. Replace with fast kLosClear sampling kTile (t===1||t===2 blocks). For movement corridor check use kCorridorClear checking kCircleFree at 24px intervals (only called for few waypoints).
  Exposure penalty: if los: expW based on hp (lowHp ? 650 : 260) * (fd<350 ? 1.25 : 0.8), plus if |angleDiff(toPt, f.turret)|<0.3 multiply 1.5. Cap per-foe penalty.
- steel cover bonus: adjacent cover? Count nearby steel within 50px -> mild bonus for cover, but penalty if within 28px (wall hugging blocks movement/bounces? Shells don't hurt shooter, wall hugging okay for bounce, but can trap; mild penalty only if corner).
- distance from current self: rad*0.45 (prefer not traveling far unnecessarily), and switching penalty dist to memory.goal *0.35.
- desired range to nearest threat/primary: |pd - desiredRange|*0.5 (desiredRange ~300 open, 250 maze, lowHp 380).
- mud penalty +80, boost bonus -25.
Pickups: if bestPickupVal high, goal = pickup pos (via A* path) and commit; value threshold lower so we actually grab shield/rapid. Starting positions unknown, shield at (220,360), heal (560,360), rapid (900,360). At tick 0 radius 665 center (560,360), all inside. Go for shield if no shield and not far (>650px), heal if hp<=85, rapid if within 450px. On later spawns, pickups list gives positions. Commit pickup goal while pickup still exists within 30px of target and path exists and zone safe.

A* path: grid 28x18, passable t!==1 && t!==2. Use binary heap (prior implementation okay). Path recalc every 30 ticks, path following with lookahead segment clear using kCorridorClear (clearR=19.8). Also goal exact point kNearestFree.

Unstuck: track displacement over 30 ticks; if moved <10 while trying to move (desMag>0.4), reverse/perpendicular escape for 35 ticks with steerAngle away from nearest wall and path reset. Avoid oscillating move: store memory.moveSign (+1/-1) with commit until tick+25. Chassis control:
```
diff = kw(steerAngle - self.angle);
if (memory.moveSign===1 && Math.abs(diff)>2.35 && tick>memory.moveLockUntil) { moveSign=-1; moveLockUntil=tick+30; }
else if (moveSign===-1 && (Math.abs(diff)<1.6 || tick>moveLockUntil+60)) { moveSign=1; moveLockUntil=tick+30; }
```
When reversing target chassis heading = steerAngle+PI. Compute dc accordingly. turn = clamp(dc*3.5,-1,1). move magnitude = clamp(cos(dc)*1.1, 0.35, 1) (cos positive near 0), scaled by moveSign. If |dc|>1.2 (need sharp turn), reduce move to 0.25 so tank turns rather than wide arcing into walls. This prevents constant orbit and improves accuracy? Turret independent so fine.

Orbit/holding when goal reached: choose tangent around nearest threat or toward safe center, but maintain continuous heading (steerAngle smoothed with max angular step 0.12 rad/tick). Smooth steerAngle itself: memory.smoothSteer = memory.smoothSteer===undefined ? steerAngle : memory.smoothSteer + clamp(kw(steerAngle-memory.smoothSteer), -0.16, 0.16). Note during bullet dodge we want responsive heading; 0.16 rad/tick = 9.6 rad/s faster than chassis turn 3.8 anyway, so fine.

SteerAngle candidate scoring for bullets:
Use precomputed bullet segments in time. For candidate heading a, positions at t=[0.12,0.24,0.38]: p(t) = self.pos + dir*(speed*t) (speed ~100). For each segment overlapping time t (seg.t0<=t+0.05 && seg.t1>=t-0.05), find bullet position on segment at time t by linear interpolation between segment endpoints (since bullet moves at constant speed along segment, exact!). If segment has length L and duration t1-t0 = L/bSpeed, position at time t: alpha = clamp((t - seg.t0)/(seg.t1-seg.t0),0,1). Compute distance from candidate point to bullet pos (point-point, not point-segment) -> exact position check at that time. Also check t values [0.08,0.2,0.34,0.5] (4 times) -> 20 headings*4*segments(~60) = 4800 point calcs, very fast. Penalize distance <30 strongly (collision radius 21, margin 9). Also penalize future zone exit and wall collision (kCircleFree at 22 and 44px). Reward dot with desired direction *3.5 and progress to goal waypoint.

Add direct evasive bias: desired heading = toward waypoint + wall repulsion. Candidate scoring handles dodging.

Ricochet mode specifics:
- rules.bounces=3, bonus = constants.ricochetDamageBonus || modeCfg.ricochetDamageBonus || 0.35. Compute baseDamage = rules.damage||14.
- Bullet damage on state.bullets[b].damage not needed for us.
- Kill potential: prioritize low HP enemies: in trace utility multiply by kill bonus if damage >= target hp (or hp+shield): if f.hp <= dmg*(1 or 2 hits) add utility. Pass foe list to kRay with hp; in utility compute u = hitWeight * dmg * (f.hp <= dmg ? 2.2 : (f.hp<=45?1.35:1)) - tSec*4.2. That focuses finishing low HP rather than spreading damage (last round dealt damage to 9 different enemies, 0 kills! headToHead shows damage to many 14/28/56, max 56 to qwen and deepseek; 140 damage spread, 0 kills. Huge insight: damage spread across enemies instead of finishing weakened targets. Prior score had hp weight but direct shot selection picked first clear in sorted list; target lock 85, yet aim switched. Fix: strongly prioritize finishing blows and keep locked target until dead or unreachable for >60 ticks).
Target lock: choose primary target by targetScore: low hp weight (100-hp)*2.5 + proximity + threat; keep target unless new target score > current*1.35 + 30 or current dead/out of range >900 for >2s. In shot selection, pass top 3 targets to trace but bonus locked target utility +4 so shots concentrate on locked target when available. If no shot on locked target for >45 ticks, allow best available target.

Pickups shield: self.shield field (truthy if shield). rapid field maybe self.rapid countdown; no need.

Memory reset rulesVersion: rulesVersion 3 now, reset on change or tick decrease.

Let's ensure code self-contained and syntax valid. No external deps. Should avoid arrow functions heavy? Fine ES6 supported (prior code used arrow functions). Keep runtime <16ms: heavy search budgeted.

Let's estimate candidate search:
- Every 10 ticks or when memory.shot invalid / cooldown nearly ready and no verified shot: run search.
- Between searches: local refine every 3 ticks around memory.shot.angle (5 angles) + direct intercept update for current target (1 angle) -> 6 kRay traces/frame.
- kRay per trace: segments up to 4 bounces + 1 = 5 outer segments; inner DDA crossings ~40 cells total per trace (maxDist ~1400 / ~40 =35 crossings), simple arithmetic. Foes evaluated per outer segment (~5*5=25 evals). So one kRay ~ 35 inner +25 eval ≈ 60 loops. 110 traces = 6600 loops, trivial (<1ms).
- Local goal every 25 ticks: ~80 candidates * foes(12) kLosClear? 80*12=960 LOS * up to 40 samples = 38k tile lookups every 25 ticks -> ~2-3ms on those frames, average fine; maxMs prior 13ms, keep under. Optimize: for each candidate only check LOS to foes within 600px (usually ≤4-5) and step 14px. ~80*4*20=6400 lookups. Good.

kLosClear implementation using DDA or step sampling:
```
function kLosClear(arena,x0,y0,x1,y1) {
 const d=kh(...); const steps=Math.ceil(d/12);
 for i=1..steps-1: const t=kTile(arena, ...); if(t===1||t===2) return false;
 return true;
}
```
Bullet could pass through corner grazing steel between samples; acceptable for exposure heuristic. For kCorridorClear use step 18 and kCircleFree(clearR=19.4) -> for path smoothing few calls only.

kNearestFree used for goal/pickup.

A* implementation reuse prior binary heap but passable excludes brick (`t===1||t===2 continue`), no allowBrick param needed except false always. Zone cost in A*: avoid cells outside safeLim+20 with penalty so path stays in zone. Mud cost 2.5.

Boundary map indices: scenario.mapIndex 4 first. Steel mirror lines collected from grid steel cells. Include boundary lines 0 and W/H. Mirror off arena boundary valid (boundaries reflect). Note lines from individual steel tiles: if a steel block is 2x2 tiles, internal grid lines are listed as mirror lines too, but mirror image across internal line then verified by kRay—if reflection path bounces off outer face at different position, candidate rejected or refined. Add outer hull lines naturally included since tile edges include outer faces. Good.

Ricochet candidate generation mirror math:
For target (tx,ty) and line (axis,pos):
reflect point: axis 0 -> (2*pos - tx, ty); axis 1 -> (tx, 2*pos - ty).
For sequence of lines [L_a, L_b] representing bounce first off L_a then L_b: image = reflect(reflect(target, L_b), L_a). Generate both [a,b] and [b,a] for parallel pairs; for perpendicular pairs reflection composition differs by rotation? Reflection across vertical then horizontal = (2Lx-x, 2Ly-y); reverse = same (both negate) so identical. Generate pairs from combined small list lines subset (e.g. 10 lines: nearest 5 vertical + 5 horizontal to midpoint) and iterate i<j plus parallel reverse -> ~55+10=65 angles per target. Also add 1-bounce lines (10). Total per target ~75, top 2 targets =150 angles + direct + 24 fixed fan angles (in case mirrors miss due to finite wall extents, coarse fan every 15° covers bounces) ~200 traces when heavy search runs. Fine every 12 ticks.

Filter mirror lines distance: compute distance from self to line = |self.x - L| for vertical; require <650; and distance from target to line <650. Sort by dist sum, take 6 vertical +6 horizontal =12 -> pairs 66 + parallel extra 12 + singles 12 =90 per target, 2 targets=180 + coarse 36 =216 traces. Still fast with DDA (~1-2ms). Limit maxDist of kRay for search to bSpeed*bulletLife*0.92 (~1650). Flight time penalty avoids super long bank shots.

Candidate angle dedupe not needed.

Direct intercept angle computation:
```
function kIntercept(sx,sy,tx,ty,vx,vy,sp) { let t=kh(tx-sx,ty-sy)/sp; for 3 iterations... return atan2(...); }
```
Also add direct angles to target current pos (for close fast strafing where lead overshoots?) offsets ±0.03 rad around best direct angle.

Shot scoring utility in kRay:
We pass opts object? To keep function args simple: kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, bonus, baseDmg, segs, lifeT0). If segs provided, push segments with absolute relative times (from now) t0=traveled/bSpeed, t1=(traveled+segLen)/bSpeed. For dodge bullets lifeLeft matters: maxDist = min(remainingLife*bSpeed, 0.65*bSpeed).

hitWeight(d): 
```
let w = d < 21 ? 1.05 - d*0.012 : (d < 34 ? 0.8*(34-d)/13 : 0);
```
At d=0 ->1.05, d=20 ->0.81, d=33 ->0.06.
utility per segment & foe:
`u = w * dmg * (f.hp <= dmg ? 1.9 : (f.hp <= 42 ? 1.3 : 1)) - tMid*3.8;`
Add lock bonus? Pass f.priority multiplier on foe object (f.w = 1 + lockBonus): multiply damage by f.w or add `if (f.id===lockedId) u+=...`. Simpler include f.prio field: utility = w*dmg*f.prio*... - tMid*3.8. Set foe.prio for locked target =1.35.

Track bestU and bestUAim? A trace only returns one angle; we track bestU per angle externally. Trace also returns minD (minimum miss over all segments/foes, storing its bounces,time,id) and firstWall, brick info. If bestU<=0 (no close pass <34), candidate score fallback `-(minD)*0.5 - minTime*2` so we still choose angle pointing near target. Define candidate quality `scoreAngle = tr.bestU > 0 ? tr.bestU + 50 : 20 - tr.minD*1.2 - tr.minTime*3`? Mixing scales: bestU for good direct hit ~14*1.05 - 0.5*3.8 ≈ 13; bounce 2 dmg 23.8*w - flight ~ 20. If bestU<=0 use `-20 - minD` (e.g. minD 15 -> -35, worse than any verified close pass). Good: prefer any angle with predicted pass within 34px over blind pointing; among blind angles use minD.

Store memory.shot = {angle, targetId (best target or primary), score, tick, kind (bounces>0?'rico':'direct')}. In local refine, evaluate candidate angles for memory.shot.targetId foes list [lockedFoe plus maybe others?] If trace checks all foes, shot might accidentally favor a different foe than locked; that's fine (hitting any enemy good), but target lock for aim continuity: pass foes with locked target priority 1.4 and others 1.0.

Turret aim when no verified candidate: aim at locked target intercept angle (or ricochet best angle even if score low from search). Store memory.trackAim = best direct intercept or search best angle so turret keeps pointing toward threat rather than random.

Brick breaking: choose brick along current movement waypoint direction or path next cell if brick? Path never routes through brick now, so brick clearing only needed if map enclosed (unlikely) or to open line of fire to locked target behind thin brick. Could intentionally break brick blocking direct LOS to high value target within 90px? kBlockingBrick checks along locked target angle for brick within 100px before steel; if no shot and brickAim close, break it. Keep brickAim only when `shotScore` poor (no verified hit candidate and minD>40) and brick within 95px and (blocking path or blocking target). Cap turret on brick; once brick gone resume.

Pickups path and goal:
`state.pickups` includes type heal/rapid/shield. Compute best pickup score; compare to tactical goal score with bonus threshold (e.g. pickup chosen if pickupScore > 150 and not zoneUrgent and (hp>25 || type==='heal')). Set goal to pickup position with type tag; revalidate every 15 ticks that pickup still in state.pickups (within 15px). On reaching within 26px pickup auto collected.

Let's structure deliverables.

复盘 content: cite numbers:
- 74 shots 11 hits 14.86%, 0 kills, 140 damage spread over 9 enemies (qwen 56, glm 56? headToHead damageDealt: qwen 56, doubao 28, sol 14, k3-1 14, deepseek 14, minimax 14 =140 across 6 enemies), max 56 = 4 shells, nobody below 7? Kill needs 8 shells (100/14=7.14 ->8) so zero targets below ~44. Ricochet 5 hits /70 damage = 50% of damage from 5/11 hits (those were 14 each? 70/5=14 means ricochetDamage recorded maybe base damage or bounces? Whatever report says ricochet 5 hits 70 damage). In ricochet mode bounces up to 3 with +35% bonus: 1 bounce 18.9, 2 bounces 23.8, 3 bounces 28.7 — bounce shells hit harder, so promote ricochet from fallback to main scoring.
- Death snapshots: all 4 deaths within ~7-35s (survival 20.06s avg, match3 427 ticks=7.1s!), move flips sign between +0.99 and -0.97 within 15 ticks (match4 ticks 915/930/945/960/975/990 alternating ±0.9, stayed at y≈40-59 near top boundary while M4 hit repeatedly from ~130px away; match1 x 512-541, aimAngle jumped from 2.94 to 0.16 etc and fire=false in all listed snapshots).
- 0 pickups all match vs helium 9 / neon 7, pickup values didn't win over scoring or path. zoneDamage 0 good—keep.
- Path allowBrick=true fallback routed through brick; A* fix.

赛后发言 ≤24 chars for in-game say? Section 赛后发言 is lounge post (previous round texts were longer than 24, lounge no strict? Rule says 车载无线电 say 每次最多24字; 「赛后发言」发到休息室. Keep lounge 1-2 short sentences; in code say strings ≤24 Chinese chars (each char counts likely; keep ≤16).

Now write full code carefully and check syntax mentally.

Code plan functions:
- kc, kw, kh
- kTile
- kCircleFree(arena,x,y,r) checks steel & brick (for movement collision, brick blocks tank yes)
- kCorridorClear(arena,x0,y0,x1,y1,r): step ~20, kCircleFree
- kLosClear(arena,x0,y0,x1,y1): step 11 kTile solid 1 or 2
- kNearestFree(arena,x,y,r)
- kNearestCell(arena,x,y,clearR): passable t!=1&&t!=2 and circleFree
- kFindPath(state,sx,sy,gx,gy,clearR): A* passable t!==1&&t!==2, corner cutting prevention for both steel and brick, zone penalty. Returns points array.
- kInterceptAngle
- kRay: implement DDA inner march carefully.

Let's write kRay precisely:

```
function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, bonus, baseDmg, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * 20, py = sy + dy * 20;
  const st0 = kTile(arena, px, py);
  const res = { minD: 9999, minB: 0, minTime: 0, minId: -1, bestU: -1e9, bestId: -1, bestB: 0, bestTime: 0, firstWall: maxDist, brick: false, bx: 0, by: 0 };
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; return res; }
  let traveled = 0, bounces = startBounces, guard = 0;
  while (traveled < maxDist - 0.5 && guard < 320) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 320) {
      const rem = maxDist - (traveled + segLen);
      if (rem <= 0.01) { hitType = 0; break; }
      const c = Math.floor(lx / ts), r = Math.floor(ly / ts);
      let tV = 1e9, tH = 1e9;
      if (dx > 1e-9) { let nx = (c + 1) * ts; if (nx <= lx + 1e-4) nx += ts; tV = (nx - lx) / dx; }
      else if (dx < -1e-9) { let nx = c * ts; if (nx >= lx - 1e-4) nx -= ts; tV = (nx - lx) / dx; }
      if (dy > 1e-9) { let ny = (r + 1) * ts; if (ny <= ly + 1e-4) ny += ts; tH = (ny - ly) / dy; }
      else if (dy < -1e-9) { let ny = r * ts; if (ny >= ly - 1e-4) ny -= ts; tH = (ny - ly) / dy; }
      const tMin = Math.min(tV, tH);
      if (tMin >= rem) {
        segLen += rem; lx += dx * rem; ly += dy * rem; hitType = 0; break;
      }
      vCross = tV <= tH + 1e-5; hCross = tH <= tV + 1e-5; // for exact corner both true? using <= with +1e-5 sets both when equal
      // careful: if tV much smaller, tV<=tH+1e-5 true, hCross tH<=tV+1e-5 false. good.
      const nxCell = c + (vCross ? (dx > 0 ? 1 : -1) : 0);
      const nyCell = r + (hCross ? (dy > 0 ? 1 : -1) : 0);
      let solid = false, brick = false;
      if (nxCell < 0 || nxCell >= arena.cols || nyCell < 0 || nyCell >= arena.rows) solid = true;
      else {
        const t = grid[nyCell][nxCell];
        if (t === 1) solid = true; else if (t === 2) brick = true;
      }
      // if corner diagonal free but orthogonal steel? Ray grazing exact corner rare. Also check orthogonal neighbor if both cross? skip.
      lx += dx * tMin; ly += dy * tMin; segLen += tMin;
      if (solid) { hitType = 1; break; }
      if (brick) { hitType = 2; break; }
      // nudge slightly into next cell
      lx += dx * 0.06; ly += dy * 0.06;
      segLen += 0.06; // approximate, harmless (actually segLen += 0.06*1 length sqrt2 if both ~0.085, negligible)
      if (segLen > rem) segLen = rem;
    }
    if (segLen < 0.01) break;
    // evaluate segment x0,y0 -> dir dx,dy length segLen, starting travel traveled
    const tStart = traveled / bSpeed, dtSeg = segLen / bSpeed;
    if (segs) segs.push({ x0: x0, y0: y0, x1: x0 + dx * segLen, y1: y0 + dy * segLen, t0: tStart, t1: tStart + dtSeg });
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const t0 = tStart;
      let ex = f.x + f.vx * t0, ey = f.y + f.vy * t0;
      if (ex < 20) ex = 20; else if (ex > arena.width - 20) ex = arena.width - 20;
      if (ey < 20) ey = 20; else if (ey > arena.height - 20) ey = arena.height - 20;
      // Also after clamping velocity prediction approximation okay
      const rx = x0 - ex, ry = y0 - ey;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      if (u < 0) u = 0; else if (u > dtSeg) u = dtSeg;
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) { res.minD = d; res.minB = bounces; res.minTime = timeAbs; res.minId = f.id; }
      const w = d < 21 ? 1.06 - d * 0.013 : (d < 34 ? 0.79 * (34 - d) / 13 : 0);
      if (w > 0) {
        const dmg = baseDmg * (1 + bounces * bonus);
        let val = w * dmg * (f.prio || 1);
        if (f.hp <= dmg) val *= 1.65;
        else if (f.hp <= 42) val *= 1.2;
        val -= timeAbs * 3.6;
        if (val > res.bestU) { res.bestU = val; res.bestId = f.id; res.bestB = bounces; res.bestTime = timeAbs; }
      }
    }
    traveled += segLen;
    if (hitType === 0) break;
    if (hitType === 2) { res.brick = true; res.bx = x0 + dx * segLen; res.by = y0 + dy * segLen; break; }
    if (!isFinite(firstWallSet))... // use flag firstWall
```
Track `let firstWall = maxDist, sawWall = false;` set `if (!sawWall) { firstWall = traveled; sawWall=true; }` before traveled += segLen? Distance from start to wall = traveled+segLen (traveled before increment). Do that.

Bounce handling:
```
    traveled += segLen; // careful place after hit evaluation, then for hitType 1:
```
Order: after evaluation, `traveled += segLen; if (hitType===0) break; if (hitType===2){...break;}` then wall:
```
if (!sawWall) { sawWall=true; res.firstWall = traveled; }
bounces++;
if (bounces > maxBounces) break;
if (vCross) dx = -dx;
if (hCross) dy = -dy;
px = (x0 + dx? ...) 
```
Need wall hit coordinates before reflection: wallX = x0 + cos(angle)*segLen? Since dx,dy unchanged during segment, wall point = x0 + dirX*segLen where dirX before flip. Save `const oldDx = dx, oldDy = dy;` then flip, set `px = x0 + oldDx * segLen + dx * 0.4; py = y0 + oldDy * segLen + dy * 0.4;`. Also segLen includes tiny nudges (0.06), close enough. Check new pos tile not solid: if kTile(px,py)===1||2 break. Continue.

One subtlety: `segLen += 0.06` and lx nudged; x0 + oldDx*segLen approximates wall hit within 0.1px. Fine. Better track segment end coordinates `endX, endY` set at inner break; use those for segs and wall pos. Cleaner: store `ex0=x0, ey0=y0`, at inner break have `lx,ly` which equals point before nudge for hits or at maxDist. Set segment endpoint `endX = hitType===0 ? x0+dx*segLen : lx` etc. Use exEnd = x0 + oldDirX*segLen for target geometry (length exact) and wall point px=endX. Nudge error tiny.

Dodge precompute:
For each bullet b with owner!==self.id:
- speed = kh(b.vx,b.vy) (use actual speed not bSpeed in case), angle = atan2(vy,vx), remaining bounces = rules.bounces (b.maxBounces if number), lifeLeft = b.life (state bullet life field seconds remaining? Interface says life; likely remaining life seconds. Clamp lifeLeft between 0.05 and 1.0: `const lifeLeft = typeof b.life==='number' ? b.life : 0.6; const maxDist = Math.min(Math.max(0.05,lifeLeft),0.6)*speed;` If b.life is total lifetime 5s -> maxDist capped 216px (0.6s), good.)
- Call kRay with foes=[] (skip foe loop), startBounces=b.bounces||0, maxBounces=b.maxBounces||rules.bounces, maxDist as above, segs=bulletSegs. Note kRay starts at px=sx+dx*20 for tank muzzle; for existing bullets we must start at exact bullet x,y (inset 0). Add parameter `inset` to kRay (20 for our shots, 0 for dodge bullets).
- kRay with foes=[] loops none, still records segments and stops at maxDist (hitType 0) or after bounces limit. Since maxDist=216, at most a few segments. Good.

Candidate heading bullet check:
Segments from kRay for bullets: each segment t0,t1 relative now (bullet reaches end of segment at t1). For sample time t, find segment with `t >= s.t0 - 0.03 && t <= s.t1 + 0.03`, compute alpha=kc((t-s.t0)/(s.t1-s.t0),0,1), bx=s.x0+(s.x1-s.x0)*alpha. Check distance to candidate pos <34 penalty. Also if bullet is very close (<40px now) even non-overlapping segment boundaries covered by tolerance. Good.

Exposure kLosClear for candidate goals: uses brick too; ricochet can still hit over/around walls but cover still useful against direct.

Ricochet candidate lines precompute:
In init memory mirror lines:
```
memory.vLines=[]; memory.hLines=[];
vSet[0]=vSet[W]=true etc.
```
When choosing lines for target, filter `Math.abs(L-self.x)+Math.abs(L-tg.x) < 1150`? For vertical line L, distances along x. Score = Math.abs(L-self.x)+Math.abs(L-tg.x); pick smallest 5 vertical and 5 horizontal -> 10 lines. Pairs i<j (45) plus parallel ordered reverse: for vertical pairs (i,j both axis 0) also compute swapped order; for horizontal similarly. Build angle list per target:
- direct intercept angle and ±0.03 offsets (3)
- singles: 10 reflect target across line -> 10 angles (+ maybe ±0.012 offsets only for 1-bounce? Skip, local refine handles).
- pairs: 45 unordered + ~20 parallel ordered swaps -> ~65 angles.
- fan: 24 angles step 2π/24 around self? Only when no good ricochet found and heavy search; adds 24 traces. Total per target ~110, top 2 ->220 + refine 8 =228 traces. Each kRay maxDist ~1500 DDA crossings ~40 -> ~9000 iterations on heavy frames. Could approach 5-8ms in JS? Each iteration simple math, 9000 is tiny (<0.5ms typically). Prior maxMs 13 due to kSegClear/kCircleFree everywhere. Still cap top 2 targets and pair lines top 4v+4h=8 lines -> pairs 28 + parallel swaps 12 + singles 8 =48 per target; top 2 =96 + direct ~8 + fan 24 =128 traces. That's safe and covers good angles. Do 4v+4h (lines nearest combined distance), plus allow cached angle refine.

kRay maxDist for shots: min(bSpeed*bulletLife*0.94, 1700). At bSpeed 360, 5s life =1800, use 1680.

Shooting verification kRay on current turret angle with foes array (all top up to 6 foes? Pass all foes so we catch any enemy our barrel is lined up with, but avoid stealing kills? FFA any hit good). Fire threshold:
```
const trNow = kRay(... self.turretAngle ..., inset 20);
let lim = trNow.minB > 0 ? 16.5 : 18.5;
if (trNow.minTime < 0.25) lim += 1.5;
if (trNow.minD < lim && trNow.minTime < bulletLife - 0.05 && trNow.firstWall > 18) fire = true;
```
`firstWall` is maxDist if no wall hit before target—if target hit occurs before wall anyway minD found on segment. firstWall>18 avoids point-blank steel muzzle weirdness; ricochet intentional first bounce at 30px fine. Use firstWall > 22 unless minB===0? If first bounce before hitting enemy minD segment has bounces>=1 so valid. Point blank wall bounce 10px away then hitting enemy is fine too. Just require `trNow.firstWall > 6` (muzzle not buried in steel).

When cooldown ready but no shot yet and brickAim active & aligned -> fire to break brick.

Pickups: memory.pickGoal = {x,y,type} when chosen. Validate each goal refresh by checking state.pickups has matching within 20px. Since pickups disappear on pickup, clear.

Aim angle output smoothing: If we set aimAngle to chosen candidate angle (verified near turret) it's fine. For tracking when no candidate, aim directly at target intercept (no extra smoothing factor causing lag; engine turret rate limits). Avoid jumping between targets: lock target for aim: memory.lockId, lockUntil (tick+45). Select locked foe: if current lock foe alive and tick<lockUntil keep; else pick best target score (prioritize low hp, LOS/rico hittability, proximity). Allow override if another foe hp<=28 and has direct clear LOS while lock foe hp>50? Keep simple: recompute every 30 ticks with switch hysteresis +45 score needed unless current dead. Shot selection still passes all foes to kRay with prio weight on lock target (1.35) so opportunistic hits on others happen without turret thrashing. For direct candidate angles generate for top 3 targets; for ricochet candidates top 2 (prioritize lock target + best other). That naturally concentrates.

Goal scoring low HP and proximity: Match 4 died near boundary y=40 from M4 at distance 130; our low HP cover scoring must penalize enemy proximity <180 heavily and boundary <85 strongly, and not pick rad=0 stay when M4 is 130 away aiming. Candidate cells around self up to radius 300; if M4 has LOS, move away/toward cover. Also A* moves to goal cell.

Local wall repulsion: prior wx,wy pushed away from bricks within 34, combined with goal vector could cause flip. Use modest weight 0.9 and only for d<30.

Move command:
Compute desX,desY from path waypoint (or direct goal). When goal reached (<24) and pickup not pending: tactical hold heading = perpendicular to nearest foe angle plus away from zone edge; desMag ~0.8 (keep moving, no stationary target).
Combine with wall repulsion; normalize.
Candidate 28 headings scored; choose best heading `steerAngle`, smooth via memory.steerSmooth.

Reverse logic: avoid frequent reverse entirely: only use reverse when `|diff|>2.5` and memory.reverse locked for 40 ticks; otherwise turn forward toward target. When reversing and behind is wall (check kCircleFree behind at 24px), switch to forward immediately and turn. This avoids backward ramming walls.

Code length ~700 lines? Aim ~600 concise lines. Ensure no syntax errors. Let's draft mentally sections and write response.

Also notes.md full text update with ricochet rules, round2 lessons, opponent intel updates: helium strongest now (3 wins? Round2 helium won match2,3,4 per standings—yes gemini-helium won 3 of 4 matches in round2! Opponent profile says helium rank1 83.53 3胜 11杀, astra only 1胜. Prior notes said astra 4 wins round1. Update: round2 helium 3胜11杀, neon 12杀0胜, astra 1胜6杀; sol hit rate 42.45%. Our killers round2: hy-4-flash, gemini-helium, kimi-k3-1-pro, minimax-m4 (note user matrix says those four; earlier my notes had glm etc from round1).

Say in code ≤24 chars: tick===2 '钢墙借弹，残血必收' (10 chars). Kill say options short.

Check fire cooldown field: self.cooldown numeric seconds remaining (prior used). Yes.

Memory init on `memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick||0)` — note memory.tick at first frame tick=0, lastTick undefined -> tick < 0 false, inited false triggers. Set memory.lastTick=tick each frame. Brick changes don't alter mirror lines (steel static).

A* path node grid uses current durability? grid tile brick 2 stays until 0 then becomes 0 presumably. Path recalc every 30 ticks adapts.

Let's write kFindPath compact with simple array open list instead of heap? N=504, simple open array with linear min scan could do 504*500=250k ops worst case (~2ms), heap prior code reliable—reuse heap code. Cap expansions 700.

Zone properties: state.zone.active? If zone exists radius always. `const zr = typeof z.radius==='number' ? z.radius : 665.7;` minR from constants.zoneMinRadius||55.

Edge safety: boundary penalty in goal scoring keeps off y=40. Also movement candidate penalty if candidate position at t=0.4 has edgeD<36 (strong).

Write final answer with four sections. Keep 复盘 concise but data-rich. Ensure javascript block complete independent `function think` plus helpers.

## 完整回复

## 复盘与思考
上轮的硬伤不是圈外掉血（zoneDamageTaken=0，这点保留），而是「准星来回跳、车体正负横跳、残血贴墙不换位置」叠加导致的零击杀：
- 74 发仅中 11 发（14.86%），140 点伤害摊在 6 个人身上，最高的 qwen-4-max 和 glm-5-4 也只有 56 点，没有任何人被打进斩杀线，0 杀。反倒是 5 发折射贡献了 70 点伤害（占总伤害一半），上轮折射却只当“无直射时的备胎”。
- 致命快照里火控与走位都在自相矛盾：第 1 局 1140～1228 帧 move 从 -0.88 跳到 +0.53 再跳回 -0.90，aimAngle 在 0.16、2.89、-1.27 之间来回甩，快照内 fire 全为 false；第 4 局 915～990 帧每隔 15 帧 move 在 ±0.9 间翻号，车一直停在 y≈40～59 的上边界死角，被 minimax-m4 从 120～160px 连抽到死，直到 1042 帧阵亡。第 3 局更是 427 帧（7.1 秒）就暴毙。
- 另有两个直接 bug 级倾向：寻路兜底 allowBrick=true 把砖墙当成可通行格子，结果顶着砖墙开；拾取优先级没压过站桩选点评分，全场 0 拾取（helium 9 次、neon 7 次），护盾、血包、极速全没吃到。
- 下一轮 ricochet 弹数上限 3、每跳 +35%：1/2/3 跳伤害变成 18.9 / 23.8 / 28.7。折射不再是添头，而是绕掩体、秒残血的主力手段；同时对手的炮弹也会跳 3 次，只按直线外推躲弹会漏掉拐角飞来的弹。

这版改动：
1. 火控改成“折射与直射同台竞价 + 镜像线候选 + 实测弹道复验”：用格子 DDA 精确模拟钢墙/边界反弹与砖墙吸弹，对镜像一个目标算出 1～2 跳候选角再逐步折射验证；当前 `turretAngle` 实弹轨迹命中误差达标才开火，缓存角度小步跟踪，锁定目标带权重防止炮塔每帧换人。优先把残血打进斩杀线。
2. 移动去振荡：A* 只允许走空格/泥地/加速带（砖墙一律不可穿），目标点至少锁定 30 帧；底盘倒挡加迟滞和最短保持时间，大转角先减速转向不画圈；选点严惩贴边（防 y≈50 死角重演）和近距离被多人同时直视。
3. 主动拿补给：护盾、残血血包、极速给明确高分并提交路径走到拾取半径内，但仍不出安全余量。
4. 躲弹按真实弹道：预先把敌方炮弹未来 0.6 秒（含反弹段）展开成时间段，候选移动方向按未来时间点算与弹体的真实距离扣分。
下场验证：命中率能否从 14.86% 拉到 25%+、折射伤害占比、击杀能否破 0、拾取次数是否大于 0、平均存活能否过 35 秒、贴边 <70px 的滞留时间是否消失。

## 战术笔记
- 规则基线（以 state.rules / constants / modeConfig 当帧值为准）：HP 100，基础弹伤 14，弹速 360，冷却 0.82s（rapid 减半持续 8s），护盾挡 1 发。ricochet 模式 bounces=3、ricochetDamageBonus=0.35：1 跳 18.9、2 跳 23.8、3 跳 28.7，4 跳 33.6（若规则放开）。砖墙 3 耐久吸弹不反弹，钢墙与边界反弹。缩圈 10px/s、初始半径 665.7、最低 55（约 61.1s 到底），圈外 14 点/秒无视护盾；zoneShrinkRate / zoneDamagePerSec / zoneMinRadius 每帧读配置。
- 计分：唯一存活才吃鸡（12 分，超时无胜者首名 9 分），第 2～8 名 8/6/4/3/2/1/1，击杀 +3，有效伤害每 100 +1。残血苟进圈排名分高；但伤害要集中打斩杀，分散磨血既无击杀分又结仇。
- 下一轮地图顺序：折射密室(#4) → 十字要塞(#0) → 砖墙迷宫(#1) → 四象限据点(#3)。不硬编码点位；钢墙占比决定期望交战距离（开阔约 310，复杂约 255，残血拉到 370+），候选点离外边界 <75px 重罚。
- 火控纪律：直射与折射一起比 utility，角度来自镜像反射 + 局部微调，一律经 DDA 实弹轨迹验证；开火只认当前 turretAngle 的轨迹（直射容差约 18.5、折射约 16.5，近距放宽）。锁目标约 45 帧，锁目标权重加成，残血（尤其一炮可收）权重最高；无射手挡路时优先捡盾/血/极速，但不为道具出圈或送人。
- 生存纪律：A* 绝不把砖墙当路；目标 30 帧承诺；底盘倒挡最短锁 40 帧、身后有墙禁倒挡；速度方向平滑。躲弹用子弹自身含反弹的 0.6s 轨迹段，不用直线匀速外推。HP≤45 重罚 LOS 曝光与 160px 内近敌，先断视线/拉距再吃圈中心血包。
- 对手账本更新：第 2 轮 gemini-helium 大爆发（83.53 分、3 胜 11 杀，赢下砖墙迷宫、空旷狙击场、四象限三局），gemini-neon 12 杀 0 胜（收割强），gpt-6-3-astra 上轮四冠本轮仅 1 胜 6 杀（仍爱借墙）。gpt-6-2-sol 命中率 42.45%（最低开火距离约 177px），hy-4-flash 命中 33.33%。本轮收我的四人：hy-4-flash、gemini-helium、kimi-k3-1-pro、minimax-m4；优先不给他们无遮挡直线靶位。

## 赛后发言
折射上限 3 发还加 35% 伤，这轮炮管子借墙拐弯找人，minimax-m4 别再站墙角等我转身了。

```javascript
function kc(v, a, b) { return v < a ? a : (v > b ? b : v); }
function kw(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function kh(x, y) { return Math.sqrt(x * x + y * y); }

function kTile(arena, x, y) {
  if (x < 0 || y < 0 || x >= arena.width || y >= arena.height) return 1;
  return arena.grid[Math.floor(y / arena.tileSize)][Math.floor(x / arena.tileSize)];
}

function kCircleFree(arena, x, y, r) {
  if (x < r || y < r || x > arena.width - r || y > arena.height - r) return false;
  const ts = arena.tileSize;
  const c0 = Math.max(0, Math.floor((x - r) / ts));
  const c1 = Math.min(arena.cols - 1, Math.floor((x + r) / ts));
  const r0 = Math.max(0, Math.floor((y - r) / ts));
  const r1 = Math.min(arena.rows - 1, Math.floor((y + r) / ts));
  const r2 = r * r;
  for (let rr = r0; rr <= r1; rr++) {
    for (let cc = c0; cc <= c1; cc++) {
      const t = arena.grid[rr][cc];
      if (t !== 1 && t !== 2) continue;
      const left = cc * ts, top = rr * ts;
      const qx = kc(x, left, left + ts), qy = kc(y, top, top + ts);
      const dx = x - qx, dy = y - qy;
      if (dx * dx + dy * dy < r2) return false;
    }
  }
  return true;
}

function kCorridorClear(arena, x0, y0, x1, y1, r) {
  const d = kh(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 18));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!kCircleFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r)) return false;
  }
  return true;
}

function kLosClear(arena, x0, y0, x1, y1) {
  const d = kh(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 11));
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    const t = kTile(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
    if (t === 1 || t === 2) return false;
  }
  return true;
}

function kNearestFree(arena, x, y, r) {
  if (kCircleFree(arena, x, y, r)) return { x: x, y: y };
  for (let rad = 20; rad <= 180; rad += 20) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (kCircleFree(arena, px, py, r)) return { x: px, y: py };
    }
  }
  return { x: kc(x, r + 2, arena.width - r - 2), y: kc(y, r + 2, arena.height - r - 2) };
}

function kNearestCell(arena, x, y, clearR) {
  const ts = arena.tileSize, cols = arena.cols, rows = arena.rows;
  const bc = kc(Math.floor(x / ts), 0, cols - 1);
  const br = kc(Math.floor(y / ts), 0, rows - 1);
  for (let rad = 0; rad <= 7; rad++) {
    let best = null, bestD2 = Infinity;
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (rad > 0 && Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = bc + dc, r = br + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        const cx = c * ts + ts * 0.5, cy = r * ts + ts * 0.5;
        if (!kCircleFree(arena, cx, cy, clearR)) continue;
        const d2 = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (d2 < bestD2) { bestD2 = d2; best = { c: c, r: r }; }
      }
    }
    if (best) return best;
  }
  return { c: bc, r: br };
}

function kFindPath(state, sx, sy, gx, gy, clearR, zSafeLim) {
  const arena = state.arena, ts = arena.tileSize, cols = arena.cols, rows = arena.rows, grid = arena.grid;
  const N = cols * rows;
  const st = kNearestCell(arena, sx, sy, clearR), gt = kNearestCell(arena, gx, gy, clearR);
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
    const top = heap[0], ln = heap.pop(), lp = prio.pop();
    if (heap.length > 0) {
      heap[0] = ln; prio[0] = lp;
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
  const h = (c, r) => {
    const dx = Math.abs(c - gt.c), dy = Math.abs(r - gt.r);
    return Math.max(dx, dy) + 0.41 * Math.min(dx, dy);
  };
  push(start, h(st.c, st.r));
  const z = state.zone, zcX = z ? z.x : arena.width * 0.5, zcY = z ? z.y : arena.height * 0.5;
  const dcA = [1, -1, 0, 0, 1, 1, -1, -1], drA = [0, 0, 1, -1, 1, -1, 1, -1];
  let found = false, expand = 0;
  while (heap.length > 0 && expand++ < 800) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const cc = cur % cols, cr = (cur / cols) | 0;
    for (let k = 0; k < 8; k++) {
      const nc = cc + dcA[k], nr = cr + drA[k];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ni = nr * cols + nc;
      if (closed[ni]) continue;
      const t = grid[nr][nc];
      if (t === 1 || t === 2) continue;
      if (k >= 4) {
        const t1 = grid[cr][nc], t2 = grid[nr][cc];
        if (t1 === 1 || t2 === 1 || t1 === 2 || t2 === 2) continue;
      }
      const wx = nc * ts + ts * 0.5, wy = nr * ts + ts * 0.5;
      if (!kCircleFree(arena, wx, wy, clearR)) continue;
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.4 : (t === 4 ? 0.85 : 1));
      const edgeD = Math.min(wx, wy, arena.width - wx, arena.height - wy);
      if (edgeD < 55) cost += 2.5;
      if (z && zSafeLim) {
        const zd = kh(wx - zcX, wy - zcY);
        if (zd > zSafeLim) cost += 12 + (zd - zSafeLim) * 0.2;
      }
      const ng = g[cur] + cost;
      if (ng < g[ni]) { g[ni] = ng; parent[ni] = cur; push(ni, ng + h(nc, nr)); }
    }
  }
  if (!found) return null;
  const cells = [];
  let cur = goal;
  while (cur !== -1) { cells.push(cur); if (cur === start) break; cur = parent[cur]; }
  cells.reverse();
  const pts = [];
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i] % cols, r = (cells[i] / cols) | 0;
    pts.push({ x: c * ts + ts * 0.5, y: r * ts + ts * 0.5 });
  }
  const last = pts.length ? pts[pts.length - 1] : { x: sx, y: sy };
  if (kh(last.x - gx, last.y - gy) > 10 && kCorridorClear(arena, last.x, last.y, gx, gy, clearR)) {
    pts.push({ x: gx, y: gy });
  }
  return pts;
}

function kInterceptAngle(sx, sy, tx, ty, vx, vy, speed) {
  let t = kh(tx - sx, ty - sy) / speed;
  for (let i = 0; i < 3; i++) {
    const px = tx + vx * t, py = ty + vy * t;
    t = kh(px - sx, py - sy) / speed;
  }
  t = kc(t, 0, 2.0);
  return Math.atan2(ty + vy * t - sy, tx + vx * t - sx);
}

// Exact grid DDA with steel/boundary reflection and brick absorption.
// Each free-flight segment between bounces is tested analytically against moving foes.
function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, bonus, baseDmg, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minB: 0, minTime: 0, minId: -1,
    bestU: -1e9, bestId: -1, bestB: 0, bestTime: 0,
    firstWall: maxDist, brick: false, bx: 0, by: 0
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 300) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 300) {
      const rem = maxDist - (traveled + segLen);
      if (rem <= 0.01) { hitType = 0; break; }
      const c = Math.floor(lx / ts), r = Math.floor(ly / ts);
      let tV = 1e9, tH = 1e9;
      if (dx > 1e-9) { let nx = (c + 1) * ts; if (nx <= lx + 1e-4) nx += ts; tV = (nx - lx) / dx; }
      else if (dx < -1e-9) { let nx = c * ts; if (nx >= lx - 1e-4) nx -= ts; tV = (nx - lx) / dx; }
      if (dy > 1e-9) { let ny = (r + 1) * ts; if (ny <= ly + 1e-4) ny += ts; tH = (ny - ly) / dy; }
      else if (dy < -1e-9) { let ny = r * ts; if (ny >= ly - 1e-4) ny -= ts; tH = (ny - ly) / dy; }

      const tMin = Math.min(tV, tH);
      if (tMin >= rem) {
        segLen += rem; lx += dx * rem; ly += dy * rem; hitType = 0; break;
      }
      vCross = tV <= tH + 1e-5;
      hCross = tH <= tV + 1e-5;
      const nxCell = c + (vCross ? (dx > 0 ? 1 : -1) : 0);
      const nyCell = r + (hCross ? (dy > 0 ? 1 : -1) : 0);
      let solid = false, brick = false;
      if (nxCell < 0 || nxCell >= arena.cols || nyCell < 0 || nyCell >= arena.rows) solid = true;
      else {
        const t = grid[nyCell][nxCell];
        if (t === 1) solid = true; else if (t === 2) brick = true;
      }
      lx += dx * tMin; ly += dy * tMin; segLen += tMin;
      if (solid) { hitType = 1; break; }
      if (brick) { hitType = 2; break; }
      lx += dx * 0.06; ly += dy * 0.06;
    }
    if (segLen < 0.01) break;

    const tStart = traveled / bSpeed, dtSeg = segLen / bSpeed;
    const endX = x0 + dx * segLen, endY = y0 + dy * segLen;
    if (segs) segs.push({ x0: x0, y0: y0, x1: endX, y1: endY, t0: tStart, t1: tStart + dtSeg });

    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      let fx = f.x + f.vx * tStart, fy = f.y + f.vy * tStart;
      if (fx < 20) fx = 20; else if (fx > arena.width - 20) fx = arena.width - 20;
      if (fy < 20) fy = 20; else if (fy > arena.height - 20) fy = arena.height - 20;
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      if (u < 0) u = 0; else if (u > dtSeg) u = dtSeg;
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) { res.minD = d; res.minB = bounces; res.minTime = timeAbs; res.minId = f.id; }
      const w = d < 21 ? 1.06 - d * 0.013 : (d < 34 ? 0.79 * (34 - d) / 13 : 0);
      if (w > 0) {
        const dmg = baseDmg * (1 + bounces * bonus);
        let val = w * dmg * (f.prio || 1);
        if (f.hp <= dmg) val *= 1.65;
        else if (f.hp <= 42) val *= 1.2;
        val -= timeAbs * 3.6;
        if (val > res.bestU) { res.bestU = val; res.bestId = f.id; res.bestB = bounces; res.bestTime = timeAbs; }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (hitType === 2) { res.brick = true; res.bx = endX; res.by = endY; break; }

    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
    bounces++;
    if (bounces > maxBounces) break;
    const odx = dx, ody = dy;
    if (vCross) dx = -dx;
    if (hCross) dy = -dy;
    px = x0 + odx * segLen + dx * 0.4;
    py = y0 + ody * segLen + dy * 0.4;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kReflectPt(x, y, axis, pos) {
  return axis === 0 ? { x: 2 * pos - x, y: y } : { x: x, y: 2 * pos - y };
}

function kAngleQuality(tr) {
  if (tr.bestU > -100) return 100 + tr.bestU;
  return -tr.minD - tr.minTime * 2.5;
}

function think(state, memory) {
  const rules = state.rules || {}, constants = state.constants || {}, modeCfg = state.modeConfig || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0, dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 3;
  const bonus = typeof modeCfg.ricochetDamageBonus === 'number' ? modeCfg.ricochetDamageBonus :
                (typeof constants.ricochetDamageBonus === 'number' ? constants.ricochetDamageBonus : 0.35);
  const baseDmg = rules.damage || 14;
  const bulletLife = constants.bulletLifeSec || 5;
  const selfR = self.radius || constants.tankRadius || 18;
  const clearR = selfR + 1.7;
  const shrinkRate = constants.zoneShrinkRate || modeCfg.zoneShrinkRate || 10;
  const zoneMinR = constants.zoneMinRadius || 55;
  const shotMaxDist = Math.min(1700, bSpeed * bulletLife * 0.94);
  const passableLinesInit = { v: true };

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999; memory.goalHp = self.hp;
    memory.pickGoal = null; memory.goalIsPickup = false;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.smoothSteer = self.angle || 0; memory.lastSteer = self.angle || 0;
    memory.reverse = false; memory.revLockUntil = 0;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.unstickUntil = -1; memory.unstickAngle = 0;
    memory.enemyTrack = {};
    memory.lastMove = 0; memory.brickUntil = -1;
    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    let steel = 0;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] === 1) {
          steel++;
          vSet[c * arena.tileSize] = true; vSet[(c + 1) * arena.tileSize] = true;
          hSet[r * arena.tileSize] = true; hSet[(r + 1) * arena.tileSize] = true;
        }
      }
    }
    memory.vLines = Object.keys(vSet).map(Number).sort((a, b) => a - b);
    memory.hLines = Object.keys(hSet).map(Number).sort((a, b) => a - b);
    memory.steelFrac = steel / (arena.cols * arena.rows);
    memory.openMap = memory.steelFrac < 0.11;
    memory.cells = [];
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        const cx = c * arena.tileSize + arena.tileSize * 0.5, cy = r * arena.tileSize + arena.tileSize * 0.5;
        if (kCircleFree(arena, cx, cy, clearR)) memory.cells.push({ x: cx, y: cy, mud: t === 3, boost: t === 4 });
      }
    }
  }
  memory.lastTick = tick;

  const z = state.zone || { x: arena.width * 0.5, y: arena.height * 0.5, radius: 665.7 };
  const zR = typeof z.radius === 'number' ? z.radius : 665.7;
  const zDist = kh(self.x - z.x, self.y - z.y);
  const zMargin = kc(zR * 0.24, 22, Math.min(72, shrinkRate * 2.2 + 26));
  const safeLim = Math.max(16, Math.min(zR - 18, zR - zMargin, zR - shrinkRate * 2.2 - 16));
  const zoneUrgent = zDist > zR - 26 || zDist > safeLim + 34;

  // Enemy velocity smoothing and per-target scoring.
  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    let vx = e.vx || 0, vy = e.vy || 0;
    const tr = memory.enemyTrack[e.id];
    let svx = vx, svy = vy;
    if (tr) {
      const dtSec = Math.max(dt, (tick - tr.tick) * dt);
      const mx = (e.x - tr.x) / dtSec, my = (e.y - tr.y) / dtSec;
      svx = vx * 0.65 + mx * 0.35;
      svy = vy * 0.65 + my * 0.35;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 112) { svx = svx / sp * 112; svy = svy / sp * 112; }
    const d = kh(e.x - self.x, e.y - self.y);
    const leadScale = kc(0.9 - d / 3200, 0.72, 0.9);
    const lvx = svx * leadScale, lvy = svy * leadScale;
    const aim = kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed);
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    let score = (100 - kc(e.hp, 0, 100)) * 2.4 + kc(560 - d, -180, 560) * 0.22;
    if (e.hp <= 28) score += 110;
    if (e.hp <= 45) score += 45;
    if (e.shield) score -= 30;
    if (los) score += 45; else score -= 20;
    if (threatAim < 0.24 && d < 560) score += 45;
    if (e.id === memory.lockId) score += 65;
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: e.hp || 100, shield: e.shield || 0,
      raw: e, d: d, aim: aim, los: los, turret: turret, score: score, prio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);
  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || (tick >= memory.lockUntil && foes.length && foes[0].id !== locked.id && foes[0].score > locked.score + 25)) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 45; }
  }
  for (let i = 0; i < foes.length; i++) {
    foes[i].prio = (locked && foes[i].id === locked.id) ? 1.42 : (foes[i].hp <= 30 ? 1.3 : 1.0);
  }
  const rayFoes = foes.slice(0, 7);

  // Precompute incoming bullet trajectories including bounces for 0.6s ahead.
  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' ? Math.max(0.05, Math.min(0.6, b.life)) : 0.6;
    const maxD = Math.min(0.62 * sp, lifeLeft * sp);
    const maxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, maxB, b.bounces || 0, [], sp, bonus, baseDmg, 0, bulletSegs);
  }

  // Fire-control: candidate angles evaluated by real multi-bounce trajectory.
  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9, bestShotTarget = locked ? locked.id : -1;
  const evalAngles = (angles, tag) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, bonus, baseDmg, 20, null);
      const q = kAngleQuality(tr);
      if (q > bestQ) {
        bestQ = q; bestAngle = a;
        bestShotTarget = tr.bestId >= 0 ? tr.bestId : (tr.minId >= 0 ? tr.minId : (tag || (locked ? locked.id : -1)));
      }
    }
  };

  const shotInvalid = !memory.shot || tick - memory.shot.tick > 14 ||
    (memory.shot.bestQ < 95 && tick - memory.lastHeavySearch >= 10);
  if (shotInvalid) {
    memory.lastHeavySearch = tick;
    const angles = [];
    const directTargets = foes.slice(0, 4);
    for (let i = 0; i < directTargets.length; i++) {
      const tg = directTargets[i];
      angles.push(tg.aim, tg.aim + 0.028, tg.aim - 0.028);
    }
    if (maxBounces >= 1) {
      const ricoTargets = [];
      if (locked) ricoTargets.push(locked);
      for (let i = 0; i < foes.length && ricoTargets.length < 2; i++) {
        if (!ricoTargets.some(t => t.id === foes[i].id)) ricoTargets.push(foes[i]);
      }
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const tx = tg.x + tg.vx * 0.25, ty = tg.y + tg.vy * 0.25;
        const pickLines = (lines, pos) => {
          const arr = lines.map(L => ({ L: L, s: Math.abs(L - pos) + Math.abs(L - self.x) * 0.8 }))
            .filter(o => o.L >= -1 && Math.abs(o.L - pos) < 680)
            .sort((a, b) => a.s - b.s).slice(0, 4);
          return arr.map(o => o.L);
        };
        const vs = pickLines(memory.vLines, tx), hs = pickLines(memory.hLines, ty);
        const lines = [];
        for (let i = 0; i < vs.length; i++) lines.push({ axis: 0, pos: vs[i] });
        for (let i = 0; i < hs.length; i++) lines.push({ axis: 1, pos: hs[i] });
        for (let i = 0; i < lines.length; i++) {
          const p1 = kReflectPt(tx, ty, lines[i].axis, lines[i].pos);
          angles.push(Math.atan2(p1.y - self.y, p1.x - self.x));
        }
        for (let i = 0; i < lines.length; i++) {
          for (let j = i + 1; j < lines.length; j++) {
            const pb = kReflectPt(tx, ty, lines[j].axis, lines[j].pos);
            const pa = kReflectPt(pb.x, pb.y, lines[i].axis, lines[i].pos);
            angles.push(Math.atan2(pa.y - self.y, pa.x - self.x));
            if (lines[i].axis === lines[j].axis) {
              const pb2 = kReflectPt(tx, ty, lines[i].axis, lines[i].pos);
              const pa2 = kReflectPt(pb2.x, pb2.y, lines[j].axis, lines[j].pos);
              angles.push(Math.atan2(pa2.y - self.y, pa2.x - self.x));
            }
          }
        }
      }
      for (let i = 0; i < 24; i++) angles.push(i * Math.PI / 12 + 0.065);
    }
    evalAngles(angles, locked ? locked.id : -1);
    memory.shot = { angle: bestAngle, targetId: bestShotTarget, tick: tick, bestQ: bestQ };
  } else {
    // Fine tracking around cached bank/direct solution plus fresh direct lead for locked target.
    const local = [memory.shot.angle, memory.shot.angle + 0.01, memory.shot.angle - 0.01,
      memory.shot.angle + 0.025, memory.shot.angle - 0.025];
    evalAngles(local, memory.shot.targetId);
    if (locked) evalAngles([locked.aim], locked.id);
    memory.shot = { angle: bestAngle, targetId: bestShotTarget, tick: tick, bestQ: bestQ };
  }

  // Strategic anchor goal + pickups, committed to avoid 15-frame thrashing.
  const pickups = state.pickups || [];
  if (memory.pickGoal && memory.goalIsPickup) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 18);
    if (!still) { memory.goalTick = -999; memory.pickGoal = null; }
  }

  const goalExpired = memory.goalX === null || tick - memory.goalTick >= 32 ||
    Math.abs(self.hp - memory.goalHp) >= 12 || (zoneUrgent && tick - memory.goalTick >= 8);
  if (goalExpired) {
    memory.goalTick = tick; memory.goalHp = self.hp;
    let bestPickup = null, bestPickupVal = 135;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (kh(p.x - z.x, p.y - z.y) > safeLim + 8) continue;
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 640) continue;
      let val = 0;
      if (p.type === 'heal') val = self.hp < 95 ? (140 + (100 - self.hp) * 7.5) : 20;
      else if (p.type === 'shield') val = self.shield ? 15 : 330;
      else if (p.type === 'rapid') val = self.rapid ? 60 : 215;
      val -= pd * 0.62;
      for (let j = 0; j < foes.length; j++) {
        const fd = kh(foes[j].x - p.x, foes[j].y - p.y);
        if (fd < 110) val -= (110 - fd) * 1.2 + 40;
      }
      if (val > bestPickupVal) { bestPickupVal = val; bestPickup = p; }
    }

    let gx = null, gy = null, isPick = false;
    if (bestPickup && !zoneUrgent && !(self.hp <= 26 && bestPickup.type !== 'heal')) {
      const np = kNearestFree(arena, bestPickup.x, bestPickup.y, clearR);
      gx = np.x; gy = np.y; isPick = true;
      memory.pickGoal = { x: gx, y: gy, type: bestPickup.type };
    } else {
      memory.goalIsPickup = false;
      const lowHp = self.hp <= 45;
      const expW = self.hp <= 35 ? 720 : (lowHp ? 470 : 210);
      const desiredRange = lowHp ? 375 : (memory.openMap ? 305 : 255);
      let bestS = Infinity, bestPt = null;

      const consider = (px, py, isCur) => {
        if (!kCircleFree(arena, px, py, clearR)) return;
        const zd = kh(px - z.x, py - z.y);
        const zFutureLim = Math.max(14, Math.min(safeLim, zR - shrinkRate * 2.5 - 16));
        let s = kh(px - self.x, py - self.y) * 0.32;
        if (zd > zFutureLim) s += (zd - zFutureLim) * 36 + 900;
        const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
        if (edgeD < 80) s += (80 - edgeD) * 7.5;
        const ct = kTile(arena, px, py);
        if (ct === 3) s += 95;
        if (ct === 4) s -= 25;

        let nearF = Infinity, nearSteel = 999;
        for (let j = 0; j < foes.length; j++) {
          const f = foes[j];
          const fd = kh(f.x - px, f.y - py);
          if (fd < nearF) nearF = fd;
          if (fd < 175) s += (175 - fd) * (lowHp ? 6.5 : 3.4);
          if (fd > 660) continue;
          if (kLosClear(arena, f.x, f.y, px, py)) {
            const cf = fd < 420 ? (420 - fd) / 420 : 0;
            let ex = expW * (0.45 + cf);
            const diff = Math.abs(kw(Math.atan2(py - f.y, px - f.x) - f.turret));
            if (diff < 0.26) ex *= 1.55;
            s += Math.min(ex, expW * 1.8);
          }
        }
        // Nearby steel is useful cover/bank material, but don't press against it.
        const ts = arena.tileSize;
        const cc = Math.floor(px / ts), rr = Math.floor(py / ts);
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nc = cc + dc, nr = rr + dr;
            if (nc < 0 || nr < 0 || nc >= arena.cols || nr >= arena.rows) continue;
            if (arena.grid[nr][nc] !== 1) continue;
            const qx = kc(px, nc * ts, (nc + 1) * ts), qy = kc(py, nr * ts, (nr + 1) * ts);
            const sd = kh(px - qx, py - qy);
            if (sd < nearSteel) nearSteel = sd;
          }
        }
        if (nearSteel < 27) s += (27 - nearSteel) * 5;
        else if (nearSteel < 95) s -= 28;

        if (locked) {
          const pd = kh(locked.x - px, locked.y - py);
          s += Math.abs(pd - desiredRange) * (lowHp ? 0.42 : 0.62);
          if (!lowHp && kLosClear(arena, px, py, locked.x, locked.y)) s -= 65;
        } else {
          s += zd * 0.5;
        }
        if (memory.goalX !== null) s += kh(px - memory.goalX, py - memory.goalY) * (isCur ? 0.05 : 0.3);
        if (s < bestS) { bestS = s; bestPt = { x: px, y: py }; }
      };

      for (let i = 0; i < memory.cells.length; i++) {
        const c = memory.cells[i];
        const dSelf = kh(c.x - self.x, c.y - self.y);
        if (dSelf > (lowHp ? 420 : 340)) continue;
        consider(c.x, c.y, false);
      }
      if (memory.goalX !== null) consider(memory.goalX, memory.goalY, true);
      consider(self.x, self.y, false);
      if (bestPt) { gx = bestPt.x; gy = bestPt.y; }
      else { gx = self.x; gy = self.y; }
    }

    const zdx = gx - z.x, zdy = gy - z.y, zdl = kh(zdx, zdy) || 1;
    if (zdl > safeLim) { gx = z.x + zdx / zdl * safeLim; gy = z.y + zdy / zdl * safeLim; }
    const fnp = kNearestFree(arena, gx, gy, clearR);
    memory.goalX = fnp.x; memory.goalY = fnp.y;
    memory.goalIsPickup = isPick;
    memory.path = null;
  }

  // Path maintenance and waypoint following.
  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  const directOK = kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
  let tvx = 0, tvy = 0, desMag = 1;
  if (goalD > 20) {
    if (directOK && goalD < 230) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = memory.lastPGX === undefined || kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 40;
      if (!memory.path || tick - memory.pathTick > 30 || goalMoved || memory.pathIdx >= memory.path.length) {
        memory.path = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, clearR, safeLim + 20);
        memory.pathIdx = 0; memory.pathTick = tick;
        memory.lastPGX = memory.goalX; memory.lastPGY = memory.goalY;
      }
      const path = memory.path;
      if (path && path.length) {
        while (memory.pathIdx < path.length - 1 && kh(path[memory.pathIdx].x - self.x, path[memory.pathIdx].y - self.y) < 24) memory.pathIdx++;
        if (memory.pathIdx + 1 < path.length &&
            kCorridorClear(arena, self.x, self.y, path[memory.pathIdx + 1].x, path[memory.pathIdx + 1].y, clearR)) {
          memory.pathIdx++;
        }
        const wp = path[Math.min(memory.pathIdx, path.length - 1)];
        const wd = kh(wp.x - self.x, wp.y - self.y) || 1;
        tvx = (wp.x - self.x) / wd; tvy = (wp.y - self.y) / wd;
      } else {
        tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
      }
    }
  } else {
    desMag = 0.82;
    if (locked) {
      const a = Math.atan2(self.y - locked.y, self.x - locked.x) + Math.PI * 0.5;
      const flip = Math.floor(tick / 110) % 2 ? -1 : 1;
      tvx = Math.cos(a) * flip; tvy = Math.sin(a) * flip;
      if (zDist > safeLim * 0.82) { tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1); }
    } else {
      tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1);
    }
  }
  if (zoneUrgent) {
    tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1); desMag = 1;
  }

  // Gentle wall repulsion.
  let wx = 0, wy = 0;
  const ts = arena.tileSize;
  const cc0 = kc(Math.floor(self.x / ts) - 1, 0, arena.cols - 1), cc1 = kc(Math.floor(self.x / ts) + 1, 0, arena.cols - 1);
  const rr0 = kc(Math.floor(self.y / ts) - 1, 0, arena.rows - 1), rr1 = kc(Math.floor(self.y / ts) + 1, 0, arena.rows - 1);
  for (let r = rr0; r <= rr1; r++) {
    for (let c = cc0; c <= cc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const left = c * ts, top = r * ts;
      const qx = kc(self.x, left, left + ts), qy = kc(self.y, top, top + ts);
      let dx = self.x - qx, dy = self.y - qy, d = kh(dx, dy);
      if (d < 29) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (29 - d) / 29 * 0.95;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  let desX = tvx * desMag + wx, desY = tvy * desMag + wy;
  const dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(memory.smoothSteer); desY = Math.sin(memory.smoothSteer); }
  else { desX /= dl; desY /= dl; }
  const desiredAngle = Math.atan2(desY, desX);

  // Heading selection with multi-bounce bullet dodging and zone/edge safety.
  let steerAngle = desiredAngle, bestHScore = -Infinity;
  const times = [0.09, 0.2, 0.34, 0.5];
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 4.2;
    if (!kCircleFree(arena, self.x + ca * 22, self.y + sa * 22, clearR)) s -= 90;
    if (!kCircleFree(arena, self.x + ca * 46, self.y + sa * 46, clearR)) s -= 26;
    if (Math.abs(kw(a - memory.smoothSteer)) < 0.25) s += 0.5;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * 98 * t, py = self.y + sa * 98 * t;
      const zd = kh(px - z.x, py - z.y);
      const lim = Math.max(10, zR - shrinkRate * t - 22);
      if (zd > lim) s -= (zd - lim) * (zoneUrgent ? 1.6 : 0.7) + 4;
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < 32) s -= (32 - edgeD) * 0.8;
      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.025 || t > sg.t1 + 0.025) continue;
        const span = Math.max(1e-4, sg.t1 - sg.t0);
        const al = kc((t - sg.t0) / span, 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 36) {
          const w = ti <= 1 ? 34 : 18;
          s -= ((36 - bd) / 36) * w;
        }
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  // Stuck recovery (displacement-based) without persistent oscillation.
  if (tick - memory.checkTick >= 28) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 11 && desMag > 0.35) {
      memory.unstickUntil = tick + 32;
      memory.unstickAngle = Math.atan2(z.y - self.y, z.x - self.x) + (tick % 4 < 2 ? 0.9 : -0.9);
      memory.path = null; memory.reverse = false;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.unstickUntil) steerAngle = memory.unstickAngle + Math.sin(tick * 0.12) * 0.35;
  memory.smoothSteer += kc(kw(steerAngle - memory.smoothSteer), -0.18, 0.18);
  steerAngle = memory.smoothSteer;

  // Brick breaking only when it blocks path or a close shot and no good shell exists.
  let brickAim = null;
  const shotGood = memory.shot && memory.shot.bestQ > 92;
  if (!shotGood) {
    const checkB = (ang) => {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      for (let d = 24; d <= 92; d += 6) {
        const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
        if (t === 1) return null;
        if (t === 2) return Math.atan2(py - self.y, px - self.x);
      }
      return null;
    };
    brickAim = checkB(steerAngle);
    if (!brickAim && locked && locked.d < 260) brickAim = checkB(locked.aim);
  }

  const curTurret = self.turretAngle || 0;
  let outAim = bestAngle;
  let fire = false;
  const cd = self.cooldown || 0;
  const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, bonus, baseDmg, 20, null);
  if (cd <= 0.036) {
    let lim = trNow.minB > 0 ? 16.5 : 18.5;
    if (trNow.minTime < 0.25) lim += 1.4;
    if (trNow.minD < lim && trNow.minTime < bulletLife - 0.08 && trNow.firstWall > 7) {
      fire = true;
    } else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.05) {
      fire = true;
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 85)) outAim = brickAim;

  // Chassis steering with reverse hysteresis and anti-oscillation locks.
  const curAngle = self.angle || 0;
  let diff = kw(steerAngle - curAngle);
  if (!memory.reverse) {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 26, self.y - Math.sin(curAngle) * 26, clearR);
    if (Math.abs(diff) > 2.45 && tick >= memory.revLockUntil && backFree) {
      memory.reverse = true; memory.revLockUntil = tick + 40;
    }
  } else {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 26, self.y - Math.sin(curAngle) * 26, clearR);
    if ((Math.abs(diff) < 1.5 || !backFree) && tick >= memory.revLockUntil - 25) {
      memory.reverse = false; memory.revLockUntil = tick + 30;
    } else if (tick >= memory.revLockUntil + 40) {
      memory.reverse = false; memory.revLockUntil = tick + 30;
    }
  }
  const targetCh = memory.reverse ? steerAngle + Math.PI : steerAngle;
  const dc = kw(targetCh - curAngle);
  const turn = kc(dc * 3.2, -1, 1);
  let move = (memory.reverse ? -1 : 1) * kc(Math.cos(dc) * 1.15, 0.28, 1);
  if (Math.abs(dc) > 1.15) move *= 0.5;
  move *= desMag < 0.5 ? 0.75 : 1;
  if (tick < memory.unstickUntil) move = memory.reverse ? -0.7 : 0.85;

  const out = {
    move: kc(move, -1, 1),
    turn: turn,
    aimAngle: outAim,
    fire: fire
  };

  let say = '';
  if (tick === 2) say = '钢墙借弹，残血必收';
  if ((self.kills || 0) > (memory.prevKills || 0)) {
    const lines = ['这发借墙，收下了', '反弹到账，下一位', '锁残血，不空放'];
    say = lines[((self.kills || 1) - 1) % lines.length];
  }
  memory.prevKills = self.kills || 0;
  if (say) out.say = say;
  return out;
}
```