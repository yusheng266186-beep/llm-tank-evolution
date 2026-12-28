We need deliver Chinese review, notes, public comment, full controller code. Must not tools/read files. Need carefully analyze bugs in prior code and tactical requirements. Critical errors:
- `enemies.lengthNear !== 0` ReferenceError enemies undefined line lowHp. lowHp unused, remove.
- death snapshots show command `{move:0, turn:0, fire:false}` from tick ~480, 1620, 525 despite controller normally move >=0.62. That strongly suggests runtime exception before return caused prior command retained/zero? Yes ReferenceError enemies at lowHp occurs every frame? Why only from certain tick? `lowHp = self.hp <= maxHp*0.34 && enemies.lengthNear !==0`; JS short-circuit means only evaluates undefined when hp<=34! Once hp drops <=34 (hp 30,16,2), ReferenceError thrown every frame, bot stops receiving commands, stays frozen and dies. That's a huge finding directly explaining deaths at hp<=34! Death snapshots: match1 hp 30 at tick 480 speed 0 move 0, match2 hp 30 at 1620 speed 0, match4 hp 30 tick 525 speed 0. Excellent review point. Fix undefined enemies, never stop moving on low HP, retreat/kite and dodge. Real measured numbers: 67 shots 28 hit 41.79%, 368 damage, 2 kills, 3 deaths avg survival 14.89s, stuck 3.61%. Deaths all froze at 30hp due bug. Can mention three deaths at hp<=30 all command move 0 from tick 480 etc, cost survival. And match 4 569 frames death, 140 dmg, hill 3.58, loss.

Next mode squad4 3v3v3v3, 4 teams, allies same team only. `enemyTeam = self.team === 'blue' ? 'red' : 'blue'` invalid for 4 teams! Need compute max rival team score / enemy teams properly. Hill win condition teamScores[myTeam] first to 100 or last alive. Multi-team contested stops scoring. Need implement team-focused squad4 tactics per team private decision:
- Gemini helium captain: mid lane control, watch 18s shift and low HP, grab heal (560,360) (captain gets heal, not us).
- Kimi (me): open flank anti-stuck, long-range finishing, nearby shield (220,360) or rapid (900,360) depending spawn side/distance, no solo feeding.
- Qwen: stick near captain half-position, enter hill after enemies fight to capture/score/protect.
- Focus: teammates lock low HP, avoid single bounce (avoid bank shots? "防单次反弹" likely avoid getting hit by single bounce or avoid single bounce shots? They say "集火：同锁残血，防单次反弹。" Could mean focus low hp and beware ricochet, or avoid single-bounce? We can focus low HP and prioritize direct fire, limit ricochet risky shots. We should implement allied focus coordination via radio codes.)
- Radio codes: 1=focus fire, 2=capture point, 3=retreat survive, T=2 sec early rotate. Also read allies say for 1,2,3,T; and emit codes on cooldown, <=24 chars. Previous codes 红顶断转 should transition to captain's 1/2/3/T. Use say e.g. '1' or '1集火', '2占点', '3撤退', 'T转点'. Team private chat don't leak public? Radio say floats turret/public? They said don't relay private chat to public channel. Codes are fine. Don't repeat private details in public 赛后发言.

Need design robust standalone controller under 16ms. Previous A* + kRay many angles heavy maxMs 3.47 okay. We can build cleaner controller ~800-1000 lines? Keep full robust. Need avoid bugs and validate syntax mentally. We have huge token budget but response should concise outside code.

Let's thoroughly design controller for squad4 KOTH with full map vision (`enemies` visible all since vision 0). Four maps. No zone damage (`shrinking=false`). Still handle zone if active.

Key scoring:
- Win by hill team score 100 or sole surviving team. Last alive bonus +1, effective contribution needed. Team placement: if winning team exists others ranked by team hill score, alive count, kills, damage -> runner-up +3 if effective contributor. Personal raw points: kills*3 + damage/100 + personalHill/25; plus win +8 (+1 alive), runner-up +3, etc. So survival and hill capture and damage all matter. Last alive not win unless team hill highest? Rules: 全歼敌队唯一存活队 wins, or team hill 100. Timeout unique top team hill wins. If team wiped early, no win.

Strategy squad4:
- 12 tanks, 3 per team, friendly fire off. 4 teams spawn quadrants, rotate spawn seats. Hill center initially, moves every 18s. Opening: enemies converge to center, avoid 3-team meat grinder initially? Captain says opening let enemies drain, grab shield/rapid en route. Kimi flank open area, take shield if west or rapid if east (whichever closer along flank route, distance weighted), arrive near hill ring (~hr+45 to 90) or inside edge depending contest and team scores. Captain and Qwen anchor closer center, Kimi flank at offset angle ~ perpendicular to captain direction so crossfire, not all stacked. We can determine captain via known botId `gemini-helium` if present ally, else nearest/highest hillScore ally. Position relative to captain: flank angle offset ±65–85 degrees from vector captain->hill, radius around hr-15 to hr+45 depending threat. Avoid sitting stationary target; orbit within hill or edge strafing.

