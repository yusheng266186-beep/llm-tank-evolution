## RAW COT 原始思考链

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

## 完整回复

## 复盘与思考

上轮最影响输赢的不是枪法，而是低血直接“死机”。我 67 发中 28（41.79%）、368 伤害、2 杀 3 死、均存 14.89 秒，三项阵亡前都出现完全一致的异常：第 1 局第 480 帧血量降到 30，坐标停在 (564.85, 389.13)，`move:0, turn:0, fire:false` 一直到 535 帧被击杀；第 2 局第 1620 帧同样 30 血停住，拖到 1701 帧；第 4 局第 525 帧 30 血停住，569 帧阵亡（该局仅 1.54 分、占点 3.58）。原因是代码里 `self.hp <= maxHp * 0.34` 一旦成立就执行未定义的 `enemies.lengthNear`，每帧抛 `ReferenceError`，坦克在残血后原地罚站挨打。

这版改动：
1. 彻底删掉未定义变量与一切非必要停机分支，任何血量下保持移动；低血改为绕掩体、侧向躲弹、抢维修/护盾，而不是冲圈换命。
2. 适配 squad4：不再写死 `blue/red` 敌队，按 `hill.teamScores` 和各队实际入圈队伍判断“单队独占得分”。多方同圈争夺时停分，不在人堆里硬挤；只有单个敌队独占得分且我们较近/敌方接近 100 分时果断进圈停分。
3. 落实红队分工：我认领侧翼精准火力手。开局按出生侧顺路拿护盾 (220,360) 或极速 (900,360)，避开中圈三方混战；平时挂在队长 `gemini-helium` 侧后方约 55° 的圈沿交叉位，多队混战时保持移动输出，残血优先集火。无线电改听 `1/2/3/T`（兼容旧暗号），按约发送短码。
4. 火控仍以当前炮塔实际弹道验收后才开火，降低单次反弹和打砖墙空耗；躲弹把 0.62 秒内直射与一次反弹弹道一起算入候选走位。

下场验证：报错为 0；血量 ≤34 时不再出现连续静止帧；卡墙率从上轮 3.61% 压到 2% 以下；均存从 14.89 秒拉回 20 秒以上，同时每局有伤害或占点贡献。四方局“先外侧游猎、独占再进圈”的收益还是猜想，看红队 `teamScores` 增长和团队名次检验。

## 战术笔记

- 当前 squad4：3v3v3v3，共 4 局，每局 5400 帧。地图顺序：十字要塞 #0、砖墙迷宫 #1、空旷狙击场 #2、四象限据点 #3。出生象限逐局顺时针轮换，队内席位轮转。
- 参数：HP100、车速 105、弹速 360、冷却 0.82s、伤害 14、最多反弹 1 次、视野全图。泥地 ×0.55，加速带 ×1.45，钢墙/边界反弹，砖墙 3 耐久吸弹。无缩圈、无圈伤。
- 据点：初始 (560,360)，半径 92，每 18 秒（约 1080 帧，`hill.nextShiftTick`）转移。圈内只剩一个队时该队 +10 分/秒，先到 100 或成为唯一存活队获胜；多队同圈停分。看 `hill.teamScores[self.team]`，个人贡献看 `hill.scores[self.botId]`。个人占点每 25 分 +1 分，击杀 +3，每 100 有效伤害 +1；必须有伤害/击杀/个人占点之一才享团队奖励。
- 红队分工：队长 gemini-helium 中路控场、盯转点和维修包；Qwen 贴队长护卫补枪占点；我 Kimi 走开阔侧翼，远程精准补刀，就近拿护盾 (220,360)（偏西出生）或极速 (900,360)（偏东出生），不单送、不抢队长开局血包。
- 无线电：1=集火（优先锁低血/圈内残血同目标），2=占点/进圈停分，3=撤退保活，T=提前 2 秒转点。读 `allies[].say` 变化，自身发码带冷却、≤24 字。
- 血泪教训：绝不引用未定义变量；`hp<=34` 分支曾抛错导致三局全部在 30 血后 `move:0` 原地被打死。低血必须继续走位、找掩体或血包。
- 火控：用当前 `turretAngle` 的 `kRay` 实弹轨迹确认命中再开火；优先直射，直射被墙挡且折射质量高才打折射，远离近墙炮口；不为赶路乱打砖墙。躲弹看未来约 0.65 秒弹道段，含反弹。
- 走位纪律：常规移动保持 ≥0.5，反向后退确认后方通路；每 18 帧查位移，<7px 进入脱困方向；队友间保持约 50px 间隔，自己侧翼绕圈锚点，不站桩。

## 赛后发言

上轮三次阵亡全是 30 血原地罚站，这锅我背。这轮 bug 已埋，侧翼见真章。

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
  const steps = Math.max(1, Math.ceil(d / 15));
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

function kFindPath(state, sx, sy, gx, gy, clearR, narrow) {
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
  const dcA = [1, -1, 0, 0, 1, 1, -1, -1], drA = [0, 0, 1, -1, 1, -1, 1, -1];
  let found = false, expand = 0;
  while (heap.length > 0 && expand++ < 850) {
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.6 : (t === 4 ? 0.85 : 1));
      if (narrow && narrow[ni]) cost += 1.8;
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
  for (let i = 0; i < 4; i++) {
    t = kc(t, 0, 1.8);
    const px = tx + vx * t, py = ty + vy * t;
    t = kh(px - sx, py - sy) / speed;
  }
  t = kc(t, 0, 1.8);
  return Math.atan2(ty + vy * t - sy, tx + vx * t - sx);
}

function kReflectPt(x, y, axis, pos) {
  return axis === 0 ? { x: 2 * pos - x, y: y } : { x: x, y: 2 * pos - y };
}

function kBankAngle(selfX, selfY, tg, axis, pos, bSpeed) {
  const directD = kh(tg.x - selfX, tg.y - selfY);
  const t0 = kc(directD / bSpeed, 0, 1.3);
  const mp0 = kReflectPt(tg.x + tg.vx * t0, tg.y + tg.vy * t0, axis, pos);
  const pathLen = kh(mp0.x - selfX, mp0.y - selfY);
  const t1 = kc(pathLen / bSpeed, 0, 1.4);
  const mp = kReflectPt(tg.x + tg.vx * t1, tg.y + tg.vy * t1, axis, pos);
  return Math.atan2(mp.y - selfY, mp.x - selfX);
}

function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, targets, bSpeed, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minR: 21, minTime: 0, minId: -1, minB: startBounces,
    bestU: -1e9, bestId: -1, bestD: 9999, bestR: 21, bestTime: 0, bestB: startBounces, bestWall: 9999,
    firstWall: maxDist, brick: false
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; res.brick = st0 === 2; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 420) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 420) {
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

    for (let i = 0; i < targets.length; i++) {
      const f = targets[i];
      const fx = kc(f.x + f.vx * tStart, 18, arena.width - 18);
      const fy = kc(f.y + f.vy * tStart, 18, arena.height - 18);
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      u = kc(u, 0, dtSeg);
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) {
        res.minD = d; res.minR = f.hitR; res.minTime = timeAbs; res.minId = f.id; res.minB = bounces;
      }
      const reach = f.hitR + 5;
      if (d < reach) {
        let val = (reach - d) * 3.5 - timeAbs * 9 + (f.aimPrio || 1) * 22 - bounces * 28;
        if (d <= f.hitR - 1.5) val += 52;
        if (f.hp <= 28) val += 42;
        if (f.inHill) val += 20;
        if (val > res.bestU) {
          res.bestU = val; res.bestId = f.id;
          res.bestD = d; res.bestR = f.hitR; res.bestTime = timeAbs; res.bestB = bounces;
          res.bestWall = sawWall ? res.firstWall : 9999;
        }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
    if (hitType === 2) { res.brick = true; break; }
    bounces++;
    if (bounces > maxBounces) break;
    const odx = dx, ody = dy;
    if (vCross) dx = -dx;
    if (hCross) dy = -dy;
    px = x0 + odx * segLen + dx * 0.7;
    py = y0 + ody * segLen + dy * 0.7;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kAngleQuality(tr) {
  if (tr.bestId >= 0) return 1000 + tr.bestU - tr.bestB * 45;
  return -tr.minD * 1.25 - tr.minTime * 8 - 30 - tr.minB * 20;
}

function kPredictNextHill(memory, arena, hill) {
  const seq = memory.hillSeq || [];
  const n = seq.length;
  if (n >= 5) {
    for (let p = 2; p <= 4; p++) {
      if (n < p * 2 + 1) continue;
      const a = seq[n - 1], b = seq[n - 1 - p];
      if (kh(a.x - b.x, a.y - b.y) < 35) {
        const cand = seq[n - p];
        if (kh(cand.x - hill.x, cand.y - hill.y) > 30) return { x: cand.x, y: cand.y };
      }
    }
  }
  const mx = arena.width - hill.x, my = arena.height - hill.y;
  if (kh(mx - hill.x, my - hill.y) > 120) return { x: mx, y: my };
  const baseA = Math.atan2(hill.y - arena.height * 0.5, hill.x - arena.width * 0.5);
  const a = (kh(hill.x - arena.width * 0.5, hill.y - arena.height * 0.5) < 30 ? 0.7 : baseA + 2.2);
  return { x: arena.width * 0.5 + Math.cos(a) * 185, y: arena.height * 0.5 + Math.sin(a) * 185 };
}

function kCoverPoint(state, hill, foes, clearR, self, flankSign) {
  const arena = state.arena;
  let best = null, bestS = -Infinity;
  const radii = [hill.radius + 22, hill.radius + 58, hill.radius + 95];
  for (let ri = 0; ri < radii.length; ri++) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24 + 0.11;
      const px = hill.x + Math.cos(a) * radii[ri], py = hill.y + Math.sin(a) * radii[ri];
      if (!kCircleFree(arena, px, py, clearR)) continue;
      if (kh(px - self.x, py - self.y) > 290) continue;
      if (!kCorridorClear(arena, self.x, self.y, px, py, clearR)) continue;
      let s = -kh(px - self.x, py - self.y) * 0.35 + (Math.cos(a) * flankSign) * 8;
      for (let j = 0; j < foes.length && j < 4; j++) {
        const e = foes[j];
        const d = kh(px - e.x, py - e.y);
        if (d < 165) s -= (165 - d) * 2.4;
        else if (d < 340) s += 14;
        if (!kLosClear(arena, px, py, e.x, e.y)) s += 42;
      }
      if (kTile(arena, px, py) === 3) s -= 35;
      if (s > bestS) { bestS = s; best = { x: px, y: py }; }
    }
  }
  return best || kNearestFree(arena, hill.x, hill.y + flankSign * (hill.radius + 55), clearR);
}