- Hill scoring mechanics: our team gets 10/s only if we are inside hill and no enemies inside? Wording: 车心入圈独占每队每秒+10; 多队争夺停分，单队独占按固定速率得分. "独占" might mean only one team in circle (allies of same team fine). Prior code assumed `enemiesIn===0` (other teams) for our score, and enemySoloScoring when `enemiesIn>0 && ourIn===0` — in squad4 enemySoloScoring needs count distinct enemy teams inside! If 2+ enemy teams inside, contested no one scores; only interrupt single-team scoring when a rival team is alone. Very important. Compute `teamsInHill` map including self.team. `activeScoringTeam` if teamsIn size===1. If another single team scoring -> contest urgent (enter circle to stop their points) especially if their score leading/close to 100 or no ally likely entering soon. If multiple enemy teams inside -> contested already, no rush to jump in; hold ring/flank and farm enemies inside / wait until one team left or our allies go in. If our team sole team inside -> stay in circle (winSoon etc). If our team + enemies inside -> contested; high HP can stay inside, low HP or outnumbered step to cover just outside (stops scoring anyway if enemy inside and we outside? If enemies alone inside they score, so must decide).

Target 100 at 10/s = 10 sec exclusive scoring. Track `rivalMaxScore`, `myScore`. Team win proximity: if rival >= 82 urgent interrupt. If myScore high, defend. Also `hill.contested` flag available.

- Hill prediction: nextShiftTick gives exact shift time; location prediction sequence unreliable (could random or preset pattern). Prior kPredictNextHill guesses mirror. Better only pre-rotate modestly toward predicted next hill in last 2 sec (`T`), not leave current scoring hill early unless our team isn't scoring or rival leading. Captain says T=提前2秒转点. We can predict via observed sequence and otherwise candidate ring offsets, blend 0.45 at <=2 sec when safe.

- Target selection & fire control:
  - Focus fire: lock target ID shared? Allies can't share memory, can broadcast say `"1 <target short>"`? say max24, botIds long. Radio `1` plus target selection heuristic (lowest hp enemy visible / in hill / near our team centroid). Teammates also receiving `1` choose common target: lowest effective HP (`hp + shield*14` or shield flag) weighted by proximity to team centroid and captain, and hill threat. Also if we emit `1` with target name? Captain's code 1=集火, allies read '1'. Keep target score prioritizing low hp, close to our team centroid, in hill, line of sight, threat aiming at us/captain, recent attacker? Track damage? Self.hit/flash maybe.
  - Avoid single-bounce risk: prioritize direct LOS shots; bank shots only when direct path blocked and bank angle verified with strict ray, lower priority and don't fire from near wall (firstWall>40). Also enemy ricochet avoidance via bullet segments (already kRay for enemy bullets with bounces).
  - Fire only when current turret ray confirms hit: bestD <= hitR - 0.8 (hitR radius+3 bullet radius, tank radius 18, bullet 3 -> collision 21; prior used r+3.2=21.2 and bestR-1.2 =>20, conservative). Ensure not shooting steel walls at close muzzle, and ray.bestId is enemy (we pass only enemies so fine). No friendly fire anyway. Brick: only shoot brick if blocking our path or target within 300 and brick close along aim and cooldown ready, and line not steel. Avoid wasting 5.97% shots on walls. Fire rate quality: 67 shots 28 hit 41.79%, aim for >45%. Only shoot when cooldown<=0.03 and ray bestD <= hitR-2 or target stationary & low d. Account turret turn rate 6.5 rad/s and angle diff: return aimAngle target, fire when abs(angleDiff(curTurret,bestAim)) < 0.035 (ray from curTurret handles). Also avoid firing while target aim angle differs hugely and tank muzzle near wall.
  - Lead target velocity and smooth velocity. kRay already models moving targets relative to bullet. Intercept candidate for each foe; search around locked.aim and bank angles. Turret rotation rate: since kRay evaluates candidate angles, bestAngle can jump; better restrict or still fire only when curTurret trajectory good. Current trNow checks actual curTurret ray and can hit any target along it -> good opportunistic firing! Even if not locked target, shooting enemy in crosshair is great. Use `trNow.bestId>=0 && bestD <= bestR-1.0` and firstWall > 35 if bounce. Also verify expected hit isn't blocked? kRay handles walls.
  - `kRay` in prior had subtle bug: target position updated per segment by `tStart` plus relative motion `rvx = dx*bSpeed - f.vx`, good. At bounce, `tStart` correct. `vCross/hCross` from last loop okay. Reflection position update uses `x0+odx*segLen` where x0 was segment start yes.
  - Keep ray code mostly proven. Fix firstWall and bounce indicator; add `minB` or use firstWall. Only bank shots when direct LOS blocked and bank quality strong, ray firstWall far enough. "防单次反弹" maybe enemy single-bounce: dodge segments includes bounces already.

- Dodge bullets:
  - Previous freeze bug fixed. Dodge must not override movement into walls or out of hill excessively. Candidate steering 32 directions with lookahead times [0.06,0.14,0.24,0.36,0.5,0.65], predict self position at speed (~105) and bullet segments; penalty by distance to segment at time t. Note bullet segments built as segments with t0,t1 absolute relative now. In prior kRay for enemy bullets pushed `{t0,t1}` relative times and checked t against [t0,t1], good.
  - Also check candidate direction immediate wall clearance and reverse moves. Allow move in [-1,1] when escape/reverse needed, instead of always positive 0.62. Chassis turn rate 3.8 rad/s; if steering diff >1.9 rad, reverse (`move=-0.85`, turn computed appropriately for reverse? In tank physics move negative reverses along chassis heading, turn sign often chassis turn independent of move. Safer turn diff*3.2 and move positive after turning, or reverse straight with turn small). We can implement reverse when desired dir is behind (`abs(diff)>2.25`) and rear clear, `move=-0.9`, `turn=clamp(-diff*2.5?)`. Usually differential drive turn command rotates chassis regardless move sign. Use `turn = clamp(diff*3.0,-1,1)` and `move = abs(diff)>2.35 ? -0.85 : clamp(0.55+0.45*cos(diff),0.45,1)`. If reversing while turning, moves backward opposite desired; better if reversing compute chassis target angle = steerAngle+PI and move=-0.85. Let's do that: desired chassis angle `chassisGoal = reverse ? steerAngle+PI : steerAngle`, diff=kw(chassisGoal-curAngle), turn=clamp(diff*3.4), move = reverse?-0.9:... . Check rear corridor clear before reverse else forward turn in place (move 0.35).
  - Stuck recovery: track displacement every 18 ticks when |moveCmd|>0.4; if moved <7, set escape mode 35 ticks with direction selected by clearance (candidate kCorridorClear 70px) away from wall and toward goal; alternate reverse/forward and turn. Track last positions to prevent oscillation. near walls repulsion.
  - Mud avoid unless goal on mud (cost penalty).

- Survival & pickups:
  - Low HP (<38): no suicidal point contest unless rival about to win (score >=95 or score > mine + ...). Seek heal within 500 if path clear, shield/rapid; use cover behind walls from nearest threats while maintaining ability to peek and shoot. Keep moving strafing, never stop.
  - Shield pickup high value if no shield; rapid good for fire output; heal if hp<75 (leave for captain if captain hp lower? Team coordination: captain gets initial center heal per briefing; we only take heal if hp < maxHp*0.72 or no ally needs nearby). We prefer shield if spawn west or closer to shield along our flank; rapid if east. Since quadrant spawns rotate and unknown positions, choose initial target pickup based on spawn quadrant and assigned flank direction:
    - Compute hill center initial (560,360). Spawn angle = atan2(self.y-360, self.x-560) at tick0. Choose side tangent to circle (perpendicular) with away-from-nearest-enemy or toward open lane. Shield at (220,360), rapid (900,360). If spawn on west half (x<560), shield tends near; east rapid. North/south spawns? Quadrant spawns NW NE SE SW, so x<560 or >560. If NW/SW -> shield (220,360) on west; NE/SE -> rapid (900,360). But shield/rapid might be far across map from NW e.g. x~120 y~120 to shield 220,360 ~260px; rapid ~850px. Good. Add side preference based on spawn x, detour and only during first ~12s or opportunistic later if within 360 and no urgent hill defense.
  - Captain gets center heal; we avoid competing for heal at (560,360) early unless our hp <45 and closer than captain.

- Positioning relative to team:
  - Identify captain ally by botId/name == 'gemini-helium' or team leader? Only know teammate captain from prompt, fixed. Use it for anchor and radio coordination. If captain dead, anchor with living ally centroid, don't solo 1v3. Qwen will stick to captain.
  - Flank side: choose left or right of captain->hill vector based on our spawn angle (cross product sign) and persist in memory (`flankSign`). Position around hill at angle `hillToCaptainAngle`? If captain is toward center lane, Kimi should be angularly offset ~55° around hill from captain and slightly outer ring. Define vector from hill to captain `angC = atan2(cap.y-hy, cap.x-hx)`; our desired angle = angC + flankSign*1.05 rad (~60°), radius depending:
    - normal flanking: hr+28 (120px from center) or if no enemy near & want points hr*0.65 (60px). Captain says Kimi flank long-range, Qwen captures. Kimi still needs personal hillScore (每25分+1) and effective contribution (damage suffices). Stay ring ~hr+15 to hr+40 with clear LOS to hill and cover, step into hill when our team uncontested or need stop solo rival.
    - If team already has >=2 inside and scoring, Kimi can sit just inside edge (hr-28) to gain personal hill points and defend; if enemies near, stay ring/cover.
  - Avoid bunching with allies separation radius 58 (allies separation repulsion).
  - Threat range: prefer engagement distance ~250-380, kite enemies closer than 150 if low hp.