function think(state, memory) {
  const rules = state.rules || {}, constants = state.constants || {}, modeCfg = state.modeConfig || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0, dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const baseDmg = rules.damage || 14;
  const bulletLife = constants.bulletLifeSec || 5;
  const selfR = self.radius || constants.tankRadius || 18;
  const clearR = selfR + 1.2;
  const shotMaxDist = Math.min(1400, bSpeed * bulletLife * 0.94);
  const maxHp = self.maxHp || rules.maxHp || 100;

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastTick = tick;
    const spawnA = Math.atan2(self.y - arena.height * 0.5, self.x - arena.width * 0.5);
    memory.flankSign = Math.cos(spawnA) >= 0 ? 1 : -1;
    memory.spawnSide = self.x < arena.width * 0.5 ? -1 : 1;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999;
    memory.lastPGX = -9999; memory.lastPGY = -9999;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.allySays = {};
    memory.radioMode = ''; memory.radioTick = -999;
    memory.lastSayCodeTick = -999; memory.lastCodeByType = { '1': -999, '2': -999, '3': -999, T: -999 };
    memory.pickGoal = null; memory.pickUntil = -1;
    memory.coverUntil = -1; memory.coverPt = null;
    memory.hillSeq = []; memory.curHillX = null; memory.curHillY = null;
    memory.lastTurnShift = -1;

    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] === 1) {
          vSet[c * arena.tileSize] = true; vSet[(c + 1) * arena.tileSize] = true;
          hSet[r * arena.tileSize] = true; hSet[(r + 1) * arena.tileSize] = true;
        }
      }
    }
    memory.vLines = Object.keys(vSet).map(Number).sort((a, b) => a - b);
    memory.hLines = Object.keys(hSet).map(Number).sort((a, b) => a - b);

    memory.narrow = new Uint8Array(arena.cols * arena.rows);
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        let walls = 0;
        const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
        for (let k = 0; k < 4; k++) {
          const cc = nb[k][0], rr = nb[k][1];
          if (cc < 0 || rr < 0 || cc >= arena.cols || rr >= arena.rows || arena.grid[rr][cc] === 1 || arena.grid[rr][cc] === 2) walls++;
        }
        if (walls >= 2) memory.narrow[r * arena.cols + c] = 1;
      }
    }
  }
  memory.lastTick = tick;

  const alliesAll = state.allies || [];
  const allies = [];
  for (let i = 0; i < alliesAll.length; i++) {
    if (alliesAll[i].hp === undefined || alliesAll[i].hp > 0) allies.push(alliesAll[i]);
  }
  const rawFoes = state.enemies || [];
  const pickups = state.pickups || [];

  const hill = state.hill || {};
  const hx = typeof hill.x === 'number' ? hill.x : arena.width * 0.5;
  const hy = typeof hill.y === 'number' ? hill.y : arena.height * 0.5;
  const hr = hill.radius || modeCfg.hillRadius || 92;
  const targetScore = hill.targetScore || modeCfg.targetScore || 100;
  const teamScores = hill.teamScores || {};
  const myScore = teamScores[self.team] || 0;
  const hillObj = { x: hx, y: hy, radius: hr };

  let rivalMaxScore = 0;
  for (const key in teamScores) {
    if (key !== self.team && teamScores[key] > rivalMaxScore) rivalMaxScore = teamScores[key];
  }

  if (memory.curHillX === null || kh(hx - memory.curHillX, hy - memory.curHillY) > 24) {
    if (memory.curHillX !== null) {
      memory.hillSeq.push({ x: memory.curHillX, y: memory.curHillY });
      if (memory.hillSeq.length > 10) memory.hillSeq.shift();
    }
    memory.curHillX = hx; memory.curHillY = hy;
    memory.goalTick = -999; memory.path = null;
  }

  const teamsIn = {};
  let enemiesInTotal = 0;
  const enemiesInList = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    if (kh(e.x - hx, e.y - hy) <= hr) {
      const tk = e.team || ('b' + e.botId);
      teamsIn[tk] = (teamsIn[tk] || 0) + 1;
      enemiesInTotal++; enemiesInList.push(e);
    }
  }
  let alliesIn = 0, alliesInNearHp = 0;
  for (let i = 0; i < allies.length; i++) {
    if (kh(allies[i].x - hx, allies[i].y - hy) <= hr) {
      alliesIn++;
      teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
      alliesInNearHp += allies[i].hp || 0;
    }
  }
  const selfHillD = kh(self.x - hx, self.y - hy);
  const meIn = selfHillD <= hr;
  if (meIn) teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
  const ourIn = alliesIn + (meIn ? 1 : 0);
  const teamKeysIn = Object.keys(teamsIn);
  const scoringTeam = teamKeysIn.length === 1 ? teamKeysIn[0] : null;
  const ourSoloScoring = scoringTeam === self.team;
  const rivalSoloScoring = scoringTeam !== null && scoringTeam !== self.team;
  const multiContested = teamKeysIn.length > 1;

  let nearestAllyHillD = Infinity;
  for (let i = 0; i < allies.length; i++) {
    const d = kh(allies[i].x - hx, allies[i].y - hy);
    if (d < nearestAllyHillD) nearestAllyHillD = d;
  }
  const amClosestToHill = selfHillD <= nearestAllyHillD + 35;

  const foeInHillNear = enemiesInList.length ? enemiesInList[0] : null;
  const mustContest = rivalSoloScoring && selfHillD < 440 && self.hp >= 26 && (
    amClosestToHill ||
    rivalMaxScore >= myScore - 8 ||
    rivalMaxScore >= targetScore - 22 ||
    (foeInHillNear && kh(foeInHillNear.x - self.x, foeInHillNear.y - self.y) < 300)
  );
  const winRushContest = rivalSoloScoring && rivalMaxScore >= targetScore - 6 && selfHillD < 620;

  let cap = null;
  for (let i = 0; i < allies.length; i++) {
    const id = allies[i].botId || allies[i].name || '';
    if (id === 'gemini-helium') { cap = allies[i]; break; }
  }
  if (!cap && allies.length) {
    let bestCapD = Infinity;
    for (let i = 0; i < allies.length; i++) {
      const d = kh(allies[i].x - hx, allies[i].y - hy) + kh(allies[i].x - self.x, allies[i].y - self.y) * 0.25;
      if (d < bestCapD) { bestCapD = d; cap = allies[i]; }
    }
  }

  let teamCX = self.x, teamCY = self.y;
  for (let i = 0; i < allies.length; i++) { teamCX += allies[i].x; teamCY += allies[i].y; }
  teamCX /= (allies.length + 1); teamCY /= (allies.length + 1);

  for (let i = 0; i < allies.length; i++) {
    const a = allies[i], s = a.say || '';
    if (memory.allySays[a.id] !== s) {
      memory.allySays[a.id] = s;
      if (/^1(?:\s|$)|集火/.test(s) || s.indexOf('红') >= 0) { memory.radioMode = 'focus'; memory.radioTick = tick; }
      else if (/^2(?:\s|$)|占点/.test(s) || s.indexOf('断') >= 0) { memory.radioMode = 'cap'; memory.radioTick = tick; }
      else if (/^3(?:\s|$)|撤/.test(s) || s.indexOf('退') >= 0) { memory.radioMode = 'retreat'; memory.radioTick = tick; }
      else if (/^(T|t)(?:\s|$)|转点/.test(s) || s.indexOf('转') >= 0) { memory.radioMode = 'rotate'; memory.radioTick = tick; }
    }
  }
  if (tick - memory.radioTick > 170) memory.radioMode = '';

  const nextShiftTick = typeof hill.nextShiftTick === 'number' ? hill.nextShiftTick : -1;
  const secToShift = nextShiftTick > tick ? (nextShiftTick - tick) * dt : 99;

  let say = '';
  const setSay = (code, text, minGap) => {
    if (say) return;
    if (tick - (memory.lastCodeByType[code] || -999) < (minGap || 180)) return;
    if (tick - memory.lastSayCodeTick < 75) return;
    memory.lastCodeByType[code] = tick; memory.lastSayCodeTick = tick;
    say = text;
  };
  if (secToShift <= 2.0 && secToShift > 0 && memory.lastTurnShift !== nextShiftTick) {
    memory.lastTurnShift = nextShiftTick;
    setSay('T', 'T', 120);
  }

  const foes = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    let svx = e.vx || 0, svy = e.vy || 0;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = svx * 0.72 + ((e.x - tr.x) / dtSec) * 0.28;
      svy = svy * 0.72 + ((e.y - tr.y) / dtSec) * 0.28;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 135) { svx = svx / sp * 135; svy = svy / sp * 135; }
    const dSelf = kh(e.x - self.x, e.y - self.y);
    const lvx = svx * 0.94, lvy = svy * 0.94;
    const inHill = kh(e.x - hx, e.y - hy) <= hr;
    const r = e.radius || 18;
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    const hp = e.hp === undefined ? 100 : e.hp;
    const effHp = hp + (e.shield ? 14 : 0);
    const dTeam = kh(e.x - teamCX, e.y - teamCY);
    let score = (110 - effHp) * 1.85 - dSelf * 0.3;
    if (inHill) score += 135;
    if (los) score += 45;
    if (threatAim < 0.28 && dSelf < 470) score += 30;
    if (hp <= baseDmg * 2) score += 60;
    if (e.id === memory.lockId && tick < memory.lockUntil) score += 36;
    if (dTeam < 260) score += 24;
    if (cap && kh(e.x - cap.x, e.y - cap.y) < 180) score += 22;
    if (memory.radioMode === 'focus') score += (110 - effHp) * 1.4 + (los ? 40 : 0);
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: hp, shield: e.shield || 0,
      r: r, hitR: r + 3.1, d: dSelf, dTeam: dTeam,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, score: score, inHill: inHill, aimPrio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);

  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || tick >= memory.lockUntil) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 34; }
    else locked = null;
  }
  if (memory.radioMode === 'focus') {
    let bestFocus = null, bestFs = -Infinity;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const fs = -f.hp * 5 - f.dTeam * 0.35 + (f.inHill ? 120 : 0) + (f.los ? 70 : 0);
      if (fs > bestFs) { bestFs = fs; bestFocus = f; }
    }
    if (bestFocus) { locked = bestFocus; memory.lockId = locked.id; memory.lockUntil = tick + 25; }
  }
  for (let i = 0; i < foes.length; i++) foes[i].aimPrio = locked && foes[i].id === locked.id ? 1.5 : 1.0;
  const rayFoes = foes.slice(0, 6);

  if (locked && locked.los && locked.hp <= 28) {
    setSay('1', '1', 200);
  } else if ((mustContest || winRushContest) && meIn) {
    setSay('2', '2', 200);
  }

  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id || (b.team && b.team === self.team)) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' && b.life > 0 ? b.life : 0.65;
    const maxD = Math.min(0.68 * sp, lifeLeft * sp);
    const bMaxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, bMaxB, b.bounces || 0, [], sp, selfR + 1, bulletSegs);
  }

  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9, bestShotId = locked ? locked.id : -1;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
      let q = kAngleQuality(tr);
      if (memory.shot && Math.abs(kw(a - memory.shot.angle)) < 0.015) q += 6;
      if (q > bestQ) { bestQ = q; bestAngle = a; bestShotId = tr.bestId; }
    }
  };

  const curTurret = self.turretAngle || 0;
  const heavyDue = !memory.shot || tick - memory.shot.tick >= 11 ||
    (locked && memory.shot.targetId !== locked.id && tick - memory.lastHeavySearch >= 7);
  if (heavyDue) {
    memory.lastHeavySearch = tick;
    const angles = [curTurret];
    const nDirect = Math.min(foes.length, 4);
    for (let i = 0; i < nDirect; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.016, foes[i].aim - 0.016);
    }
    if (maxBounces >= 1 && locked && (!locked.los || memory.shot.bestQ < 120)) {
      const ricoTargets = [locked];
      if (foes.length > 1 && locked.hp > 40) ricoTargets.push(foes[1]);
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          const out = [];
          for (let i = 0; i < lines.length; i++) {
            const L = lines[i];
            if (Math.abs(L - pos) > 560) continue;
            out.push({ L: L, s: Math.abs(L - pos) + Math.abs(L - selfPos) * 0.8 });
          }
          out.sort((a, b) => a.s - b.s);
          return out.slice(0, 2).map(o => o.L);
        };
        const vs = pickLines(memory.vLines, tg.x, self.x);
        const hs = pickLines(memory.hLines, tg.y, self.y);
        const lines = [];
        for (let i = 0; i < vs.length; i++) lines.push({ axis: 0, pos: vs[i] });
        for (let i = 0; i < hs.length; i++) lines.push({ axis: 1, pos: hs[i] });
        for (let i = 0; i < lines.length; i++) {
          const ba = kBankAngle(self.x, self.y, tg, lines[i].axis, lines[i].pos, bSpeed);
          angles.push(ba, ba + 0.011, ba - 0.011);
        }
      }
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: locked ? locked.id : -1, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [curTurret, a0, a0 + 0.01, a0 - 0.01, a0 + 0.02, a0 - 0.02];
    if (locked) local.push(locked.aim, locked.aim + 0.014, locked.aim - 0.014);
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: bestShotId >= 0 ? bestShotId : memory.shot.targetId, tick: tick, bestQ: bestQ };
  }

  let nearThreatD = Infinity, nearestFoe = null;
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].d < nearThreatD) { nearThreatD = foes[i].d; nearestFoe = foes[i]; }
  }
  const lowHp = self.hp <= maxHp * 0.34;
  const retreatNow = (lowHp && !winRushContest && !(mustContest && self.hp > 20)) ||
    (memory.radioMode === 'retreat' && tick - memory.radioTick < 150 && self.hp < maxHp * 0.55 && !winRushContest);

  if (retreatNow && (tick > memory.coverUntil || !memory.coverPt)) {
    memory.coverPt = kCoverPoint(state, hillObj, foes, clearR, self, memory.flankSign || 1);
    memory.coverUntil = tick + 85;
  }
  if (!retreatNow && self.hp > maxHp * 0.52) memory.coverUntil = -1;

  if (memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 20);
    if (!still || tick > memory.pickUntil) memory.pickGoal = null;
  }
  const canDetourPickup = !(mustContest || winRushContest || retreatNow || (ourSoloScoring && enemiesInTotal === 0 && ourIn <= 1));
  if (!memory.pickGoal && canDetourPickup) {
    let bestPick = null, bestVal = 42;
    const preferWest = (memory.spawnSide || (self.x < arena.width * 0.5 ? -1 : 1)) < 0;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 440) continue;
      let val = 0;
      const isOpening = tick < 760 && kh(p.x - hx, p.y - hy) > 160;
      if (p.type === 'heal') {
        const nearCapWounded = cap && cap.hp < 72 && kh(cap.x - p.x, cap.y - p.y) < 150 && self.hp > 42;
        if (self.hp < maxHp * 0.78 && !nearCapWounded) val = 90 + (maxHp - self.hp) * 3.3 - pd * 0.5;
      } else if (p.type === 'shield') {
        val = self.shield ? 6 : (preferWest && isOpening ? 260 : 135) - pd * 0.42;
      } else if (p.type === 'rapid') {
        val = self.rapid ? 10 : (!preferWest && isOpening ? 240 : 112) - pd * 0.42;
      }
      if (isOpening) val -= Math.max(0, kh(p.x - hx, p.y - hy) - selfHillD) * 0.2;
      if (val > bestVal) { bestVal = val; bestPick = p; }
    }
    if (bestPick) {
      const np = kNearestFree(arena, bestPick.x, bestPick.y, clearR);
      memory.pickGoal = { x: np.x, y: np.y };
      memory.pickUntil = tick + (tick < 760 ? 230 : 135);
    }
  }

  const capAngle = cap ? Math.atan2(cap.y - hy, cap.x - hx) : Math.atan2(self.y - hy, self.x - hx);
  const flankAngle = capAngle + (memory.flankSign || 1) * 0.98;
  let ax, ay;
  if (winRushContest || (mustContest && (memory.radioMode === 'cap' || rivalMaxScore >= myScore))) {
    let ex = 0, ey = 0;
    if (enemiesInList.length) {
      ex = enemiesInList[0].x - hx; ey = enemiesInList[0].y - hy;
    }
    const el = kh(ex, ey) || 1;
    ax = hx + ex / el * Math.min(28, el * 0.35);
    ay = hy + ey / el * Math.min(28, el * 0.35);
  } else if (retreatNow) {
    const awayA = nearestFoe ? Math.atan2(self.y - nearestFoe.y, self.x - nearestFoe.x) : flankAngle;
    ax = hx + Math.cos(awayA) * (hr + 64);
    ay = hy + Math.sin(awayA) * (hr + 64);
  } else if (ourSoloScoring || teamKeysIn.length === 0) {
    ax = hx + Math.cos(flankAngle) * (hr * 0.44);
    ay = hy + Math.sin(flankAngle) * (hr * 0.44);
  } else if (multiContested) {
    const ringR = (ourIn >= 2 && alliesInNearHp + self.hp >= 150 && self.hp >= 52) ? (hr - 18) : (hr + 38);
    ax = hx + Math.cos(flankAngle) * ringR;
    ay = hy + Math.sin(flankAngle) * ringR;
  } else {
    ax = hx + Math.cos(flankAngle) * (hr + 12);
    ay = hy + Math.sin(flankAngle) * (hr + 12);
  }

  let rawGX = ax, rawGY = ay;
  if (retreatNow && memory.coverUntil > tick && memory.coverPt) {
    rawGX = memory.coverPt.x; rawGY = memory.coverPt.y;
  } else if (memory.pickGoal && !(mustContest || winRushContest)) {
    rawGX = memory.pickGoal.x; rawGY = memory.pickGoal.y;
  } else if (secToShift <= 2.0 && secToShift > 0.4 && !winRushContest && !mustContest &&
      (ourSoloScoring || memory.radioMode === 'rotate')) {
    const pred = kPredictNextHill(memory, arena, hillObj);
    const blend = secToShift < 1.1 ? 0.42 : 0.24;
    rawGX = ax + (pred.x - hx) * blend;
    rawGY = ay + (pred.y - hy) * blend;
  }

  const fnp = kNearestFree(arena, rawGX, rawGY, clearR);
  const newGoalMoved = memory.goalX === null || kh(fnp.x - memory.goalX, fnp.y - memory.goalY) > 26;
  if (newGoalMoved || tick - memory.goalTick >= 14) {
    memory.goalX = fnp.x; memory.goalY = fnp.y; memory.goalTick = tick;
    if (newGoalMoved) memory.path = null;
  }

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  let tvx = 0, tvy = 0;
  const stayCircle = (ourSoloScoring || (meIn && !rivalSoloScoring)) &&
    !retreatNow && !memory.pickGoal && !mustContest && !winRushContest;

  if (goalD > 15) {
    const directOK = goalD < 215 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 36;
      if (!memory.path || tick - memory.pathTick > 26 || goalMoved || memory.pathIdx >= memory.path.length) {
        memory.path = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, clearR, memory.narrow);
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
    const a = Math.atan2(self.y - hy, self.x - hx) + Math.PI * 0.5 * ((tick % 240) < 120 ? 1 : -1);
    tvx = Math.cos(a) * 0.7; tvy = Math.sin(a) * 0.7;
  }

  let wx = 0, wy = 0;
  const ts = arena.tileSize;
  const cc0 = kc(Math.floor(self.x / ts) - 1, 0, arena.cols - 1), cc1 = kc(Math.floor(self.x / ts) + 1, 0, arena.cols - 1);
  const rr0 = kc(Math.floor(self.y / ts) - 1, 0, arena.rows - 1), rr1 = kc(Math.floor(self.y / ts) + 1, 0, arena.rows - 1);
  for (let r = rr0; r <= rr1; r++) {
    for (let c = cc0; c <= cc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const qx = kc(self.x, c * ts, (c + 1) * ts), qy = kc(self.y, r * ts, (r + 1) * ts);
      let dx = self.x - qx, dy = self.y - qy, d = kh(dx, dy);
      if (d < 33) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (33 - d) / 33 * 1.05;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 54 && d > 0.1) { wx += dx / d * (54 - d) / 54 * 0.9; wy += dy / d * (54 - d) / 54 * 0.9; }
  }
  for (let fi = 0; fi < foes.length && fi < 3; fi++) {
    const f = foes[fi];
    const dx = self.x - f.x, dy = self.y - f.y, d = kh(dx, dy);
    const nearR = (lowHp || retreatNow) ? 210 : 135;
    if (d < nearR && d > 0.1) {
      const push = (nearR - d) / nearR * (lowHp ? 1.8 : 1.1);
      wx += dx / d * push; wy += dy / d * push;
    }
  }

  let desX = tvx + wx, desY = tvy + wy;
  let dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(self.angle || 0); desY = Math.sin(self.angle || 0); }
  else { desX /= dl; desY /= dl; }

  let steerAngle = Math.atan2(desY, desX), bestHScore = -Infinity;
  const times = [0.07, 0.16, 0.27, 0.4, 0.55, 0.7];
  const baseSpeed = 105 * (kTile(arena, self.x, self.y) === 3 ? 0.55 : 1) * (self.rapid ? 1 : 1);
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.6 + Math.cos(kw(a - (self.angle || 0))) * 0.6;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 170;
    if (!kCircleFree(arena, self.x + ca * 42, self.y + sa * 42, clearR)) s -= 46;
    if (!kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) s -= 16;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * baseSpeed * t, py = self.y + sa * baseSpeed * t;
      if (!kCircleFree(arena, px, py, selfR + 1)) { s -= 40; continue; }
      if (stayCircle) {
        const hd = kh(px - hx, py - hy);
        if (hd > hr - 14) s -= (hd - (hr - 14)) * 1.5 + 5;
      }
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 15) s -= (selfR + 15 - edgeD) * 1.4;
      if (kTile(arena, px, py) === 3) s -= 6;
      if (state.zone && state.zone.active) {
        const zd = kh(px - state.zone.x, py - state.zone.y);
        if (zd > state.zone.radius - 20) s -= 120;
      }

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.03 || t > sg.t1 + 0.03) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 50) s -= ((50 - bd) / 50) * (ti <= 1 ? 135 : (ti <= 3 ? 88 : 50));
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 18) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 7) {
      let bestEsc = steerAngle, bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 34, self.y + sa * 34, clearR)) es += 30; else es -= 80;
        if (kCircleFree(arena, self.x + ca * 70, self.y + sa * 70, clearR)) es += 25; else es -= 22;
        es += (ca * (memory.goalX - self.x) + sa * (memory.goalY - self.y)) / Math.max(1, goalD) * 9;
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 32;
      memory.escapeAngle = bestEsc;
      memory.path = null;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.17) * 0.16;
  }

  let outAim = bestAngle;
  let brickAim = null;
  if (locked && locked.d < 270 && !locked.los && (!memory.shot || memory.shot.bestQ < 40)) {
    const dx = Math.cos(locked.aim), dy = Math.sin(locked.aim);
    for (let d = 26; d <= 100; d += 6) {
      const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
      if (t === 1) break;
      if (t === 2) { brickAim = Math.atan2(py - self.y, px - self.x); break; }
    }
  }

  let fire = false;
  if ((self.cooldown || 0) <= 0.032) {
    const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
    let goodShot = false;
    if (trNow.bestId >= 0 && trNow.bestTime < bulletLife - 0.1) {
      if (trNow.bestB === 0 && trNow.bestD <= trNow.bestR - 1.2) goodShot = true;
      else if (trNow.bestB >= 1 && trNow.bestD <= trNow.bestR - 2.4 && trNow.bestWall > 52) {
        let tgHp = 100;
        for (let i = 0; i < foes.length; i++) if (foes[i].id === trNow.bestId) tgHp = foes[i].hp;
        if (!locked || !locked.los || tgHp <= 42) goodShot = true;
      }
    }
    const muzzleT = kTile(arena, self.x + Math.cos(curTurret) * 25, self.y + Math.sin(curTurret) * 25);
    if (muzzleT === 1) goodShot = false;
    if (goodShot) fire = true;
    else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.05) {
      if (muzzleT !== 1) { fire = true; outAim = brickAim; }
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 60)) outAim = brickAim;

  const curAngle = self.angle || 0;
  let chassisGoal = steerAngle;
  let reverse = false;
  const rawDiff = kw(steerAngle - curAngle);
  if (Math.abs(rawDiff) > 2.25) {
    const backX = self.x - Math.cos(curAngle) * 38, backY = self.y - Math.sin(curAngle) * 38;
    if (kCircleFree(arena, backX, backY, clearR)) {
      reverse = true;
      chassisGoal = kw(steerAngle + Math.PI);
    }
  }
  const diff = kw(chassisGoal - curAngle);
  const turn = kc(diff * 3.6, -1, 1);
  let move = reverse ? -0.88 : kc(0.68 + 0.32 * Math.cos(rawDiff), 0.52, 1);
  if (tick < memory.escapeUntil) move = reverse ? -0.95 : 0.95;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };
  if (say && say.length <= 24) out.say = say;
  return out;
}
```

## 现场编译急救（仅一次）
请根据下方实际预检错误修复失败稿。保留原有策略，只回复完整的 javascript 围栏控制器。
错误栈
冒烟测试第 1 帧（tick=0）：TypeError: Cannot read properties of null (reading 'bestQ')
    at think (eval at compile (evalmachine.<anonymous>:11:17), <anonymous>:643:66)
    at self.onmessage (evalmachine.<anonymous>:48:39)
    at MessagePort.<anonymous> ([worker eval]:4:39)
    at [nodejs.internal.kHybridDispatch] (node:internal/event_target:869:20)
    at MessagePort.<anonymous> (node:internal/per_context/messageport:23:28)

失败稿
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
  const steps = Math.max(1, Math.ceil(d / 15));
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

function kFindPath(state, sx, sy, gx, gy, clearR, narrow) {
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
  const dcA = [1, -1, 0, 0, 1, 1, -1, -1], drA = [0, 0, 1, -1, 1, -1, 1, -1];
  let found = false, expand = 0;
  while (heap.length > 0 && expand++ < 850) {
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.6 : (t === 4 ? 0.85 : 1));
      if (narrow && narrow[ni]) cost += 1.8;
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
  for (let i = 0; i < 4; i++) {
    t = kc(t, 0, 1.8);
    const px = tx + vx * t, py = ty + vy * t;
    t = kh(px - sx, py - sy) / speed;
  }
  t = kc(t, 0, 1.8);
  return Math.atan2(ty + vy * t - sy, tx + vx * t - sx);
}

function kReflectPt(x, y, axis, pos) {
  return axis === 0 ? { x: 2 * pos - x, y: y } : { x: x, y: 2 * pos - y };
}

function kBankAngle(selfX, selfY, tg, axis, pos, bSpeed) {
  const directD = kh(tg.x - selfX, tg.y - selfY);
  const t0 = kc(directD / bSpeed, 0, 1.3);
  const mp0 = kReflectPt(tg.x + tg.vx * t0, tg.y + tg.vy * t0, axis, pos);
  const pathLen = kh(mp0.x - selfX, mp0.y - selfY);
  const t1 = kc(pathLen / bSpeed, 0, 1.4);
  const mp = kReflectPt(tg.x + tg.vx * t1, tg.y + tg.vy * t1, axis, pos);
  return Math.atan2(mp.y - selfY, mp.x - selfX);
}

function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, targets, bSpeed, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minR: 21, minTime: 0, minId: -1, minB: startBounces,
    bestU: -1e9, bestId: -1, bestD: 9999, bestR: 21, bestTime: 0, bestB: startBounces, bestWall: 9999,
    firstWall: maxDist, brick: false
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; res.brick = st0 === 2; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 420) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 420) {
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

    for (let i = 0; i < targets.length; i++) {
      const f = targets[i];
      const fx = kc(f.x + f.vx * tStart, 18, arena.width - 18);
      const fy = kc(f.y + f.vy * tStart, 18, arena.height - 18);
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      u = kc(u, 0, dtSeg);
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) {
        res.minD = d; res.minR = f.hitR; res.minTime = timeAbs; res.minId = f.id; res.minB = bounces;
      }
      const reach = f.hitR + 5;
      if (d < reach) {
        let val = (reach - d) * 3.5 - timeAbs * 9 + (f.aimPrio || 1) * 22 - bounces * 28;
        if (d <= f.hitR - 1.5) val += 52;
        if (f.hp <= 28) val += 42;
        if (f.inHill) val += 20;
        if (val > res.bestU) {
          res.bestU = val; res.bestId = f.id;
          res.bestD = d; res.bestR = f.hitR; res.bestTime = timeAbs; res.bestB = bounces;
          res.bestWall = sawWall ? res.firstWall : 9999;
        }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
    if (hitType === 2) { res.brick = true; break; }
    bounces++;
    if (bounces > maxBounces) break;
    const odx = dx, ody = dy;
    if (vCross) dx = -dx;
    if (hCross) dy = -dy;
    px = x0 + odx * segLen + dx * 0.7;
    py = y0 + ody * segLen + dy * 0.7;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kAngleQuality(tr) {
  if (tr.bestId >= 0) return 1000 + tr.bestU - tr.bestB * 45;
  return -tr.minD * 1.25 - tr.minTime * 8 - 30 - tr.minB * 20;
}

function kPredictNextHill(memory, arena, hill) {
  const seq = memory.hillSeq || [];
  const n = seq.length;
  if (n >= 5) {
    for (let p = 2; p <= 4; p++) {
      if (n < p * 2 + 1) continue;
      const a = seq[n - 1], b = seq[n - 1 - p];
      if (kh(a.x - b.x, a.y - b.y) < 35) {
        const cand = seq[n - p];
        if (kh(cand.x - hill.x, cand.y - hill.y) > 30) return { x: cand.x, y: cand.y };
      }
    }
  }
  const mx = arena.width - hill.x, my = arena.height - hill.y;
  if (kh(mx - hill.x, my - hill.y) > 120) return { x: mx, y: my };
  const baseA = Math.atan2(hill.y - arena.height * 0.5, hill.x - arena.width * 0.5);
  const a = (kh(hill.x - arena.width * 0.5, hill.y - arena.height * 0.5) < 30 ? 0.7 : baseA + 2.2);
  return { x: arena.width * 0.5 + Math.cos(a) * 185, y: arena.height * 0.5 + Math.sin(a) * 185 };
}

function kCoverPoint(state, hill, foes, clearR, self, flankSign) {
  const arena = state.arena;
  let best = null, bestS = -Infinity;
  const radii = [hill.radius + 22, hill.radius + 58, hill.radius + 95];
  for (let ri = 0; ri < radii.length; ri++) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24 + 0.11;
      const px = hill.x + Math.cos(a) * radii[ri], py = hill.y + Math.sin(a) * radii[ri];
      if (!kCircleFree(arena, px, py, clearR)) continue;
      if (kh(px - self.x, py - self.y) > 290) continue;
      if (!kCorridorClear(arena, self.x, self.y, px, py, clearR)) continue;
      let s = -kh(px - self.x, py - self.y) * 0.35 + (Math.cos(a) * flankSign) * 8;
      for (let j = 0; j < foes.length && j < 4; j++) {
        const e = foes[j];
        const d = kh(px - e.x, py - e.y);
        if (d < 165) s -= (165 - d) * 2.4;
        else if (d < 340) s += 14;
        if (!kLosClear(arena, px, py, e.x, e.y)) s += 42;
      }
      if (kTile(arena, px, py) === 3) s -= 35;
      if (s > bestS) { bestS = s; best = { x: px, y: py }; }
    }
  }
  return best || kNearestFree(arena, hill.x, hill.y + flankSign * (hill.radius + 55), clearR);
}

function think(state, memory) {
  const rules = state.rules || {}, constants = state.constants || {}, modeCfg = state.modeConfig || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0, dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const baseDmg = rules.damage || 14;
  const bulletLife = constants.bulletLifeSec || 5;
  const selfR = self.radius || constants.tankRadius || 18;
  const clearR = selfR + 1.2;
  const shotMaxDist = Math.min(1400, bSpeed * bulletLife * 0.94);
  const maxHp = self.maxHp || rules.maxHp || 100;

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastTick = tick;
    const spawnA = Math.atan2(self.y - arena.height * 0.5, self.x - arena.width * 0.5);
    memory.flankSign = Math.cos(spawnA) >= 0 ? 1 : -1;
    memory.spawnSide = self.x < arena.width * 0.5 ? -1 : 1;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999;
    memory.lastPGX = -9999; memory.lastPGY = -9999;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.allySays = {};
    memory.radioMode = ''; memory.radioTick = -999;
    memory.lastSayCodeTick = -999; memory.lastCodeByType = { '1': -999, '2': -999, '3': -999, T: -999 };
    memory.pickGoal = null; memory.pickUntil = -1;
    memory.coverUntil = -1; memory.coverPt = null;
    memory.hillSeq = []; memory.curHillX = null; memory.curHillY = null;
    memory.lastTurnShift = -1;

    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] === 1) {
          vSet[c * arena.tileSize] = true; vSet[(c + 1) * arena.tileSize] = true;
          hSet[r * arena.tileSize] = true; hSet[(r + 1) * arena.tileSize] = true;
        }
      }
    }
    memory.vLines = Object.keys(vSet).map(Number).sort((a, b) => a - b);
    memory.hLines = Object.keys(hSet).map(Number).sort((a, b) => a - b);

    memory.narrow = new Uint8Array(arena.cols * arena.rows);
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        let walls = 0;
        const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
        for (let k = 0; k < 4; k++) {
          const cc = nb[k][0], rr = nb[k][1];
          if (cc < 0 || rr < 0 || cc >= arena.cols || rr >= arena.rows || arena.grid[rr][cc] === 1 || arena.grid[rr][cc] === 2) walls++;
        }
        if (walls >= 2) memory.narrow[r * arena.cols + c] = 1;
      }
    }
  }
  memory.lastTick = tick;

  const alliesAll = state.allies || [];
  const allies = [];
  for (let i = 0; i < alliesAll.length; i++) {
    if (alliesAll[i].hp === undefined || alliesAll[i].hp > 0) allies.push(alliesAll[i]);
  }
  const rawFoes = state.enemies || [];
  const pickups = state.pickups || [];

  const hill = state.hill || {};
  const hx = typeof hill.x === 'number' ? hill.x : arena.width * 0.5;
  const hy = typeof hill.y === 'number' ? hill.y : arena.height * 0.5;
  const hr = hill.radius || modeCfg.hillRadius || 92;
  const targetScore = hill.targetScore || modeCfg.targetScore || 100;
  const teamScores = hill.teamScores || {};
  const myScore = teamScores[self.team] || 0;
  const hillObj = { x: hx, y: hy, radius: hr };

  let rivalMaxScore = 0;
  for (const key in teamScores) {
    if (key !== self.team && teamScores[key] > rivalMaxScore) rivalMaxScore = teamScores[key];
  }

  if (memory.curHillX === null || kh(hx - memory.curHillX, hy - memory.curHillY) > 24) {
    if (memory.curHillX !== null) {
      memory.hillSeq.push({ x: memory.curHillX, y: memory.curHillY });
      if (memory.hillSeq.length > 10) memory.hillSeq.shift();
    }
    memory.curHillX = hx; memory.curHillY = hy;
    memory.goalTick = -999; memory.path = null;
  }

  const teamsIn = {};
  let enemiesInTotal = 0;
  const enemiesInList = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    if (kh(e.x - hx, e.y - hy) <= hr) {
      const tk = e.team || ('b' + e.botId);
      teamsIn[tk] = (teamsIn[tk] || 0) + 1;
      enemiesInTotal++; enemiesInList.push(e);
    }
  }
  let alliesIn = 0, alliesInNearHp = 0;
  for (let i = 0; i < allies.length; i++) {
    if (kh(allies[i].x - hx, allies[i].y - hy) <= hr) {
      alliesIn++;
      teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
      alliesInNearHp += allies[i].hp || 0;
    }
  }
  const selfHillD = kh(self.x - hx, self.y - hy);
  const meIn = selfHillD <= hr;
  if (meIn) teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
  const ourIn = alliesIn + (meIn ? 1 : 0);
  const teamKeysIn = Object.keys(teamsIn);
  const scoringTeam = teamKeysIn.length === 1 ? teamKeysIn[0] : null;
  const ourSoloScoring = scoringTeam === self.team;
  const rivalSoloScoring = scoringTeam !== null && scoringTeam !== self.team;
  const multiContested = teamKeysIn.length > 1;

  let nearestAllyHillD = Infinity;
  for (let i = 0; i < allies.length; i++) {
    const d = kh(allies[i].x - hx, allies[i].y - hy);
    if (d < nearestAllyHillD) nearestAllyHillD = d;
  }
  const amClosestToHill = selfHillD <= nearestAllyHillD + 35;

  const foeInHillNear = enemiesInList.length ? enemiesInList[0] : null;
  const mustContest = rivalSoloScoring && selfHillD < 440 && self.hp >= 26 && (
    amClosestToHill ||
    rivalMaxScore >= myScore - 8 ||
    rivalMaxScore >= targetScore - 22 ||
    (foeInHillNear && kh(foeInHillNear.x - self.x, foeInHillNear.y - self.y) < 300)
  );
  const winRushContest = rivalSoloScoring && rivalMaxScore >= targetScore - 6 && selfHillD < 620;

  let cap = null;
  for (let i = 0; i < allies.length; i++) {
    const id = allies[i].botId || allies[i].name || '';
    if (id === 'gemini-helium') { cap = allies[i]; break; }
  }
  if (!cap && allies.length) {
    let bestCapD = Infinity;
    for (let i = 0; i < allies.length; i++) {
      const d = kh(allies[i].x - hx, allies[i].y - hy) + kh(allies[i].x - self.x, allies[i].y - self.y) * 0.25;
      if (d < bestCapD) { bestCapD = d; cap = allies[i]; }
    }
  }

  let teamCX = self.x, teamCY = self.y;
  for (let i = 0; i < allies.length; i++) { teamCX += allies[i].x; teamCY += allies[i].y; }
  teamCX /= (allies.length + 1); teamCY /= (allies.length + 1);

  for (let i = 0; i < allies.length; i++) {
    const a = allies[i], s = a.say || '';
    if (memory.allySays[a.id] !== s) {
      memory.allySays[a.id] = s;
      if (/^1(?:\s|$)|集火/.test(s) || s.indexOf('红') >= 0) { memory.radioMode = 'focus'; memory.radioTick = tick; }
      else if (/^2(?:\s|$)|占点/.test(s) || s.indexOf('断') >= 0) { memory.radioMode = 'cap'; memory.radioTick = tick; }
      else if (/^3(?:\s|$)|撤/.test(s) || s.indexOf('退') >= 0) { memory.radioMode = 'retreat'; memory.radioTick = tick; }
      else if (/^(T|t)(?:\s|$)|转点/.test(s) || s.indexOf('转') >= 0) { memory.radioMode = 'rotate'; memory.radioTick = tick; }
    }
  }
  if (tick - memory.radioTick > 170) memory.radioMode = '';

  const nextShiftTick = typeof hill.nextShiftTick === 'number' ? hill.nextShiftTick : -1;
  const secToShift = nextShiftTick > tick ? (nextShiftTick - tick) * dt : 99;

  let say = '';
  const setSay = (code, text, minGap) => {
    if (say) return;
    if (tick - (memory.lastCodeByType[code] || -999) < (minGap || 180)) return;
    if (tick - memory.lastSayCodeTick < 75) return;
    memory.lastCodeByType[code] = tick; memory.lastSayCodeTick = tick;
    say = text;
  };
  if (secToShift <= 2.0 && secToShift > 0 && memory.lastTurnShift !== nextShiftTick) {
    memory.lastTurnShift = nextShiftTick;
    setSay('T', 'T', 120);
  }

  const foes = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    let svx = e.vx || 0, svy = e.vy || 0;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = svx * 0.72 + ((e.x - tr.x) / dtSec) * 0.28;
      svy = svy * 0.72 + ((e.y - tr.y) / dtSec) * 0.28;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 135) { svx = svx / sp * 135; svy = svy / sp * 135; }
    const dSelf = kh(e.x - self.x, e.y - self.y);
    const lvx = svx * 0.94, lvy = svy * 0.94;
    const inHill = kh(e.x - hx, e.y - hy) <= hr;
    const r = e.radius || 18;
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    const hp = e.hp === undefined ? 100 : e.hp;
    const effHp = hp + (e.shield ? 14 : 0);
    const dTeam = kh(e.x - teamCX, e.y - teamCY);
    let score = (110 - effHp) * 1.85 - dSelf * 0.3;
    if (inHill) score += 135;
    if (los) score += 45;
    if (threatAim < 0.28 && dSelf < 470) score += 30;
    if (hp <= baseDmg * 2) score += 60;
    if (e.id === memory.lockId && tick < memory.lockUntil) score += 36;
    if (dTeam < 260) score += 24;
    if (cap && kh(e.x - cap.x, e.y - cap.y) < 180) score += 22;
    if (memory.radioMode === 'focus') score += (110 - effHp) * 1.4 + (los ? 40 : 0);
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: hp, shield: e.shield || 0,
      r: r, hitR: r + 3.1, d: dSelf, dTeam: dTeam,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, score: score, inHill: inHill, aimPrio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);

  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || tick >= memory.lockUntil) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 34; }
    else locked = null;
  }
  if (memory.radioMode === 'focus') {
    let bestFocus = null, bestFs = -Infinity;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const fs = -f.hp * 5 - f.dTeam * 0.35 + (f.inHill ? 120 : 0) + (f.los ? 70 : 0);
      if (fs > bestFs) { bestFs = fs; bestFocus = f; }
    }
    if (bestFocus) { locked = bestFocus; memory.lockId = locked.id; memory.lockUntil = tick + 25; }
  }
  for (let i = 0; i < foes.length; i++) foes[i].aimPrio = locked && foes[i].id === locked.id ? 1.5 : 1.0;
  const rayFoes = foes.slice(0, 6);

  if (locked && locked.los && locked.hp <= 28) {
    setSay('1', '1', 200);
  } else if ((mustContest || winRushContest) && meIn) {
    setSay('2', '2', 200);
  }

  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id || (b.team && b.team === self.team)) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' && b.life > 0 ? b.life : 0.65;
    const maxD = Math.min(0.68 * sp, lifeLeft * sp);
    const bMaxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, bMaxB, b.bounces || 0, [], sp, selfR + 1, bulletSegs);
  }

  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9, bestShotId = locked ? locked.id : -1;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
      let q = kAngleQuality(tr);
      if (memory.shot && Math.abs(kw(a - memory.shot.angle)) < 0.015) q += 6;
      if (q > bestQ) { bestQ = q; bestAngle = a; bestShotId = tr.bestId; }
    }
  };

  const curTurret = self.turretAngle || 0;
  const heavyDue = !memory.shot || tick - memory.shot.tick >= 11 ||
    (locked && memory.shot.targetId !== locked.id && tick - memory.lastHeavySearch >= 7);
  if (heavyDue) {
    memory.lastHeavySearch = tick;
    const angles = [curTurret];
    const nDirect = Math.min(foes.length, 4);
    for (let i = 0; i < nDirect; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.016, foes[i].aim - 0.016);
    }
    if (maxBounces >= 1 && locked && (!locked.los || memory.shot.bestQ < 120)) {
      const ricoTargets = [locked];
      if (foes.length > 1 && locked.hp > 40) ricoTargets.push(foes[1]);
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          const out = [];
          for (let i = 0; i < lines.length; i++) {
            const L = lines[i];
            if (Math.abs(L - pos) > 560) continue;
            out.push({ L: L, s: Math.abs(L - pos) + Math.abs(L - selfPos) * 0.8 });
          }
          out.sort((a, b) => a.s - b.s);
          return out.slice(0, 2).map(o => o.L);
        };
        const vs = pickLines(memory.vLines, tg.x, self.x);
        const hs = pickLines(memory.hLines, tg.y, self.y);
        const lines = [];
        for (let i = 0; i < vs.length; i++) lines.push({ axis: 0, pos: vs[i] });
        for (let i = 0; i < hs.length; i++) lines.push({ axis: 1, pos: hs[i] });
        for (let i = 0; i < lines.length; i++) {
          const ba = kBankAngle(self.x, self.y, tg, lines[i].axis, lines[i].pos, bSpeed);
          angles.push(ba, ba + 0.011, ba - 0.011);
        }
      }
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: locked ? locked.id : -1, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [curTurret, a0, a0 + 0.01, a0 - 0.01, a0 + 0.02, a0 - 0.02];
    if (locked) local.push(locked.aim, locked.aim + 0.014, locked.aim - 0.014);
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: bestShotId >= 0 ? bestShotId : memory.shot.targetId, tick: tick, bestQ: bestQ };
  }

  let nearThreatD = Infinity, nearestFoe = null;
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].d < nearThreatD) { nearThreatD = foes[i].d; nearestFoe = foes[i]; }
  }
  const lowHp = self.hp <= maxHp * 0.34;
  const retreatNow = (lowHp && !winRushContest && !(mustContest && self.hp > 20)) ||
    (memory.radioMode === 'retreat' && tick - memory.radioTick < 150 && self.hp < maxHp * 0.55 && !winRushContest);

  if (retreatNow && (tick > memory.coverUntil || !memory.coverPt)) {
    memory.coverPt = kCoverPoint(state, hillObj, foes, clearR, self, memory.flankSign || 1);
    memory.coverUntil = tick + 85;
  }
  if (!retreatNow && self.hp > maxHp * 0.52) memory.coverUntil = -1;

  if (memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 20);
    if (!still || tick > memory.pickUntil) memory.pickGoal = null;
  }
  const canDetourPickup = !(mustContest || winRushContest || retreatNow || (ourSoloScoring && enemiesInTotal === 0 && ourIn <= 1));
  if (!memory.pickGoal && canDetourPickup) {
    let bestPick = null, bestVal = 42;
    const preferWest = (memory.spawnSide || (self.x < arena.width * 0.5 ? -1 : 1)) < 0;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 440) continue;
      let val = 0;
      const isOpening = tick < 760 && kh(p.x - hx, p.y - hy) > 160;
      if (p.type === 'heal') {
        const nearCapWounded = cap && cap.hp < 72 && kh(cap.x - p.x, cap.y - p.y) < 150 && self.hp > 42;
        if (self.hp < maxHp * 0.78 && !nearCapWounded) val = 90 + (maxHp - self.hp) * 3.3 - pd * 0.5;
      } else if (p.type === 'shield') {
        val = self.shield ? 6 : (preferWest && isOpening ? 260 : 135) - pd * 0.42;
      } else if (p.type === 'rapid') {
        val = self.rapid ? 10 : (!preferWest && isOpening ? 240 : 112) - pd * 0.42;
      }
      if (isOpening) val -= Math.max(0, kh(p.x - hx, p.y - hy) - selfHillD) * 0.2;
      if (val > bestVal) { bestVal = val; bestPick = p; }
    }
    if (bestPick) {
      const np = kNearestFree(arena, bestPick.x, bestPick.y, clearR);
      memory.pickGoal = { x: np.x, y: np.y };
      memory.pickUntil = tick + (tick < 760 ? 230 : 135);
    }
  }

  const capAngle = cap ? Math.atan2(cap.y - hy, cap.x - hx) : Math.atan2(self.y - hy, self.x - hx);
  const flankAngle = capAngle + (memory.flankSign || 1) * 0.98;
  let ax, ay;
  if (winRushContest || (mustContest && (memory.radioMode === 'cap' || rivalMaxScore >= myScore))) {
    let ex = 0, ey = 0;
    if (enemiesInList.length) {
      ex = enemiesInList[0].x - hx; ey = enemiesInList[0].y - hy;
    }
    const el = kh(ex, ey) || 1;
    ax = hx + ex / el * Math.min(28, el * 0.35);
    ay = hy + ey / el * Math.min(28, el * 0.35);
  } else if (retreatNow) {
    const awayA = nearestFoe ? Math.atan2(self.y - nearestFoe.y, self.x - nearestFoe.x) : flankAngle;
    ax = hx + Math.cos(awayA) * (hr + 64);
    ay = hy + Math.sin(awayA) * (hr + 64);
  } else if (ourSoloScoring || teamKeysIn.length === 0) {
    ax = hx + Math.cos(flankAngle) * (hr * 0.44);
    ay = hy + Math.sin(flankAngle) * (hr * 0.44);
  } else if (multiContested) {
    const ringR = (ourIn >= 2 && alliesInNearHp + self.hp >= 150 && self.hp >= 52) ? (hr - 18) : (hr + 38);
    ax = hx + Math.cos(flankAngle) * ringR;
    ay = hy + Math.sin(flankAngle) * ringR;
  } else {
    ax = hx + Math.cos(flankAngle) * (hr + 12);
    ay = hy + Math.sin(flankAngle) * (hr + 12);
  }

  let rawGX = ax, rawGY = ay;
  if (retreatNow && memory.coverUntil > tick && memory.coverPt) {
    rawGX = memory.coverPt.x; rawGY = memory.coverPt.y;
  } else if (memory.pickGoal && !(mustContest || winRushContest)) {
    rawGX = memory.pickGoal.x; rawGY = memory.pickGoal.y;
  } else if (secToShift <= 2.0 && secToShift > 0.4 && !winRushContest && !mustContest &&
      (ourSoloScoring || memory.radioMode === 'rotate')) {
    const pred = kPredictNextHill(memory, arena, hillObj);
    const blend = secToShift < 1.1 ? 0.42 : 0.24;
    rawGX = ax + (pred.x - hx) * blend;
    rawGY = ay + (pred.y - hy) * blend;
  }

  const fnp = kNearestFree(arena, rawGX, rawGY, clearR);
  const newGoalMoved = memory.goalX === null || kh(fnp.x - memory.goalX, fnp.y - memory.goalY) > 26;
  if (newGoalMoved || tick - memory.goalTick >= 14) {
    memory.goalX = fnp.x; memory.goalY = fnp.y; memory.goalTick = tick;
    if (newGoalMoved) memory.path = null;
  }

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  let tvx = 0, tvy = 0;
  const stayCircle = (ourSoloScoring || (meIn && !rivalSoloScoring)) &&
    !retreatNow && !memory.pickGoal && !mustContest && !winRushContest;

  if (goalD > 15) {
    const directOK = goalD < 215 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 36;
      if (!memory.path || tick - memory.pathTick > 26 || goalMoved || memory.pathIdx >= memory.path.length) {
        memory.path = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, clearR, memory.narrow);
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
    const a = Math.atan2(self.y - hy, self.x - hx) + Math.PI * 0.5 * ((tick % 240) < 120 ? 1 : -1);
    tvx = Math.cos(a) * 0.7; tvy = Math.sin(a) * 0.7;
  }

  let wx = 0, wy = 0;
  const ts = arena.tileSize;
  const cc0 = kc(Math.floor(self.x / ts) - 1, 0, arena.cols - 1), cc1 = kc(Math.floor(self.x / ts) + 1, 0, arena.cols - 1);
  const rr0 = kc(Math.floor(self.y / ts) - 1, 0, arena.rows - 1), rr1 = kc(Math.floor(self.y / ts) + 1, 0, arena.rows - 1);
  for (let r = rr0; r <= rr1; r++) {
    for (let c = cc0; c <= cc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const qx = kc(self.x, c * ts, (c + 1) * ts), qy = kc(self.y, r * ts, (r + 1) * ts);
      let dx = self.x - qx, dy = self.y - qy, d = kh(dx, dy);
      if (d < 33) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (33 - d) / 33 * 1.05;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 54 && d > 0.1) { wx += dx / d * (54 - d) / 54 * 0.9; wy += dy / d * (54 - d) / 54 * 0.9; }
  }
  for (let fi = 0; fi < foes.length && fi < 3; fi++) {
    const f = foes[fi];
    const dx = self.x - f.x, dy = self.y - f.y, d = kh(dx, dy);
    const nearR = (lowHp || retreatNow) ? 210 : 135;
    if (d < nearR && d > 0.1) {
      const push = (nearR - d) / nearR * (lowHp ? 1.8 : 1.1);
      wx += dx / d * push; wy += dy / d * push;
    }
  }

  let desX = tvx + wx, desY = tvy + wy;
  let dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(self.angle || 0); desY = Math.sin(self.angle || 0); }
  else { desX /= dl; desY /= dl; }

  let steerAngle = Math.atan2(desY, desX), bestHScore = -Infinity;
  const times = [0.07, 0.16, 0.27, 0.4, 0.55, 0.7];
  const baseSpeed = 105 * (kTile(arena, self.x, self.y) === 3 ? 0.55 : 1) * (self.rapid ? 1 : 1);
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.6 + Math.cos(kw(a - (self.angle || 0))) * 0.6;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 170;
    if (!kCircleFree(arena, self.x + ca * 42, self.y + sa * 42, clearR)) s -= 46;
    if (!kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) s -= 16;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * baseSpeed * t, py = self.y + sa * baseSpeed * t;
      if (!kCircleFree(arena, px, py, selfR + 1)) { s -= 40; continue; }
      if (stayCircle) {
        const hd = kh(px - hx, py - hy);
        if (hd > hr - 14) s -= (hd - (hr - 14)) * 1.5 + 5;
      }
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 15) s -= (selfR + 15 - edgeD) * 1.4;
      if (kTile(arena, px, py) === 3) s -= 6;
      if (state.zone && state.zone.active) {
        const zd = kh(px - state.zone.x, py - state.zone.y);
        if (zd > state.zone.radius - 20) s -= 120;
      }

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.03 || t > sg.t1 + 0.03) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 50) s -= ((50 - bd) / 50) * (ti <= 1 ? 135 : (ti <= 3 ? 88 : 50));
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 18) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 7) {
      let bestEsc = steerAngle, bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 34, self.y + sa * 34, clearR)) es += 30; else es -= 80;
        if (kCircleFree(arena, self.x + ca * 70, self.y + sa * 70, clearR)) es += 25; else es -= 22;
        es += (ca * (memory.goalX - self.x) + sa * (memory.goalY - self.y)) / Math.max(1, goalD) * 9;
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 32;
      memory.escapeAngle = bestEsc;
      memory.path = null;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.17) * 0.16;
  }

  let outAim = bestAngle;
  let brickAim = null;
  if (locked && locked.d < 270 && !locked.los && (!memory.shot || memory.shot.bestQ < 40)) {
    const dx = Math.cos(locked.aim), dy = Math.sin(locked.aim);
    for (let d = 26; d <= 100; d += 6) {
      const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
      if (t === 1) break;
      if (t === 2) { brickAim = Math.atan2(py - self.y, px - self.x); break; }
    }
  }

  let fire = false;
  if ((self.cooldown || 0) <= 0.032) {
    const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
    let goodShot = false;
    if (trNow.bestId >= 0 && trNow.bestTime < bulletLife - 0.1) {
      if (trNow.bestB === 0 && trNow.bestD <= trNow.bestR - 1.2) goodShot = true;
      else if (trNow.bestB >= 1 && trNow.bestD <= trNow.bestR - 2.4 && trNow.bestWall > 52) {
        let tgHp = 100;
        for (let i = 0; i < foes.length; i++) if (foes[i].id === trNow.bestId) tgHp = foes[i].hp;
        if (!locked || !locked.los || tgHp <= 42) goodShot = true;
      }
    }
    const muzzleT = kTile(arena, self.x + Math.cos(curTurret) * 25, self.y + Math.sin(curTurret) * 25);
    if (muzzleT === 1) goodShot = false;
    if (goodShot) fire = true;
    else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.05) {
      if (muzzleT !== 1) { fire = true; outAim = brickAim; }
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 60)) outAim = brickAim;

  const curAngle = self.angle || 0;
  let chassisGoal = steerAngle;
  let reverse = false;
  const rawDiff = kw(steerAngle - curAngle);
  if (Math.abs(rawDiff) > 2.25) {
    const backX = self.x - Math.cos(curAngle) * 38, backY = self.y - Math.sin(curAngle) * 38;
    if (kCircleFree(arena, backX, backY, clearR)) {
      reverse = true;
      chassisGoal = kw(steerAngle + Math.PI);
    }
  }
  const diff = kw(chassisGoal - curAngle);
  const turn = kc(diff * 3.6, -1, 1);
  let move = reverse ? -0.88 : kc(0.68 + 0.32 * Math.cos(rawDiff), 0.52, 1);
  if (tick < memory.escapeUntil) move = reverse ? -0.95 : 0.95;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };
  if (say && say.length <= 24) out.say = say;
  return out;
}


## 急救回复

## RAW COT 原始思考链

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

## 完整回复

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
  const steps = Math.max(1, Math.ceil(d / 15));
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

function kFindPath(state, sx, sy, gx, gy, clearR, narrow) {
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
  const dcA = [1, -1, 0, 0, 1, 1, -1, -1], drA = [0, 0, 1, -1, 1, -1, 1, -1];
  let found = false, expand = 0;
  while (heap.length > 0 && expand++ < 850) {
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.6 : (t === 4 ? 0.85 : 1));
      if (narrow && narrow[ni]) cost += 1.8;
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
  for (let i = 0; i < 4; i++) {
    t = kc(t, 0, 1.8);
    const px = tx + vx * t, py = ty + vy * t;
    t = kh(px - sx, py - sy) / speed;
  }
  t = kc(t, 0, 1.8);
  return Math.atan2(ty + vy * t - sy, tx + vx * t - sx);
}

function kReflectPt(x, y, axis, pos) {
  return axis === 0 ? { x: 2 * pos - x, y: y } : { x: x, y: 2 * pos - y };
}

function kBankAngle(selfX, selfY, tg, axis, pos, bSpeed) {
  const directD = kh(tg.x - selfX, tg.y - selfY);
  const t0 = kc(directD / bSpeed, 0, 1.3);
  const mp0 = kReflectPt(tg.x + tg.vx * t0, tg.y + tg.vy * t0, axis, pos);
  const pathLen = kh(mp0.x - selfX, mp0.y - selfY);
  const t1 = kc(pathLen / bSpeed, 0, 1.4);
  const mp = kReflectPt(tg.x + tg.vx * t1, tg.y + tg.vy * t1, axis, pos);
  return Math.atan2(mp.y - selfY, mp.x - selfX);
}

function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, targets, bSpeed, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minR: 21, minTime: 0, minId: -1, minB: startBounces,
    bestU: -1e9, bestId: -1, bestD: 9999, bestR: 21, bestTime: 0, bestB: startBounces, bestWall: 9999,
    firstWall: maxDist, brick: false
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; res.brick = st0 === 2; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 420) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 420) {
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

    for (let i = 0; i < targets.length; i++) {
      const f = targets[i];
      const fx = kc(f.x + f.vx * tStart, 18, arena.width - 18);
      const fy = kc(f.y + f.vy * tStart, 18, arena.height - 18);
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      u = kc(u, 0, dtSeg);
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) {
        res.minD = d; res.minR = f.hitR; res.minTime = timeAbs; res.minId = f.id; res.minB = bounces;
      }
      const reach = f.hitR + 5;
      if (d < reach) {
        let val = (reach - d) * 3.5 - timeAbs * 9 + (f.aimPrio || 1) * 22 - bounces * 28;
        if (d <= f.hitR - 1.5) val += 52;
        if (f.hp <= 28) val += 42;
        if (f.inHill) val += 20;
        if (val > res.bestU) {
          res.bestU = val; res.bestId = f.id;
          res.bestD = d; res.bestR = f.hitR; res.bestTime = timeAbs; res.bestB = bounces;
          res.bestWall = sawWall ? res.firstWall : 9999;
        }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
    if (hitType === 2) { res.brick = true; break; }
    bounces++;
    if (bounces > maxBounces) break;
    const odx = dx, ody = dy;
    if (vCross) dx = -dx;
    if (hCross) dy = -dy;
    px = x0 + odx * segLen + dx * 0.7;
    py = y0 + ody * segLen + dy * 0.7;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kAngleQuality(tr) {
  if (tr.bestId >= 0) return 1000 + tr.bestU - tr.bestB * 45;
  return -tr.minD * 1.25 - tr.minTime * 8 - 30 - tr.minB * 20;
}

function kPredictNextHill(memory, arena, hill) {
  const seq = memory.hillSeq || [];
  const n = seq.length;
  if (n >= 5) {
    for (let p = 2; p <= 4; p++) {
      if (n < p * 2 + 1) continue;
      const a = seq[n - 1], b = seq[n - 1 - p];
      if (kh(a.x - b.x, a.y - b.y) < 35) {
        const cand = seq[n - p];
        if (kh(cand.x - hill.x, cand.y - hill.y) > 30) return { x: cand.x, y: cand.y };
      }
    }
  }
  const mx = arena.width - hill.x, my = arena.height - hill.y;
  if (kh(mx - hill.x, my - hill.y) > 120) return { x: mx, y: my };
  const baseA = Math.atan2(hill.y - arena.height * 0.5, hill.x - arena.width * 0.5);
  const a = (kh(hill.x - arena.width * 0.5, hill.y - arena.height * 0.5) < 30 ? 0.7 : baseA + 2.2);
  return { x: arena.width * 0.5 + Math.cos(a) * 185, y: arena.height * 0.5 + Math.sin(a) * 185 };
}

function kCoverPoint(state, hill, foes, clearR, self, flankSign) {
  const arena = state.arena;
  let best = null, bestS = -Infinity;
  const radii = [hill.radius + 22, hill.radius + 58, hill.radius + 95];
  for (let ri = 0; ri < radii.length; ri++) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24 + 0.11;
      const px = hill.x + Math.cos(a) * radii[ri], py = hill.y + Math.sin(a) * radii[ri];
      if (!kCircleFree(arena, px, py, clearR)) continue;
      if (kh(px - self.x, py - self.y) > 290) continue;
      if (!kCorridorClear(arena, self.x, self.y, px, py, clearR)) continue;
      let s = -kh(px - self.x, py - self.y) * 0.35 + (Math.cos(a) * flankSign) * 8;
      for (let j = 0; j < foes.length && j < 4; j++) {
        const e = foes[j];
        const d = kh(px - e.x, py - e.y);
        if (d < 165) s -= (165 - d) * 2.4;
        else if (d < 340) s += 14;
        if (!kLosClear(arena, px, py, e.x, e.y)) s += 42;
      }
      if (kTile(arena, px, py) === 3) s -= 35;
      if (s > bestS) { bestS = s; best = { x: px, y: py }; }
    }
  }
  return best || kNearestFree(arena, hill.x, hill.y + flankSign * (hill.radius + 55), clearR);
}

function think(state, memory) {
  const rules = state.rules || {}, constants = state.constants || {}, modeCfg = state.modeConfig || {};
  const arena = state.arena, self = state.self;
  const tick = state.tick || 0, dt = constants.dt || 1 / 60;
  const bSpeed = rules.bulletSpeed || 360;
  const maxBounces = typeof rules.bounces === 'number' ? rules.bounces : 1;
  const baseDmg = rules.damage || 14;
  const bulletLife = constants.bulletLifeSec || 5;
  const selfR = self.radius || constants.tankRadius || 18;
  const clearR = selfR + 1.2;
  const shotMaxDist = Math.min(1400, bSpeed * bulletLife * 0.94);
  const maxHp = self.maxHp || rules.maxHp || 100;

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastTick = tick;
    const spawnA = Math.atan2(self.y - arena.height * 0.5, self.x - arena.width * 0.5);
    memory.flankSign = Math.cos(spawnA) >= 0 ? 1 : -1;
    memory.spawnSide = self.x < arena.width * 0.5 ? -1 : 1;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999;
    memory.lastPGX = -9999; memory.lastPGY = -9999;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.allySays = {};
    memory.radioMode = ''; memory.radioTick = -999;
    memory.lastSayCodeTick = -999; memory.lastCodeByType = { '1': -999, '2': -999, '3': -999, T: -999 };
    memory.pickGoal = null; memory.pickUntil = -1;
    memory.coverUntil = -1; memory.coverPt = null;
    memory.hillSeq = []; memory.curHillX = null; memory.curHillY = null;
    memory.lastTurnShift = -1;

    const vSet = { 0: true }, hSet = { 0: true };
    vSet[arena.width] = true; hSet[arena.height] = true;
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        if (arena.grid[r][c] === 1) {
          vSet[c * arena.tileSize] = true; vSet[(c + 1) * arena.tileSize] = true;
          hSet[r * arena.tileSize] = true; hSet[(r + 1) * arena.tileSize] = true;
        }
      }
    }
    memory.vLines = Object.keys(vSet).map(Number).sort((a, b) => a - b);
    memory.hLines = Object.keys(hSet).map(Number).sort((a, b) => a - b);

    memory.narrow = new Uint8Array(arena.cols * arena.rows);
    for (let r = 0; r < arena.rows; r++) {
      for (let c = 0; c < arena.cols; c++) {
        const t = arena.grid[r][c];
        if (t === 1 || t === 2) continue;
        let walls = 0;
        const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
        for (let k = 0; k < 4; k++) {
          const cc = nb[k][0], rr = nb[k][1];
          if (cc < 0 || rr < 0 || cc >= arena.cols || rr >= arena.rows || arena.grid[rr][cc] === 1 || arena.grid[rr][cc] === 2) walls++;
        }
        if (walls >= 2) memory.narrow[r * arena.cols + c] = 1;
      }
    }
  }
  memory.lastTick = tick;

  const alliesAll = state.allies || [];
  const allies = [];
  for (let i = 0; i < alliesAll.length; i++) {
    if (alliesAll[i].hp === undefined || alliesAll[i].hp > 0) allies.push(alliesAll[i]);
  }
  const rawFoes = state.enemies || [];
  const pickups = state.pickups || [];

  const hill = state.hill || {};
  const hx = typeof hill.x === 'number' ? hill.x : arena.width * 0.5;
  const hy = typeof hill.y === 'number' ? hill.y : arena.height * 0.5;
  const hr = hill.radius || modeCfg.hillRadius || 92;
  const targetScore = hill.targetScore || modeCfg.targetScore || 100;
  const teamScores = hill.teamScores || {};
  const myScore = teamScores[self.team] || 0;
  const hillObj = { x: hx, y: hy, radius: hr };

  let rivalMaxScore = 0;
  for (const key in teamScores) {
    if (key !== self.team && teamScores[key] > rivalMaxScore) rivalMaxScore = teamScores[key];
  }

  if (memory.curHillX === null || kh(hx - memory.curHillX, hy - memory.curHillY) > 24) {
    if (memory.curHillX !== null) {
      memory.hillSeq.push({ x: memory.curHillX, y: memory.curHillY });
      if (memory.hillSeq.length > 10) memory.hillSeq.shift();
    }
    memory.curHillX = hx; memory.curHillY = hy;
    memory.goalTick = -999; memory.path = null;
  }

  const teamsIn = {};
  let enemiesInTotal = 0;
  const enemiesInList = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    if (kh(e.x - hx, e.y - hy) <= hr) {
      const tk = e.team || ('b' + e.botId);
      teamsIn[tk] = (teamsIn[tk] || 0) + 1;
      enemiesInTotal++; enemiesInList.push(e);
    }
  }
  let alliesIn = 0, alliesInNearHp = 0;
  for (let i = 0; i < allies.length; i++) {
    if (kh(allies[i].x - hx, allies[i].y - hy) <= hr) {
      alliesIn++;
      teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
      alliesInNearHp += allies[i].hp || 0;
    }
  }
  const selfHillD = kh(self.x - hx, self.y - hy);
  const meIn = selfHillD <= hr;
  if (meIn) teamsIn[self.team] = (teamsIn[self.team] || 0) + 1;
  const ourIn = alliesIn + (meIn ? 1 : 0);
  const teamKeysIn = Object.keys(teamsIn);
  const scoringTeam = teamKeysIn.length === 1 ? teamKeysIn[0] : null;
  const ourSoloScoring = scoringTeam === self.team;
  const rivalSoloScoring = scoringTeam !== null && scoringTeam !== self.team;
  const multiContested = teamKeysIn.length > 1;

  let nearestAllyHillD = Infinity;
  for (let i = 0; i < allies.length; i++) {
    const d = kh(allies[i].x - hx, allies[i].y - hy);
    if (d < nearestAllyHillD) nearestAllyHillD = d;
  }
  const amClosestToHill = selfHillD <= nearestAllyHillD + 35;

  const foeInHillNear = enemiesInList.length ? enemiesInList[0] : null;
  const mustContest = rivalSoloScoring && selfHillD < 440 && self.hp >= 26 && (
    amClosestToHill ||
    rivalMaxScore >= myScore - 8 ||
    rivalMaxScore >= targetScore - 22 ||
    (foeInHillNear && kh(foeInHillNear.x - self.x, foeInHillNear.y - self.y) < 300)
  );
  const winRushContest = rivalSoloScoring && rivalMaxScore >= targetScore - 6 && selfHillD < 620;

  let cap = null;
  for (let i = 0; i < allies.length; i++) {
    const id = allies[i].botId || allies[i].name || '';
    if (id === 'gemini-helium') { cap = allies[i]; break; }
  }
  if (!cap && allies.length) {
    let bestCapD = Infinity;
    for (let i = 0; i < allies.length; i++) {
      const d = kh(allies[i].x - hx, allies[i].y - hy) + kh(allies[i].x - self.x, allies[i].y - self.y) * 0.25;
      if (d < bestCapD) { bestCapD = d; cap = allies[i]; }
    }
  }

  let teamCX = self.x, teamCY = self.y;
  for (let i = 0; i < allies.length; i++) { teamCX += allies[i].x; teamCY += allies[i].y; }
  teamCX /= (allies.length + 1); teamCY /= (allies.length + 1);

  for (let i = 0; i < allies.length; i++) {
    const a = allies[i], s = a.say || '';
    if (memory.allySays[a.id] !== s) {
      memory.allySays[a.id] = s;
      if (/^1(?:\s|$)|集火/.test(s) || s.indexOf('红') >= 0) { memory.radioMode = 'focus'; memory.radioTick = tick; }
      else if (/^2(?:\s|$)|占点/.test(s) || s.indexOf('断') >= 0) { memory.radioMode = 'cap'; memory.radioTick = tick; }
      else if (/^3(?:\s|$)|撤/.test(s) || s.indexOf('退') >= 0) { memory.radioMode = 'retreat'; memory.radioTick = tick; }
      else if (/^(T|t)(?:\s|$)|转点/.test(s) || s.indexOf('转') >= 0) { memory.radioMode = 'rotate'; memory.radioTick = tick; }
    }
  }
  if (tick - memory.radioTick > 170) memory.radioMode = '';

  const nextShiftTick = typeof hill.nextShiftTick === 'number' ? hill.nextShiftTick : -1;
  const secToShift = nextShiftTick > tick ? (nextShiftTick - tick) * dt : 99;

  let say = '';
  const setSay = (code, text, minGap) => {
    if (say) return;
    if (tick - (memory.lastCodeByType[code] || -999) < (minGap || 180)) return;
    if (tick - memory.lastSayCodeTick < 75) return;
    memory.lastCodeByType[code] = tick; memory.lastSayCodeTick = tick;
    say = text;
  };
  if (secToShift <= 2.0 && secToShift > 0 && memory.lastTurnShift !== nextShiftTick) {
    memory.lastTurnShift = nextShiftTick;
    setSay('T', 'T', 120);
  }

  const foes = [];
  for (let i = 0; i < rawFoes.length; i++) {
    const e = rawFoes[i];
    if (e.hp !== undefined && e.hp <= 0) continue;
    let svx = e.vx || 0, svy = e.vy || 0;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = svx * 0.72 + ((e.x - tr.x) / dtSec) * 0.28;
      svy = svy * 0.72 + ((e.y - tr.y) / dtSec) * 0.28;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 135) { svx = svx / sp * 135; svy = svy / sp * 135; }
    const dSelf = kh(e.x - self.x, e.y - self.y);
    const lvx = svx * 0.94, lvy = svy * 0.94;
    const inHill = kh(e.x - hx, e.y - hy) <= hr;
    const r = e.radius || 18;
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    const hp = e.hp === undefined ? 100 : e.hp;
    const effHp = hp + (e.shield ? 14 : 0);
    const dTeam = kh(e.x - teamCX, e.y - teamCY);
    let score = (110 - effHp) * 1.85 - dSelf * 0.3;
    if (inHill) score += 135;
    if (los) score += 45;
    if (threatAim < 0.28 && dSelf < 470) score += 30;
    if (hp <= baseDmg * 2) score += 60;
    if (e.id === memory.lockId && tick < memory.lockUntil) score += 36;
    if (dTeam < 260) score += 24;
    if (cap && kh(e.x - cap.x, e.y - cap.y) < 180) score += 22;
    if (memory.radioMode === 'focus') score += (110 - effHp) * 1.4 + (los ? 40 : 0);
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: hp, shield: e.shield || 0,
      r: r, hitR: r + 3.1, d: dSelf, dTeam: dTeam,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, score: score, inHill: inHill, aimPrio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);

  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || tick >= memory.lockUntil) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 34; }
    else locked = null;
  }
  if (memory.radioMode === 'focus') {
    let bestFocus = null, bestFs = -Infinity;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      const fs = -f.hp * 5 - f.dTeam * 0.35 + (f.inHill ? 120 : 0) + (f.los ? 70 : 0);
      if (fs > bestFs) { bestFs = fs; bestFocus = f; }
    }
    if (bestFocus) { locked = bestFocus; memory.lockId = locked.id; memory.lockUntil = tick + 25; }
  }
  for (let i = 0; i < foes.length; i++) foes[i].aimPrio = locked && foes[i].id === locked.id ? 1.5 : 1.0;
  const rayFoes = foes.slice(0, 6);

  if (locked && locked.los && locked.hp <= 28) {
    setSay('1', '1', 200);
  } else if ((mustContest || winRushContest) && meIn) {
    setSay('2', '2', 200);
  }

  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id || (b.team && b.team === self.team)) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' && b.life > 0 ? b.life : 0.65;
    const maxD = Math.min(0.68 * sp, lifeLeft * sp);
    const bMaxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, bMaxB, b.bounces || 0, [], sp, selfR + 1, bulletSegs);
  }

  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9, bestShotId = locked ? locked.id : -1;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
      let q = kAngleQuality(tr);
      if (memory.shot && Math.abs(kw(a - memory.shot.angle)) < 0.015) q += 6;
      if (q > bestQ) { bestQ = q; bestAngle = a; bestShotId = tr.bestId; }
    }
  };

  const curTurret = self.turretAngle || 0;
  const prevShotQ = memory.shot ? memory.shot.bestQ : -1e9;
  const heavyDue = !memory.shot || tick - memory.shot.tick >= 11 ||
    (locked && memory.shot.targetId !== locked.id && tick - memory.lastHeavySearch >= 7);
  if (heavyDue) {
    memory.lastHeavySearch = tick;
    const angles = [curTurret];
    const nDirect = Math.min(foes.length, 4);
    for (let i = 0; i < nDirect; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.016, foes[i].aim - 0.016);
    }
    if (maxBounces >= 1 && locked && (!locked.los || prevShotQ < 120)) {
      const ricoTargets = [locked];
      if (foes.length > 1 && locked.hp > 40) ricoTargets.push(foes[1]);
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          const out = [];
          for (let i = 0; i < lines.length; i++) {
            const L = lines[i];
            if (Math.abs(L - pos) > 560) continue;
            out.push({ L: L, s: Math.abs(L - pos) + Math.abs(L - selfPos) * 0.8 });
          }
          out.sort((a, b) => a.s - b.s);
          return out.slice(0, 2).map(o => o.L);
        };
        const vs = pickLines(memory.vLines, tg.x, self.x);
        const hs = pickLines(memory.hLines, tg.y, self.y);
        const lines = [];
        for (let i = 0; i < vs.length; i++) lines.push({ axis: 0, pos: vs[i] });
        for (let i = 0; i < hs.length; i++) lines.push({ axis: 1, pos: hs[i] });
        for (let i = 0; i < lines.length; i++) {
          const ba = kBankAngle(self.x, self.y, tg, lines[i].axis, lines[i].pos, bSpeed);
          angles.push(ba, ba + 0.011, ba - 0.011);
        }
      }
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: locked ? locked.id : -1, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [curTurret, a0, a0 + 0.01, a0 - 0.01, a0 + 0.02, a0 - 0.02];
    if (locked) local.push(locked.aim, locked.aim + 0.014, locked.aim - 0.014);
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: bestShotId >= 0 ? bestShotId : memory.shot.targetId, tick: tick, bestQ: bestQ };
  }

  let nearThreatD = Infinity, nearestFoe = null;
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].d < nearThreatD) { nearThreatD = foes[i].d; nearestFoe = foes[i]; }
  }
  const lowHp = self.hp <= maxHp * 0.34;
  const retreatNow = (lowHp && !winRushContest && !(mustContest && self.hp > 20)) ||
    (memory.radioMode === 'retreat' && tick - memory.radioTick < 150 && self.hp < maxHp * 0.55 && !winRushContest);

  if (retreatNow && (tick > memory.coverUntil || !memory.coverPt)) {
    memory.coverPt = kCoverPoint(state, hillObj, foes, clearR, self, memory.flankSign || 1);
    memory.coverUntil = tick + 85;
  }
  if (!retreatNow && self.hp > maxHp * 0.52) memory.coverUntil = -1;

  if (memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 20);
    if (!still || tick > memory.pickUntil) memory.pickGoal = null;
  }
  const canDetourPickup = !(mustContest || winRushContest || retreatNow || (ourSoloScoring && enemiesInTotal === 0 && ourIn <= 1));
  if (!memory.pickGoal && canDetourPickup) {
    let bestPick = null, bestVal = 42;
    const preferWest = (memory.spawnSide || (self.x < arena.width * 0.5 ? -1 : 1)) < 0;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 440) continue;
      let val = 0;
      const isOpening = tick < 760 && kh(p.x - hx, p.y - hy) > 160;
      if (p.type === 'heal') {
        const nearCapWounded = cap && cap.hp < 72 && kh(cap.x - p.x, cap.y - p.y) < 150 && self.hp > 42;
        if (self.hp < maxHp * 0.78 && !nearCapWounded) val = 90 + (maxHp - self.hp) * 3.3 - pd * 0.5;
      } else if (p.type === 'shield') {
        val = self.shield ? 6 : (preferWest && isOpening ? 260 : 135) - pd * 0.42;
      } else if (p.type === 'rapid') {
        val = self.rapid ? 10 : (!preferWest && isOpening ? 240 : 112) - pd * 0.42;
      }
      if (isOpening) val -= Math.max(0, kh(p.x - hx, p.y - hy) - selfHillD) * 0.2;
      if (val > bestVal) { bestVal = val; bestPick = p; }
    }
    if (bestPick) {
      const np = kNearestFree(arena, bestPick.x, bestPick.y, clearR);
      memory.pickGoal = { x: np.x, y: np.y };
      memory.pickUntil = tick + (tick < 760 ? 230 : 135);
    }
  }

  const capAngle = cap ? Math.atan2(cap.y - hy, cap.x - hx) : Math.atan2(self.y - hy, self.x - hx);
  const flankAngle = capAngle + (memory.flankSign || 1) * 0.98;
  let ax, ay;
  if (winRushContest || (mustContest && (memory.radioMode === 'cap' || rivalMaxScore >= myScore))) {
    let ex = 0, ey = 0;
    if (enemiesInList.length) {
      ex = enemiesInList[0].x - hx; ey = enemiesInList[0].y - hy;
    }
    const el = kh(ex, ey) || 1;
    ax = hx + ex / el * Math.min(28, el * 0.35);
    ay = hy + ey / el * Math.min(28, el * 0.35);
  } else if (retreatNow) {
    const awayA = nearestFoe ? Math.atan2(self.y - nearestFoe.y, self.x - nearestFoe.x) : flankAngle;
    ax = hx + Math.cos(awayA) * (hr + 64);
    ay = hy + Math.sin(awayA) * (hr + 64);
  } else if (ourSoloScoring || teamKeysIn.length === 0) {
    ax = hx + Math.cos(flankAngle) * (hr * 0.44);
    ay = hy + Math.sin(flankAngle) * (hr * 0.44);
  } else if (multiContested) {
    const ringR = (ourIn >= 2 && alliesInNearHp + self.hp >= 150 && self.hp >= 52) ? (hr - 18) : (hr + 38);
    ax = hx + Math.cos(flankAngle) * ringR;
    ay = hy + Math.sin(flankAngle) * ringR;
  } else {
    ax = hx + Math.cos(flankAngle) * (hr + 12);
    ay = hy + Math.sin(flankAngle) * (hr + 12);
  }

  let rawGX = ax, rawGY = ay;
  if (retreatNow && memory.coverUntil > tick && memory.coverPt) {
    rawGX = memory.coverPt.x; rawGY = memory.coverPt.y;
  } else if (memory.pickGoal && !(mustContest || winRushContest)) {
    rawGX = memory.pickGoal.x; rawGY = memory.pickGoal.y;
  } else if (secToShift <= 2.0 && secToShift > 0.4 && !winRushContest && !mustContest &&
      (ourSoloScoring || memory.radioMode === 'rotate')) {
    const pred = kPredictNextHill(memory, arena, hillObj);
    const blend = secToShift < 1.1 ? 0.42 : 0.24;
    rawGX = ax + (pred.x - hx) * blend;
    rawGY = ay + (pred.y - hy) * blend;
  }

  const fnp = kNearestFree(arena, rawGX, rawGY, clearR);
  const newGoalMoved = memory.goalX === null || kh(fnp.x - memory.goalX, fnp.y - memory.goalY) > 26;
  if (newGoalMoved || tick - memory.goalTick >= 14) {
    memory.goalX = fnp.x; memory.goalY = fnp.y; memory.goalTick = tick;
    if (newGoalMoved) memory.path = null;
  }

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  let tvx = 0, tvy = 0;
  const stayCircle = (ourSoloScoring || (meIn && !rivalSoloScoring)) &&
    !retreatNow && !memory.pickGoal && !mustContest && !winRushContest;

  if (goalD > 15) {
    const directOK = goalD < 215 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 36;
      if (!memory.path || tick - memory.pathTick > 26 || goalMoved || memory.pathIdx >= memory.path.length) {
        memory.path = kFindPath(state, self.x, self.y, memory.goalX, memory.goalY, clearR, memory.narrow);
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
    const a = Math.atan2(self.y - hy, self.x - hx) + Math.PI * 0.5 * ((tick % 240) < 120 ? 1 : -1);
    tvx = Math.cos(a) * 0.7; tvy = Math.sin(a) * 0.7;
  }

  let wx = 0, wy = 0;
  const ts = arena.tileSize;
  const cc0 = kc(Math.floor(self.x / ts) - 1, 0, arena.cols - 1), cc1 = kc(Math.floor(self.x / ts) + 1, 0, arena.cols - 1);
  const rr0 = kc(Math.floor(self.y / ts) - 1, 0, arena.rows - 1), rr1 = kc(Math.floor(self.y / ts) + 1, 0, arena.rows - 1);
  for (let r = rr0; r <= rr1; r++) {
    for (let c = cc0; c <= cc1; c++) {
      const t = arena.grid[r][c];
      if (t !== 1 && t !== 2) continue;
      const qx = kc(self.x, c * ts, (c + 1) * ts), qy = kc(self.y, r * ts, (r + 1) * ts);
      let dx = self.x - qx, dy = self.y - qy, d = kh(dx, dy);
      if (d < 33) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (33 - d) / 33 * 1.05;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 54 && d > 0.1) { wx += dx / d * (54 - d) / 54 * 0.9; wy += dy / d * (54 - d) / 54 * 0.9; }
  }
  for (let fi = 0; fi < foes.length && fi < 3; fi++) {
    const f = foes[fi];
    const dx = self.x - f.x, dy = self.y - f.y, d = kh(dx, dy);
    const nearR = (lowHp || retreatNow) ? 210 : 135;
    if (d < nearR && d > 0.1) {
      const push = (nearR - d) / nearR * (lowHp ? 1.8 : 1.1);
      wx += dx / d * push; wy += dy / d * push;
    }
  }

  let desX = tvx + wx, desY = tvy + wy;
  let dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(self.angle || 0); desY = Math.sin(self.angle || 0); }
  else { desX /= dl; desY /= dl; }

  let steerAngle = Math.atan2(desY, desX), bestHScore = -Infinity;
  const times = [0.07, 0.16, 0.27, 0.4, 0.55, 0.7];
  const baseSpeed = 105 * (kTile(arena, self.x, self.y) === 3 ? 0.55 : 1);
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.6 + Math.cos(kw(a - (self.angle || 0))) * 0.6;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 170;
    if (!kCircleFree(arena, self.x + ca * 42, self.y + sa * 42, clearR)) s -= 46;
    if (!kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) s -= 16;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * baseSpeed * t, py = self.y + sa * baseSpeed * t;
      if (!kCircleFree(arena, px, py, selfR + 1)) { s -= 40; continue; }
      if (stayCircle) {
        const hd = kh(px - hx, py - hy);
        if (hd > hr - 14) s -= (hd - (hr - 14)) * 1.5 + 5;
      }
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 15) s -= (selfR + 15 - edgeD) * 1.4;
      if (kTile(arena, px, py) === 3) s -= 6;
      if (state.zone && state.zone.active) {
        const zd = kh(px - state.zone.x, py - state.zone.y);
        if (zd > state.zone.radius - 20) s -= 120;
      }

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.03 || t > sg.t1 + 0.03) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 50) s -= ((50 - bd) / 50) * (ti <= 1 ? 135 : (ti <= 3 ? 88 : 50));
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 18) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 7) {
      let bestEsc = steerAngle, bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 34, self.y + sa * 34, clearR)) es += 30; else es -= 80;
        if (kCircleFree(arena, self.x + ca * 70, self.y + sa * 70, clearR)) es += 25; else es -= 22;
        es += (ca * (memory.goalX - self.x) + sa * (memory.goalY - self.y)) / Math.max(1, goalD) * 9;
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 32;
      memory.escapeAngle = bestEsc;
      memory.path = null;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.17) * 0.16;
  }

  let outAim = bestAngle;
  let brickAim = null;
  if (locked && locked.d < 270 && !locked.los && (!memory.shot || memory.shot.bestQ < 40)) {
    const dx = Math.cos(locked.aim), dy = Math.sin(locked.aim);
    for (let d = 26; d <= 100; d += 6) {
      const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
      if (t === 1) break;
      if (t === 2) { brickAim = Math.atan2(py - self.y, px - self.x); break; }
    }
  }

  let fire = false;
  if ((self.cooldown || 0) <= 0.032) {
    const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
    let goodShot = false;
    if (trNow.bestId >= 0 && trNow.bestTime < bulletLife - 0.1) {
      if (trNow.bestB === 0 && trNow.bestD <= trNow.bestR - 1.2) goodShot = true;
      else if (trNow.bestB >= 1 && trNow.bestD <= trNow.bestR - 2.4 && trNow.bestWall > 52) {
        let tgHp = 100;
        for (let i = 0; i < foes.length; i++) if (foes[i].id === trNow.bestId) tgHp = foes[i].hp;
        if (!locked || !locked.los || tgHp <= 42) goodShot = true;
      }
    }
    const muzzleT = kTile(arena, self.x + Math.cos(curTurret) * 25, self.y + Math.sin(curTurret) * 25);
    if (muzzleT === 1) goodShot = false;
    if (goodShot) fire = true;
    else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.05) {
      if (muzzleT !== 1) { fire = true; outAim = brickAim; }
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 60)) outAim = brickAim;

  const curAngle = self.angle || 0;
  let chassisGoal = steerAngle;
  let reverse = false;
  const rawDiff = kw(steerAngle - curAngle);
  if (Math.abs(rawDiff) > 2.25) {
    const backX = self.x - Math.cos(curAngle) * 38, backY = self.y - Math.sin(curAngle) * 38;
    if (kCircleFree(arena, backX, backY, clearR)) {
      reverse = true;
      chassisGoal = kw(steerAngle + Math.PI);
    }
  }
  const diff = kw(chassisGoal - curAngle);
  const turn = kc(diff * 3.6, -1, 1);
  let move = reverse ? -0.88 : kc(0.68 + 0.32 * Math.cos(rawDiff), 0.52, 1);
  if (tick < memory.escapeUntil) move = reverse ? -0.95 : 0.95;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };
  if (say && say.length <= 24) out.say = say;
  return out;
}
```