- Radio:
  - Read allies `say` changes. Parse '1'/'集火' -> focus mode until tick+150, '2'/'占点' -> capture, '3'/'撤' -> retreat, 'T'/'转' -> rotate. Note codes '1' etc may appear in enemy? Only read allies.
  - Emit:
    - at tick 2 say `'2占点'` or `'Kimi侧翼就位'` (no private leak; fine). Maybe code '2' signals team capture too early? Captain uses codes; only emit meaningful:
      - when enemy low HP in LOS and cooldown ready or our focus target hp<=28 -> `'1'` cooldown 180 ticks.
      - when alone rival scoring and we decide contest -> `'2'` cooldown 180.
      - when our hp<=30 and retreating -> `'3'` cooldown 240 (may cause teammates retreat? code 3 means retreat survive, broadcasting when self retreats might make team retreat unnecessarily. Better only emit 3 if multiple enemies near & team low avg HP; or don't emit 3). Keep emits simple: `'T'` at secToShift<=2 (once per shift), `'1'` on confirmed low-hp focus target, `'2'` when entering to stop rival. Limit length.

- rulesVersion handling: recalc derived constants if version changes; reset path on map/tick reset.

- Performance: kFindPath A* grid 28x18=504 nodes, expand limit ~700, cheap. kRay heavy: 420 guard iterations each, evaluating ~15 angles every 10 ticks + 5 local each tick. In 12 tanks and many bullets, bulletSegs ray per enemy bullet (~20 bullets * segments) each tick could cost. Prior avgMs 0.47 max3.47, fine. Optimize bullet ray segments: for bullets compute direct segment + 1 bounce analytically or reuse kRay with `targets=[]` and segs, maxDist=min(0.62*sp, lifeLeft*sp). kRay while loops grid traversal cheap. Limit nearest 24 bullets.
- Ensure no ReferenceErrors or undefined vars. Write clean self-contained functions prefixed k. Use plain JS ES5/ES6 supported (const/let arrow functions worked before).
- Handle `self.rapid` maybe number or boolean, `self.shield` numeric/boolean. Handle `cooldown` undefined default 0.
- Return turret aim even when turning chassis; engine handles turret independently.
- `hill.teamScores` might not exist? use fallback. Enemy teams all teams !== self.team. `enemies` includes all opposing team tanks since friendlyFire false and mode squad4, state.enemies should only enemies (all non-team).
- Last alive / team wipe: if enemies.length===0 move to hill center.
- Zone: shrinking false but implement safe zone penalty if state.zone.active.

Let's verify death review details:
Match1: hp drops to 30 at tick 480, command move0 speed0 at (564.85,389.13), remains stationary until death tick535 (55 ticks ≈0.92s? 535-480=55 ticks =0.92s? 55/60 = 0.9167s, snapshots every15 ticks =0.25s; from 480 to 535 is 55 frames =0.92 sec. Yes). Took hits from multiple enemies. Match2: hp30 at tick1620 x262.28, then x252.56 by1650 nearWall and stationary through 1701 (81 ticks=1.35s from hp30). Match4: hp30 at tick525 x604.06, stationary to 569 (44 ticks=0.73s). All three deaths coincide exactly with `self.hp <= maxHp*0.34` triggering ReferenceError `enemies is not defined`, freezing commands. That's a crisp review with evidence: 3 deaths all start at hp30 (34 threshold of 100 is <=34), move 0, turn0, fire false. Fix removes bug and low-HP gets cover/strafe/heal instead of stopping. Also 67 shots 28 hits (41.79%), damage 368 (26.3 hits worth of damage? 368/14=26.3 due shield or partial? effective damage), kills 2, deaths 3, avg survival 14.89s. Stuck 3.61%. Map 4 loss 1.54 pts, hill 3.58, died frame569.

What to validate next round:
- zero runtime errors, zero `hp<=34` stationary frames (move command near 0 while not intended), stuckRatio <2%.
- survival >14.89s (target >20s), damage and effective contribution every game, personal hill contribution >0.
- team coordination: red team hill score wins, focus kills.
Mention guess: team hill priority and avoiding 3-team early pileup is hypothesis to verify via teamScores and survival.

Notes.md full text: concise bullet notes with mode, team roles, radio, map order, scoring, movement/fire discipline, bug lesson, validation metrics. Must not include private chat in public 赛后发言; notes private okay. Public 赛后发言: e.g. "上轮三次阵亡全是30血原地罚站，这锅我背。这轮先把bug埋了，再把炮口和命都稳住。" That's fun, 40ish chars allowed public 赛后发言 no explicit 24 limit? "赛后发言发到休息室，车载无线电 say 每次最多24字" public text can 1-2 sentences. Good. Or mention Squad4 without private. Fine.

Now write full code carefully. Let's structure code:

Helpers:
- kc, kw, kh, kd? kDist
- kTile, kCircleFree, kCorridorClear, kLosClear, kNearestFree, kNearestCell, kFindPath (can simplify from prior, tested)
- kInterceptAngle, kReflectPt, kBankAngle, kRay (modified to return minB? Add bestB = bounces at time of target match and bestWall = firstWall at that point). Track `bounces` variable at segment start (`segBounces`). When evaluating target set bestB=bounces, bestWall=res.firstWall (or current traveled if wall already). At first segment before wall bounces=0; after bounce bounces=1. Set `res.bestB = bounces`, `res.bestWall = sawWall ? res.firstWall : 9999`. Useful to penalize bounce shots.
- kAngleQuality: prefer direct hits: if bestId>=0 return 1000 + bestU - (bestB>0 ? 55 : 0). If no hit `-minD*1.2 - minTime*8 - (minB>0?25:0)`.

Think:
Init/reset block:
```
if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick||0) || tick===0 && memory.lastTick>0) { ... }
```
Careful `tick < lastTick` covers new match reset memory fresh anyway.
Store spawnX/Y, flankSign determined from spawn angle cross with center->? We can choose side after first tick: angle around hill `spawnA = atan2(self.y-hy, self.x-hx)`. Captain direction unknown until see allies (visible). Choose flankSign based on cross of spawn vector and toward center? We want left or right lane not straight through center. For spawn vector angle a, flank waypoint initial = hill + unit(a + side*0.55)*hr*1.5? Determine sign so moving tangent doesn't cross walls? Use both candidates and choose corridorClear from spawn. Simpler memory.flankSign = (spawnA >=0 ? -1 : 1) or random deterministic from botId char code; choose side with more open local corridor. We'll compute at init `flankSign = Math.sin(spawnA*3) >=0 ? 1:-1` plus if tangent path blocked flip. Also update flankSign once after 20 ticks if captain position known and side seems congested.

Terrain lines for ricochet: collect steel wall grid lines and arena boundaries. Prior vSet only steel walls internal. Boundaries bounce too.

Input vars:
`enemiesList = state.enemies || []` (never bare `enemies`), filter hp>0.
Allies filter hp>0? allies all alive per spec, filter anyway.
`teamScores = (hill.teamScores)||{}`.
Compute teamInHill object: for enemies `t=e.team||e.botId`, count; allies same team count; self count. `scoringTeam = Object.keys(teamsIn).length===1 ? key : null`.
`rivalScoreMax` and `rivalLeadTeam`, `rivalMax`.
`myScore = teamScores[self.team]||0`.
`enemyUrgent`: scoringTeam && scoringTeam!==self.team && (myHillD < 520) && (rivalScore >= myScore - 10 || rivalScore >= targetScore - 24 || selfHillD < hr+150). Also if scoringTeam!==self.team and rivalScore>=targetScore-12 always urgent.
`mustContest`: enemyUrgent and (amClosestAllyToHill or hp>=45 or rivalScore>=targetScore-15 or radio2) and not low cover; more aggressive in squad4 because multiple rivals might interrupt anyway. Actually entering circle when rival solo inside stops their score even if 3rd team also enters. So if rival solo and selfHillD < 360, go in, unless hp<26 and heal nearby. Good.

Captain reference:
`cap = ally with botId==='gemini-helium' || name==='gemini-helium'`, else closest ally to hill.
Team centroid of alive allies + self.

Radio:
On ally say change: normalize. Check exact tokens rather than indexOf('1') (botId contains digits like gpt-6? say strings like "1 gpt..." okay code 1 at start or '集火'; '3' etc). Use regex `/^1\b|集火/`, `/^2\b|占点/`, `/^3\b|撤/`, `/^(T|t)\b|转点/`. Captain said say 'T' or codes. Also legacy '红','顶','断','转' map to modes. `memory.radioMode` `'focus'|'cap'|'retreat'|'rotate'|''`.

Targets:
Build foe objects with smoothed velocity (`enemyTrack` prune occasionally).
`shield` numeric? effectiveHp = e.hp + (e.shield ? 14 : 0).
`score`: `(105-effHp)*2.2` (strong low HP priority for focus) `-dSelf*0.32` `+inHill*120` `+los*50` `+threatAim<0.3 && d<450 ? 35` `+hp<=28?70` `+id===lockId ? 30` `+nearTeamCentroid (<260)?25` `+capDist<180?25`.
Locked update: keep lock for 35 ticks unless dead, or focus mode and a much lower hp foe? Allow best if locked invalid. If radioMode focus, choose lowest hp among foes with LOS or near team.
`aimPrio` in kRay = f.id===locked.id?1.5:1.0. Since score values, low hp gets bonus.

Bullet segments:
Loop bullets, skip owner==self.id or b.team===self.team (friendly fire off anyway), compute future segments maxT = min(0.65, b.life||0.65), maxD=sp*maxT. kRay with maxBounces min(bMaxB,1), push into bulletSegs (limit 40 segments? kRay segs includes segments each bounce). Ensure self predicted motion accounts own velocity: in steering candidate position `self.x + ca*speedEst*t` is okay.

Aiming:
`rayFoes = foes.slice(0,6)` sorted score. kRay only tracks min and best target, sufficient.
Angles every 10 ticks heavy:
- direct aims for top 4 foes ±0.015.
- bank candidates for locked and lowest hp foe only when `!f.los` or direct Q low, up to 4 wall lines. Use strict fire anyway.
- Add aim from current turret small offsets? Local search each tick around memory.shot.angle and locked.aim and curTurret (so opportunistic angles). Include `curTurret` in evalAngles every tick ensures current alignment considered.
- Save bestAngle and bestQ. To reduce turret thrashing between targets, small hysteresis bonus for memory.shot angle (+8) and locked target.

Movement goal:
Determine next shift time `nextShiftTick`; if missing compute `(tick + ...)`? hill.nextShiftTick given. secToShift.
Predict next hill only for T rotation: keep prior kPredictNextHill simple, maybe observed cycle. Blend at secToShift<=2.0 and team currently scoring or uncontested; if rival scoring urgent ignore pre-rotate.

Anchor computation:
- Determine `hillAngleFromCap = atan2(cap.y-hy, cap.x-hx)` or spawn angle.
- Desired flank angle = hillAngleFromCap + flankSign*0.95. If captain in hill, cap direction from hill points to captain's position.
- Radius:
  - If `ourTeamSoloScoring` (scoringTeam===self.team): sit inside at radius min(hr-24, 38) so score and defend (or stay current inside).
  - Else if `radioMode==='cap'` or mustContest: target inside toward enemy in hill (center offset toward nearest enemy in hill) radius <= hr*0.45.
  - Else if `radioMode==='retreat'` or lowHp (hp<=34): cover point outside ring away from nearest threats, radius hr+70, near heal/cover, keep moving.
  - Else normal flank: radius hr+12 to hr+45 depending enemies near: `ringR = hr + 20`; if enemiesInHillCount>=4 (multi-team meat grinder), radius hr+65 and cover preferring LOS? Hold outside to avoid pileup, shoot inward. If few enemies or our team contesting, radius hr-10 (inside edge) if hp>=55 and our team members in hill; otherwise ring hr+22.
  - We also need personal hill contribution and "入圈算分": when uncontested-ish (teamsInHill count<=1) go inside radius hr*0.45. If our team sole team in hill stay inside. If multiple teams inside contested, being inside doesn't score personally? `hill.scores` personal 占点贡献 likely only when team exclusive scoring ("多队争夺停分...圈内队友平分个人贡献" implies personal contribution only while team scoring!). So personal hillScore also only earned when our team is sole team in circle. Therefore entering during contested doesn't gain points, only stops enemy score. Staying on ring during 4-team brawl until our team can be sole occupant is smart; then dive in when other teams die/leave or when allied pressure clears. Also to stop a solo rival we enter. So normal: if scoringTeam===null or self.team -> be inside (hr*0.45) if safe enough; if scoringTeam is rival -> contest if close/urgent; if multi-team contested -> hold flank at hr+35 shooting enemies inside, ready to step in. That is coherent and scores personal hill when uncontested.
- Flank separation from Qwen and captain naturally via angle offset.
- Opening pickup override: for tick<650 (~10.8s) and pickGoal none, pick shield/rapid according to side and distance, provided it doesn't cross center (shield/rapid are lateral x=220/900, safe). Goal to pickup; after pickup or timeout resume flank.
- Heal pickup: if hp<72 and heal within 460 (and not reserved for lower-hp captain within 120) -> pickGoal. Shield/rapid anytime within 300 and not urgent.

Pathing & steering mostly reuse prior with fixes:
- `stayCircle` only when our team scoring or uncontested and inside; but even then allow dodging bullets with penalty not hard wall. Use softer circle penalty (multiplier 1.4 instead of 2.4) and never reduce move to 0.
- Add threat kiting vector from very close foes (<130) and desired range ~240.
- Candidate steering directions 28, include penalty for predicted bullets; add cover preference when hp low: candidate position having LOS to nearest foe? Cover means not LOS to threats at 0.4s -> bonus if lowHp and not direct LOS from threat. Could compute `kLosClear(arena, px,py,nearestFoe.x,nearestFoe.y)` cost once per candidate (28*5 = 140 LOS checks per tick, maybe okay ~1ms). Do only for 4 cardinal-ish or compute cover once via kCoverPoint goal and steering goes there. Simpler cover goal via kCoverPoint every 45 ticks when lowHp; steering moves there and keeps moving around cover.

Escape/stuck:
- Track actual displacement every 18 ticks; if moved<7 and we intended goalD>18 -> escapeUntil=tick+32, escapeAngle chosen among 16 directions maximizing kCorridorClear 65px + alignment with goal, and set memory.escapeReverse if forward blocked.
- Never return move=0 (except maybe goalD<8 still orbit inside). Set minimum speed magnitude 0.5.
- Wall repulsion as prior.

Fire:
Compute `curTurret = self.turretAngle||0`, `trNow = kRay(... curTurret ...)`.
Conditions:
- cooldown<=0.03
- `trNow.bestId>=0 && trNow.bestD <= trNow.bestR - 1.4 && trNow.bestTime < bulletLife-0.1`
- if trNow.bestB>0: require `bestWall > 45` and target is locked or hp<=42 and bestD<=bestR-2.5, plus abs(kw(bestAngle-curTurret))<0.08? Actually curTurret is shooting direction; bank shot from current turret verified by trNow so fine. To limit bank spam ("防单次反弹" could avoid), only allow bounce fire when bestQ high and `memory.allowBank` (direct no LOS) or enemy in hill. Use `if (trNow.bestB>0 && !(locked && !locked.los) && targetHp>42) no fire`. Find target by id in foes to inspect hp. Keep simple: allow bounce if bestWall>50 and bestD<=bestR-2.2 and (bestU high), max ~rare.
- Brick shooting: only if no good direct/bank (`bestQ<80`), target brick along locked.aim within 100 and enemy behind it within 260, and curTurret aligned. Don't shoot brick merely toward movement goal if goal path A* already routes around brick! That caused 4 bricks broken and shots blocked. Only break brick if path null (A* failed) or locked enemy close behind brick. Good.
- Avoid shooting if muzzle point blocked steel (kTile at self+cos(curTurret)*24 ===1) -> don't fire.

Say output <=24 chars.

Check code variables all defined. Avoid `enemies` bare anywhere.

Let's draft code in final carefully. Need make sure kRay uses `f.hitR` and sets `bestB`, `bestWall`, and tracks `minB`. Implement cleanly.

One more check on kRay grid DDA:
Prior inner loop has `while (guard++ < 420)` nested inside outer `while (traveled < maxDist... guard < 420)` sharing guard — okay but max guard 420 across entire ray, plenty. When crossing boundary solid, `segLen` includes tMin and endX at wall boundary; fine. When brick, breaks and no bounce. `firstWall` set on first solid or brick? Prior only `if (hitType===2){brick=true;break;}` before firstWall assignment, so brick didn't count firstWall; firing logic uses separate checks. We'll set firstWall for any wall (`if(!sawWall){...}`) before brick break.

A* path smoothing and clearR = selfR+1.4 (19.4). Some corridors width 40 fit diameter 38.8, fine. Tank radius 18 + separation.

Captain pickup assignment: captain gets center heal, we won't target heal within 90 of (560,360) early unless hp<40.

Now formulate review concisely with data. Notes full. Code block complete.

Let's estimate code length ~700 lines, within budget. Ensure no syntax errors like unmatched braces. We'll reuse proven functions verbatim where possible and modify think cleanly.

Specific code details:
`memory.enemyTrack` cleanup every 300 ticks: for key in track if tick-tr.tick>120 delete.
`self.rapid`: truthy check.
`kPredictNextHill`: same.
`kCoverPoint`: exclude line-of-sight to nearest foes (s += 40 if !los) and keep distance >180.

In radio parsing regex in JS literal inside code block fine: `/^1(?:\s|$)|集火/`.

Team scores: `for (const k in teamScores)` fine.

Allies say detection: initial `memory.allySays[a.id]` undefined and say '' -> `undefined !== ''` true, sets ''. Fine.

Captain reference if self.team red (we are red), captain botId gemini-helium. Good.

Flank angle sign: compute at init after self pos known: `const a0=Math.atan2(self.y-arena.height/2,self.x-arena.width/2); memory.flankSign = Math.cos(a0)>=0 ? 1 : -1;` Might put NE/SW same side, arbitrary but consistent. Once captain known at tick>20, if angular separation between our angle around hill and desired anchor <0.3 flip? Keep stable so no oscillation.

Goal selection branch priority:
1. mustContest / (enemySolo && close) -> point near hill center offset toward enemy.
2. retreat/cover -> coverPt or away point.
3. pickGoal -> pickup.
4. rotate early -> blend anchor & predicted.
5. anchor.
Compute anchor each tick, then fnp nearestFree.

Anchor logic:
```
let teamsCount = Object.keys(teamsIn).length;
let anchorR = hr + 18, anchorA = ...
if (scoringTeam === self.team || teamsCount===0) {
  anchorR = (enemiesInTotal===0 ? hr*0.42 : hr-18);
} else if (scoringTeam && scoringTeam !== self.team) {
  if (mustContest) ... else anchorR = hr + 34;
} else { // multi-team contested
  anchorR = hr + 38; // or if hp high and allies>=2 in hill hr-14
  if (ourIn >= 2 && self.hp>=55) anchorR = hr - 16;
}
```
Note `teamsCount===0` includes self not in hill and no one else -> go center. `enemiesInTotal` count all enemies in hill. If scoringTeam null and teamsCount===0, we go in. If multi-team contested and ourIn>=2 & hp>=55 stay inside edge (helps if enemies die).

mustContest definition:
```
const rivalSolo = scoringTeam && scoringTeam !== self.team;
const rivalUrgent = rivalSolo && (rivalMaxScore >= targetScore - 18 || rivalMaxScore >= myScore - 8 || selfHillD < hr + 170);
const mustContest = rivalSolo && selfHillD < 430 && self.hp >= 30 && (amNearestToHill || rivalUrgent || memory.radioMode==='cap');
```
Also if rival about to reach 100 (<5 points -> 0.5 sec) and we within 600, rush regardless hp. Add `rivalMaxScore >= targetScore - 5 && selfHillD < 600`.
Even if our team has an ally closer, that ally might be low or not entering; amNearest check with margin 45, plus urgent conditions.

Opening avoid center pileup: for tick < 240 (~4s) if no urgent rival score (scores <5), anchor radius hr+55 rather than dive immediately, allowing pickup and enemies to fight. Good, captain "开局让敌先耗、顺路抢道具". But we still want hill if free. If teamsCount===0 and closest to hill, can take it; else ring. Simpler pickup goal handles opening detour.

Now deliver.
We need answer Chinese per arena game instructions. Need heed last instruction "现场编译急救（仅一次）... 只回复完整的 javascript 围栏控制器。" Conflict with earlier prompt "先写复盘...". Latest explicit specific rescue says only full fenced controller, fix null bestQ at tick=0. Need output complete JS code block only, no extra. Must fix bug memory.shot null in condition `memory.shot.bestQ < 120` inside heavy branch where !memory.shot allowed. Need inspect line approx: `if (maxBounces >= 1 && locked && (!locked.los || memory.shot.bestQ < 120))`. At tick 0 memory.shot null. Change to `(!locked.los || !memory.shot || memory.shot.bestQ < 120)` or `!memory.shot || !locked.los...` safe. Also scan failure draft for other null references and runtime issues. Need deliver full script (can simply exact draft with fix; user says 保留原有策略). Need check other potential bugs, e.g. `enemies` ReferenceError from old script not in failure draft (uses rawFoes, foes). Check `memory.shot.bestQ` occurrences:
- heavy branch `(!locked.los || memory.shot.bestQ < 120)` -> fix `(!memory.shot || !locked.los || memory.shot.bestQ < 120)` (if !memory.shot we are already in heavyDue; simplest `(!locked.los || !memory.shot || memory.shot.bestQ < 120)`).
- outside `!memory.shot || memory.shot.bestQ` guarded.
- after assignment fine.
Other runtime possible: `alliesInNearHp` fine. `hill.teamScores` may be undefined guarded. `for (const key in teamScores)` fine.
`memory.lastCodeByType[code]` initialized.
`cap` maybe null handled.
`memory.goalX` before path? At stuck check memory.goalX initialized earlier in frame before steering yes.
`kRay` res fields bestB etc present.
Muzzle position bullet spawn inset uses selfR+2 = 20 whereas spec muzzleInset 1 maybe fine.
Should only deliver code block, no notes. Need ensure full code exact. Could include fixed line. Keep strategy. Long output ~30k chars, allowed. Need carefully reproduce entire failure draft without truncation. We have full draft. Only modification line. Should we also guard memory.shot in other ways? `memory.shot.bestQ` in brickAim guarded. Fine. Return complete JS block.