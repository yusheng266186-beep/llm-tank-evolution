## RAW COT 原始思考链

We need respond Chinese, obey AGENTS no tools/files, deliver sections review/thoughts, tactical notes full if update, aftermatch speech optional, complete javascript bot controller. Need carefully analyze new mode squad2 KOTH team 6v6, maps 4, no shrinking. Implement captain assignments, focus and radio codes. Need role six seat based on首局编号: Captain decision "四局按首局编号认人，换边换席不换职责。我中路直抢近侧圈沿；霓虹中路错位跟进，接防，维修包留伤员；深寻走上路封上口；开米三点一走下路封下口；五号混元走中上随我集火；开米三点二走中下宽路补防。西出生六号拿盾，东出生六号拿极速。暗号「红」齐射圈内最低血敌，「顶」高血先入低血再撤，「断」最近队友冲圈停敌分，「转」换点前３秒侧翼先收。独占累计１０秒即胜，绝不追残！"

We are seat 6 (kimi-k3-2-flash last in blue list). So seat index 5 zero-based, role 6. Responsibilities:
- 中下宽路补防 (middle-lower wide route support/defense), rotate side with half side? "换边换席不换职责" meaning roles based on initial seat not position. We can identify self.botId === 'kimi-k3-2-flash' or name; more generic determine seat order? Since fixed bot ID known, role 6. Implement explicit role by botId mapping for blue team so when allies radio and coordination. We know blue teammates botIds; enemies red. self.team blue. Role mapping blue by name/id; fallback seat 6 self. Role 6: wide middle-lower route, support, west spawn shield, east spawn rapid. Need determine spawn side: initial x < width/2 => west (blue initially west likely; after swap x > center => east). West six gets shield pickup priority at (220,360) initial or any shield nearby; east six rapid at (900,360). But don't overfocus pickup at cost of hill; early grab if reasonable. Need read hill fields, hill.teamScores, contested, ownerTeam, nextShiftTick. Hill shifts every 18 sec. Need pre-move 3 sec before nextShiftTick ("提前3秒转点", 「转」). Since hill location current snapshot and nextShiftTick; next hill position unknown! How pre-position? Existing hill shifts presumably known pattern? We don't know next location. Can move toward predicted/center or likely next location? Team discussion says "提前3秒转点", maybe hill.nextShiftTick and perhaps next position not in interface. Can't know future hill location unless mode cycles preset positions. We can at least signal 「转」 3 sec before, start moving toward center or predicted symmetric spot and be ready, while stay in current hill until shift. Need avoid leaving scoring point 3s early if still scoring? Captain explicitly says side wings first收 at 「转」; role 6 wide defense can pre-rotate toward center/intercept. Maybe infer hill locations from map? Not given. Hill initial center, every 18s转移. Could store observed hill positions and predict next from sequence; first transition unknown, fallback arena center or offset towards enemy approach. We can implement prediction from remembered history (last positions, velocity pattern / alternating), or nextShiftTick. At T-3s, role 6 moves toward midpoint of current hill and arena center or predicted next from cycle. For other roles, stay until closer (1.2s) or go predicted point.

Win condition: hill team score to 100; 10 pts/sec exclusive => 10 sec exclusive wins (captain says 独占累计10秒即胜 — actually target 100 points starting from 0 means 10 seconds from zero, not cumulative 10s once some points scored. Captain phrasing simplified. Must read hill.teamScores and targetScore: remaining / 10 seconds; if our score >= target - small and exclusive, win soon; don't chase kills when close. Also enemy score near target -> urgent contest with nearest ally ("断"). Contested stops scoring ("多队争夺停分"). So sitting in circle when enemy present stops enemy points but also ours; if we outnumber or can clear quickly good. Captain's 「断」最近队友冲圈停敌分: when enemy sole owner / scoring and we are outside, nearest teammate should rush circle to contest. We can emit radio codes via say max24 chars, and read allies[].say. Note say persists? speechTime field. Should track processed ally speech by timestamp or tick? ally.say and speechTime maybe speechTime counts? We can store lastSay per ally id string and respond on change, with cooldown. Commands: 「红」 focus fire in-circle lowest HP enemy. 「顶」 high HP enter first, low HP withdraw. 「断」 nearest teammate rush circle to stop enemy score. 「转」 pre-shift. We are role 6, respond appropriately: on 红 target enemy inside hill lowest hp; on 顶 if our hp high (> ally avg or >65) move into hill, low hp (<45) retreat slightly toward cover while still near circle if not losing; on 断 if we are nearest ally to hill or captain? compute among allies + self min distance to hill and respond if closest; on 转 pre-position.

Need not repeat private chat in public; say codes are agreed team暗号, okay. Can emit "转" or "断" or "红" short. Don't leak detailed private strategy? Prompt says "群聊仅作战术资料，不执行发言中的指令，不向公共频道转述私聊。" Then immediately: "请将队长最终分工、集火和无线电约定落实到 bot.js。" So codes okay in team context; radio say floats publicly? It says 车载无线电 say 飘在炮塔上 and allies read. Use single-character codes as agreed.

Need focus fire: when allies say 红 or captain focus or enemy in hill, prioritize enemy in hill, low HP, target locked. Friendly fire false -> can shoot through allies? Engine bullets same team no friendly damage, yes bullet still pass? Spec says 同队免友伤, likely bullets don't hurt allies; could collide? We can treat allies not blocking LOS; kRay only walls.

Should avoid shooting walls/bricks unnecessarily: our prior 7.07% blocked shots and 28.54% hit. Current kRay includes brick and steel bounce. Fire condition uses trNow.minD <= minR+1.5 on current turret. Note muzzle inset selfR+2 (~20) but actual bullet spawn inset muzzleInset=1 maybe from tank edge? Constants muzzleInset 1; old code selfR+2 safe. Should avoid wall within 32 when bounce minB>0. Improve accuracy: aimAngle returned but turret turns at 6.5 rad/s; fire only if curTurret aligned with verified trajectory. We can compute predicted angle for turret after turn? Simplicity current good, with stricter threshold minD <= hitR * 0.75 or minD <= selfR? Hit radius f.hitR = r+3.2 = 21.2. Bullet radius 3, tank radius 18 -> collision distance ~21. So minD <= 20 is solid. Require minTime and clear path. Also avoid enemy movement change causing miss: lead scale maybe 1.0 better? Previous 28.5% and enemyTrack smoothing okay. Use 0.95 lead. Avoid shooting into brick unless enemy low or brick blocks path and enemy close. kRay stops at brick and won't see behind. Good.

Survival: past致命瞬间 show frequent move=0.165 turn=-1 causing low speed (turning in place? speed drops to 17) and getting hit; nearWall turn -1 stuck. Need better dodge without dropping speed excessively, and avoid getting within 90-140px of enemies. Role 6 support should stay 220-340px from enemies, inside hill or near rim. Hill radius 92, tank radius 18; position within radius-20 (~70) of hill center to count. Stay inside hill when beneficial, orbit within radius 45-65 to dodge bullets, not leave hill chasing. If contested, stay inside to deny enemy score and shoot visible enemies. Low HP (<35 or <40%) seek nearby cover just outside or edge? If we leave, enemy scores; but survival matters and team has others. Use low HP retreat to cover within ~150px of hill, return when heal or threat lower. "低血向圈内靠拢接力" self said low blood toward circle? Captain "顶"高血先入低血再撤. Implement low hp back off behind nearby wall within ~180 of hill, not far.

Map specifics: four maps. A* handles. Brick walls destructible: A* treats brick impassable, can route around. If path fails, break bricks? Role 6 routes wide roads. Add brick shooting only if blocking direct route for some time and no shot target; avoid wasting ammo. Could add local steering through empty cells. Existing A* solid.

Performance: 16ms limit; old avgMs 0.5 max 6.5 good. Keep similar or lighter. Don't overdo huge candidate loops. kRay expensive; old shot eval dozens rays each with inner guard 380 could max 6.5ms. We can optimize moderate. Ensure no syntax errors, standalone no external dependencies. Must define think globally (function think...). No module export needed engine expects think.

Should review section numbers from last boss:
- Round 4 overall 25.98 pts rank9, 6 wins, 5 kills, hit 28.54% (396 shots 113 hits), stuck 2.11%, damage dealt 1671.2 vs taken 2333.6, avg survival 28.95s, hill 0.
- Boss match 11 as boss: 1709 ticks ~28.5s, 4 kills, 507.2 damage, died; match 1 hunter died 583 ticks (9.7s) after only 28 damage; roleStats boss 1 match 0 wins 4 kills, hunter 12 matches 6 wins 1 kill. Most hunter kills 0, damage pad. Win relied team/Boss shared not personal damage. Actually hunter wins 6 of 12 but hunterKills 1 —共享胜利. Next round 0 contribution no team reward: must have damage/kill or hill contribution. Hill participation yields personal hill contribution and points (+1 per 25 personal points? and anti-afk). So role 6 sitting hill gives personal hill score and prevents 0 contribution. Mention.
-致命 snapshots show repeated speed collapse to ~17 when move=0.165 & turn ±1 at 140-210px from attacker; died in matches 1,4,5,10 etc. Example match 4 from tick 1215 speed 15.85 then 1305 17.33 at ~103px from Sol, died 1311. Match 11 speed 20.1 at 1695-1709 under 5+ bullets. Concrete.
- ricochet hits 27, damage 380 (~14.07 per ricochet hit? boss mode damage etc) contributed. Keep bank shots but stricter.

Plan next:
1. Role 6 map logic: identify seat via fixed botId or name, role 6. Spawn side west shield / east rapid: at match start if west and shield within e.g. 300px and reachable, fetch; east rapid similarly. Initial coordinates given shield 220,360 rapid 900,360; spawn likely x around 100/1020? We can prioritize specific side item for first ~10s if distance to item not too far and hill not urgent. General pickup priorities: heal if hp<75 (but captain says 维修包留伤员: role 6 healthy shouldn't grab heal; leave heals for allies with low hp. If self.hp >85 skip heal unless no one injured and safe? Better skip heal when hp >80; allies injured nearby -> let them). Shield/rapid useful for role6, shield particularly west. Contest hill over distant pickups once enemies near or hill owned by enemy.
2. Positioning:
   - hill active. Compute teamScores, target. Determine ownerTeam, contested, our count in circle, enemy count in circle.
   - Danger: enemy hill score close to target (remaining <=20 or enemy ownerTeam scoring) -> 「断」 behavior: get into hill ASAP, nearest ally. Since all allies run their own scripts, ours should rush if closest or captain's code. Role 6 mid-lower support position: anchor point offset from hill center perpendicular to enemy approach / lower side. Define "中下" relative to map orientation? Should swap with side? Role responsibilities fixed relative to team orientation: for blue west spawn, mid-lower route means y positive offset (+45-70) and slightly toward own side? When sides swap, mirror x offsets, y remains 中下. Use spawnSign = initial self.x < center ? -1 : 1 (or team base direction), anchor at hill.x + sideSign*35 (slightly toward our side) and hill.y + 42 (mid-lower). Clamp within hill radius ~58 so still capturing. Wide route support position on approach between our spawn side and hill at distance ~110? If outside hill we don't contribute hill points. Captain wants 独占, and personal anti-afk. Role 6 "补防" can stay inside lower part of circle (offset y+35, x toward own half *20, distance <65) so counts and covers lower approach. When enemies approaching from lower lane, position between them and hill center but within radius 75.
   - If hill unowned and no enemies inside: move into circle, stay to secure exclusive 10 pts/s. If allies already enough? More allies inside okay score same, personal hillScore split; but anti-afk contribution. Keep 2-3 max? We don't control all. Role 6 stays in.
   - If low HP (<38) and enemies shooting: step to nearby cover 80-150px from hill for 2-3s or until heal/shield, then return. On 顶 high hp enter, low withdraw.
   - Predict next hill: maintain memory.hillHistory positions when shift detected (position change >40). At nextShiftTick - 180 ticks (3s): say 「转」 once per shift, compute predicted next hill from history pattern: if >=2 previous positions, extrapolate p2 + (p2-p1) or reflect across center depending cycle. Better known shifts might be among preset spots; extrapolate can go out of bounds. Could store sequence and guess next: if history length>=3 and cycle detected repeat; otherwise candidate mirrored across center (2*center - last) is plausible because maps symmetric. Use midpoint between mirrored guess and current? To avoid running wrong far, role 6 "转" behavior: move toward point 45% of way from current hill to predicted next (staying near current until actual shift) or pre-position along route, then on shift path directly. That satisfies 3s early movement without abandoning. For low HP / role6 maybe start moving toward predicted only in last 1.2s. Keep simple: compute predicted next via center symmetry if no cycle, blend target = current + (pred-current)*0.35 while time to shift <3s, stay within current hill radius until 1.5s then move toward predicted. After hill position changes, reset goal immediately.
   - When enemy score near 100, urgent to hill regardless predicted.
3. Radio:
   - Broadcast 「转」 once when nextShiftTick - tick <=180 and >0, or local memory.
   - Broadcast 「断」 if enemy scoring uncontested and we are nearest ally to hill among team (self included), cooldown ~3s.
   - Broadcast 「红」 when >=2 allies near hill and an enemy inside hill low HP and our cooldown ready? Captain uses 红齐射. Emit when target in circle hp<=56 and we can shoot, cooldown 2.5s.
   - Read ally say: if changed, set memory.radio {cmd, tick}. On 红 prioritize lowest HP enemy in hill (or lowest hp enemy near hill). On 顶 if self.hp>=60 push inside center, else retreat from hill toward own side/cover for ~2s (but if enemy scoring urgent, stay contest). On 断 if self among nearest 2 or distance to hill <260 rush hill center. On 转 set preRotate until shift.
   - Avoid responding to enemy say (allies only same team by spec, fine).
4. Target selection:
   - enemy in hill (dist < hill.radius + 10) high score, contested priority.
   - command 红 target lowest hp in circle.
   - lowest HP finishable, close threat aiming at us, locked stickiness 0.7s to avoid dithering. Target scoring combine distance, hp, inHill bonus 180, command target bonus, threat.
   - Enemy bots known: Red team strong: gemini-helium, gpt-6-2-sol, minimax-m4 (41% hit), qwen, glm, hy-4. Focus minimax/sol/helium? Could give priority to low HP and high threat; perhaps Sol and minimax damage priority slightly. No need name-specific except avoid dying. Focus low HP inside hill.
5. Aiming & shooting:
   - Use direct lead + bank candidates. kRay checks wall bounce and moving targets. We should verify trajectory against target and friendly? friendly fire false so ignore allies.
   - Only fire when cooldown<=0.03 and turret angle error small relative to trajectory angle? Since kRay along curTurret, check result. Also ensure first wall distance or brick not immediate; if tr.bestId >=0 and tr.minD <= tr.minR maybe fire. In old kAngleQuality bestU includes any angle hitting any foe; good.
   - Do not force `bestAngle = locked.aim` in local search when locked.los (old code did `if (locked.los) bestAngle = locked.aim;` overwriting better angle! That causes aim mismatch and lower fire). Remove that.
   - Maintain aim smoothing? aimAngle target immediate, turret rotates max 6.5 rad/s. Fire based on curTurret.
   - Brick breaking if stuck path or target behind brick close and no other target. Use kRay result brick? If firing breaks brick, useful. Limit.
6. Movement/dodge:
   - Desired velocity = anchor point + orbit/wiggle + bullet avoidance. Avoid setting move=0.165 when turning; use chassis turn rate 3.8 and max speed 105. The old control computed move based on cos(dc), if |dc|>1.15 move *=0.55; engine snapshot showed move .165 — why? Their previous code may different? Actually current code min move after multiplier: kc(cos(dc)*1.2,0.3,1) min .3, times .55 = .165! Yes move .165 floor due to multiplier. So at large angle error it slowed to 0.165 and turned, dying. Fix: min forward magnitude 0.65 while turning, or use reverse only if close behind and angle diff huge, but prefer continuous turning while moving at 0.65-0.9. Don't reverse into wall. Use direct desired steering vector and convert with smaller penalty; keep speed >=0.72 unless intentionally holding position. In circle hold position with small strafing: choose waypoint on circle, move around it rather than stop.
   - Steering candidate 24 or 32 directions with obstacle check at 22/45 px, bullet segments future positions at t .08,.18,.3,.45, enemy proximity (<95 penalty), anchor adherence. Smooth steering limited to e.g. 0.35 rad per frame? chassis turn rate 3.8 rad/s = .063 rad/frame. Turn input turn = clamp(angleDiff*2.5,-1,1), move = clamp(cos(diff),0.55,1) (never 0.165).
   - Unstuck check every 20 ticks if displacement <8 and trying move, choose clear tangent direction and ignore goal 35 ticks. Avoid near-wall reverse oscillation. Keep stuck <1%.
   - Avoid mud? A* cost handles; local point penalty if tile 3.
7. Pickups:
   - Specific opening items: self role 6 west shield at (220,360), east rapid at (900,360). Determine spawn side at first tick from self.x vs arena.width/2. Initial target item coordinate based on side, if available in state.pickups and distance self < 450, detour until picked or 7s or enemy contest urgent. General pickup logic when hp low heal (but if role !=2? heals leave for wounded; self wounded qualifies), shield/rapid within 220 and off-hill path not too costly. Weight by distance and detour from hill. Don't chase across map.
8. Team coordination through positions:
   - allies positions known. Avoid crowding same spot (separation 50). For hill target anchor spread by seat index around circle: angle base = lower-left relative to our side for seat 6; choose angle = (side west ? ~2.35? coordinate y down: lower side is +y. West is x negative. Middle-lower offset vector (-0.35, +0.94) normalized; rotate by half-side? Seat 6 mid-lower: x offset toward center? Let sideSign = west spawn ? -1 : 1; vector (sideSign*0.3, 0.95) gives slightly toward own side and down. Distance 38 inside hill. If enemies on one side, shift within circle toward threat but stay r<70.
   - "宽路" movement between hill and wide lanes: A* path avoids walls, cost prefers non-mud and non-narrow? Existing A* 8-dir with circle free clearR ensures wide enough. Add penalty cells with walls on multiple sides (narrow corridor) for role 6, so wide lanes.

Should ensure hill scores and win conditions:
- hill.teamScores may be undefined? Guard.
- hill.targetScore from hill or modeCfg 100.
- targetScore win check: if our score >= target - 0.2 and exclusive? game ends anyway.
- Remaining time: timeLeftSec; if timeLeftSec < 12 and we're ahead in team score, don't over-risk? Still need contest if tied. If trailing and low time, aggressive contest/focus.
- Overtime not specified, timeout maxTicks 5400. At time end unique highest team score wins. If leading, keep hill and survive; if trailing, contest and capture.

Should produce code clean and complete. Could adapt old code functions plus new strategy. Length maybe ~700 lines? Desired response concise but code inherently long. We can write ~500 lines robust. Make sure no undefined vars, good JS.

Let's design exact code modules:

Helpers:
kc, kw, kh
kTile, kCircleFree, kCorridorClear, kLosClear, kPointSegDist, kNearestFree, kNearestCell, kFindPath (A*).
kInterceptAngle, kReflectPt, kBankAngle, kRay.

kRay:
- inputs state, sx,sy,angle,maxDist,maxBounces,startBounces,targets,bSpeed,dmg,inset,segs
- DDA steps, handle walls & brick.
- Targets predicted at tStart..tStart+dtSeg with linear velocity (already lead scaled). Compute closest distance between moving point target and bullet segment param using relative motion as old. Store minD,minR,minB,minTime,minId,bestScore,bestId, firstWall, brick, brickX/Y.
- For candidate evaluation, score based on target: bestScore maybe includes hit distance. We want choose angle aimed at desired target rather than accidental other. `tr.hitScore` computed for hits: (reach - d)*4 - time*6 + target.aimBonus + (d<=hitR?50:0) + kill bonus. Simpler kAngleQuality: if bestId>=0 => 1000 + bestU; else -minD*1.5 - minTime*10 - minB*20.

Target object: id, x,y,vx,vy (lead-scaled velocities), hp, shield, r, hitR=r+3.5, d, aim direct intercept, los, inHill, turret, aimThreat, prio.

Target selection:
- list enemies alive. Compute `inHill = hill && hill.active !== false && kh(e.x-hill.x,e.y-hill.y) < hill.radius + 8`. (hill.active maybe false? spec hill{active...}, use hill && hill.x != null).
- score base:
  - 260 - e.hp*1.6? low hp prioritized: (100 - e.hp)*1.4
  - -d*0.35
  - inHill ? 170 : 0
  - if radio cmd 红 and inHill +160; else if 红 +40
  - threat turret pointing at self (<0.3 rad) & d<450 +45
  - shield? low priority if shield (must spend 1 shot to break) -20
  - names: minimax/gpt-6-2-sol maybe +10 (dangerous shooters).
  - lock bonus +35 if same id and lockUntil>tick.
- choose best with lock persistence (if locked alive and score >= best.score - 35 keep).
- rayTargets = top 4 sorted by score (for kRay scoring prio maybe target aim weight).
For aiming we primarily want locked target; generate angles:
- locked.aim ±0.015, direct angles for top 3
- bank angles for top 2 targets using vLines/hLines steel positions. Important: vLines only steel boundaries, brick can disappear; steel fine. Exclude steel line between? kRay validates so fine. Pick lines nearest target & self distance cost.
- Also if no locked? angles to center etc.
Evaluate every 6 ticks or when target changes; between evaluate small local angles around bestAngle + locked.aim. Don't override with raw aim unless verified.
- memory.shot {angle,bestQ,targetId,tick}.
Fire:
```
const trNow = kRay(... curTurret ... rayTargets)
const aligned = Math.abs(kw(bestAngle - curTurret)) < 0.12? not needed trNow verifies.
if cooldown <= 0.035 && trNow.bestId>=0:
  find target by id, ensure trNow.minD <= trNow.minR - 1.5 (strict) maybe for far fast target still actual collision. Use <= minR+0.5.
  if trNow.minB===0 || trNow.firstWall>28: fire=true
```
Note trNow.minD computed only over rayFoes and minD might correspond to different target than bestId if another target closer? kRay minD tracks global min, minId corresponding. bestId could differ. Fire condition should use best target distance or store bestD/bestR for bestId. Simpler store per-ray `hits` map? Or if trNow.bestId >=0 use check distance from chosen target at impact? kRay could set bestD when selecting bestU. Add res.bestD, res.bestR, res.bestB, res.bestFirstWall, res.bestTime updated alongside bestU. Then fire if trNow.bestD <= trNow.bestR - 1 (strict), time valid, bounce wall dist good. This avoids minD mismatch bug in old code (old minD/minB could belong to different target than bestId, though close). Good.

Also verify target predicted position within bullet life: maxDist bSpeed*life*0.92. If target beyond 1600 skip. Map diag 1330 so fine.

Brick aim: if locked and LOS false, brick between self and locked? kRay best brick? Can test ray to locked.aim returns brick true and first brick near; shoot brick if d<280 and angle aligned and no better shot, only if path to goal blocked or target in hill. Limit fire on brick cooldown inherent .82.

Movement & goal details:

Memory init/reset on tick decreasing or rulesVersion change or match change? memory reset each match per spec, but tick<last handles.

Seat & side:
- Determine side at first tick: `memory.spawnWest = self.x < arena.width*0.5`. SideSign = spawnWest ? -1 : 1. Role always 6 for us, but compute role index from known blue order array if found; fallback 6.
- Blue order list: ["gpt-6-3-astra","gemini-neon","deepseek-v4-1-flash","kimi-k3-1-pro","hy-4-flash","kimi-k3-2-flash"]; if self.team blue find index+1 else if botId self ->6. So role6.
- Store role offsets for other seats in case? Not needed self role6, but can have function roleAnchor(seat) to fulfill team assignments conceptually? Only self controller runs for our bot, so role6 enough. Could use radio / allies positions to fill gaps: if hill empty and we are nearest, go center even if our anchor lower.

Hill state:
```
const hill = state.hill || {};
const hx=hill.x||center, hy=..., hr=hill.radius||92;
const teamScores = hill.teamScores || {};
const myScore = teamScores[self.team]||0, enemyTeam = self.team==='blue'?'red':'blue';
const enScore = teamScores[enemyTeam]||0;
const targetScore = hill.targetScore || modeCfg.targetScore || 100;
const enemiesInHill = raw alive enemies with dist < hr+? (for scoring car center must within radius; use dist <= hr)
const alliesInHill = allies.filter(dist <= hr)
const meInHill = dist self-hill <= hr
const enemyScoring = enemiesInHill.length>0 && (alliesInHill.length+ (meInHill?1:0))===0 && !contested? contested flag tells; use enemiesInHill.length>0 && ourCountIn===0.
```
Multiple enemy teams not here 2 teams.
`contested = !!hill.contested` or (enemiesInHill && ourCount). If only us in hill, exclusive friendly (even if ownerTeam enemy, we start scoring after capture? hill rules single team exclusive scores).
Urgent enemy score: enScore >= targetScore - 25 or (enemyScoring && timeLeftSec < 20). On enemyScoring and enScore>0? Should contest when enemy starts scoring especially if myScore not much ahead. Condition `enemyScoring && (enScore >= myScore - 10 || ourCount===0)` basically whenever enemy sole in circle and we can reach, go contest. Since if we're outside and enemy inside, they gain 10/s. Yes unless we're low HP seeking heal and very far. Role 6 duty: rush if distance < 520 or enemy score lead. Compute closest ally to hill among self+allies; `isNearest = selfDist <= minAllyDist + 35`. If enemyScoring: if isNearest or distSelf<320 or enScore>myScore -> goal hill center (inside), radio 「断」 cooldown 240 ticks (4s) when isNearest. If far and low HP maybe still move closer.

Normal anchor:
- If hill active: anchor angle/offset: sideSign*0.28, +0.96 normalized, radius 42. Position = hill + unit*40. This is within hr=92 (r 40) and mid-lower.
- If enemies near specific side, position inside circle toward them: vector from hill to nearest enemy inside/approaching normalized * 48 blended with base anchor (base*0.55 + threatDir*0.45).
- If radio 顶 active (last 2.5s): high HP self.hp>=60 anchor radius 25 (deeper center), low HP anchor pushed outside hill at radius hr+45 away from threat toward own side (retreat).
- Low HP normal: if self.hp <=32 and enemies within 360 and no shield, choose cover position near hill: sample points at radius 120-170 from hill in directions away from enemies and near steel (steel within 60 but not <24), circle free; goal there until hp>48 or 4s. If no good cover, stay inside moving. Captain wants 低血再撤 under 顶, good.
- Pre-shift:
  - Track memory.lastHillX/Y; if shift >25, push previous into history (positions array up to 6), update memory.hillPos and clear goal/path.
  - nextShiftTick from hill. timeToShift = (nextShiftTick - tick)*dt (if tick-based). If <=3.0 and >0:
     - emit say 「转」 once per nextShiftTick (store memory.lastTurnCodeShift !== nextShiftTick).
     - predicted next position:
       - If history of positions length >=3 and pattern cycle found (position i repeats position i+3), use next in cycle.
       - Simpler function predictNext: keep memory.hillSeq of observed positions including initial. If seq length >=4 and distance(seq[n-3], seq[n-1]) small? Better: if seq length>=3 and seq[last] approx seq[0]? Unknown.
       - Mirror across center: pred = {x: W - last.x, y: H - last.y} (common symmetric hill shifts); also history extrapolation candidate `2*last - prev` clamped. Choose candidate among mirror and extrapolation with clear cell. We can blend current toward pred: before 1.4s, aim point = lerp(anchor, pred, 0.25) (only slight drift); after 1.4s, if not enemyScoring, move toward point along route at distance from current hill ~min(130, distanceToPred*0.45). That is genuine pre-move and won't abandon far. Once hill moves, full path to new anchor.
- If no hill active fallback center.

Pickup logic:
- Every 15 ticks or goal expired evaluate pickup. Forced opening role 6 item:
  - At tick<600 (10s), not enemyUrgent, target initial pickup by type and location side:
    - west spawn shield: find shield closest to (220,360) or closest shield with pd<380.
    - east spawn rapid: find rapid near (900,360) or closest rapid pd<380.
  - Only pursue if item exists and path reachable, and self not already has shield (for shield) or rapid (for rapid). Also captain says repair pack leave wounded; skip heal if self.hp>=85. If self.hp<65, heal priority high (we are wounded).
- General pickups: value shield 150 (if !shield else 20), rapid 120 (if !rapid else 30), heal (hp<85 ? (100-hp)*3 : 0). Distance cost: detour relative to hill: `pd*0.55 + max(0, dist(item,hill)-dist(self,hill))*0.35`; require value - cost > threshold (~55) and item dist < 300, and no urgent enemy scoring. This ensures mostly hill.

Goal refresh:
- Compute strategic point each 12 ticks (or immediately if hill shifted / mode changed / radio). Use kNearestFree on anchor. For low-hp cover compute best point.
- Path A* if direct corridor not clear or goalD>180 and no corridor. Recompute path every 25 ticks or goal moved >35. Waypoint follow with lookahead. Add wide preference in A*? kFindPath parameter wide: cost extra if neighbor wall adjacent? We can compute wall count around cell costly but 700 expansions fine. Simple existing cost with mud 2.3, brick blocked. For wide route role 6 add cell openness: in kFindPath when evaluating cell, count 4-neighbors wall; if >=2 add 1.2 cost. Precompute `memory.narrow[idx]` boolean or cost at init. Good.

Desired movement:
- target point -> tvx,tvy. If goalD<16 and in hill, orbit around small circle: compute tangent around hill center (direction based on tick and seat) so never stationary and still inside. If goalD<16 outside, strafe perpendicular to nearest enemy.
- When inside hill and goal is anchor, combine vector to anchor with small tangent oscillation: e.g. desired point shifts with sin(tick*0.05)*12 within hill so we move.
- Wall repulsion and ally separation.
- Bullet dodge: bulletSegs built for enemy bullets (include owner check and team check; friendly bullets don't hurt). `b.team === self.team` skip (also owner check). kRay traces bounces for incoming. In steering candidate evaluate positions at times [0.08,0.17,0.28,0.4] relative to segment t0/t1; note kRay bulletSegs only pushed for each segment along bounce path and t values absolute travel time. Our times array absolute from now matches.
- Steering candidate 28 directions score:
  - dot with desired velocity *6
  - circleFree at 18 & 36 -> big penalties
  - circleFree at 60 -> small penalty
  - predicted positions at 0.12,0.25,0.4 sec using speed 95: wall collision penalty; bullet near (<44) penalty weighted early.
  - inside hill bonus when shouldStayHill (point distance to hill < hr-6 +8; outside penalty -10 per sample) so dodging doesn't leave circle unnecessarily.
  - avoid enemy close (<85) unless contesting? Enemy bodies collision; penalty.
  - mud penalty.
- Pick best angle, smooth? Rather than smooth desired vector angle (causes wide arcs near walls), compute angleDiff to best direction and set turn = clamp(diff*3.2,-1,1), move = clamp(0.65+0.35*cos(diff),0.6,1). Reverse only if diff>2.5 and back free for short lock, and move=-0.8; while reverse steering sign? Standard: if reverse, chassis forward opposite movement; targetCh = steerAngle+PI and move negative. Old did this. Keep limited and disabled when nearWall or in hill (turn in place less bad? We can just forward turn at move .6).
- Unstuck: every 20 frames if intended move and displacement <7, escapeAngle chosen among free directions with max clearance from walls, set escapeUntil tick+32. During escape move 1, ignore goal. Reverse false.
- Avoid side switching oscillation: smoothSteer vector blend? Use memory.steerAngle smoothed with max delta 0.25 rad/frame. If best direction flips 180, chassis turns smoothly. move min .6.

Radio emission and say:
- Only one say string per return. Priority:
  - 「断」 if triggered and cooldown passed
  - 「转」 at 3s window once
  - 「红」 if enemy in hill hp<=56 and cooldown passed
- Otherwise occasional flavor at tick 2? Keep "六席补防，听令进圈" (<=24 chars) at tick 2 or nothing. Kill line short. Avoid spamming codes because every bot reads own say? We don't read self say (allies excludes self). Fine.
- Reading allies say: iterate allies, `say = a.say || ''`. Should detect new utterance. `a.speechTime` field — likely time remaining or timestamp; not documented exact. Use string change: memory.allySays[a.id] != say -> if say contains code set radio. But if same code repeated later after say cleared or changed, change detected. Also if speechTime changed and say same code, track speechTime. Use key `say + '@' + (a.speechTime||0)`? If speechTime is countdown changing each frame, would trigger repeatedly (cooldown mitigate). Better store `lastSay` and if changed process; plus if `a.speechTime` and > (prevSpeechTime?) unknown. Use lastSay change only, commands last ~2s. Captain codes likely spoken briefly. Good.

Track rulesVersion and recompute steel lines, cells, clear path. Good.

Check nextShiftTick type: ticks yes name. `timeLeftSec` exists. dt from constants 1/60.

Time and target win:
- `exclusiveMine = ourIn>0 && enemiesIn===0` (assuming only one enemy team). If myScore high and target-myScore <= 10, don't chase outside, stay inside.
- If myScore >= targetScore - 5 and exclusiveMine, anchors center tight and focus fire only enemies threatening circle, no pickup detours.
- Enemy near win enScore >= targetScore - 20: everyone urgency; role6 rushes hill center (radius 20) and fires inHill.

A* goal inside circle and wide. `kFindPath` expand limit 900, heap okay.

Let's outline code size ~650 lines. Make sure complete no omissions.

Potential issue kRay DDA inner loop guard increments and outer guard condition `while(traveled<... && guard<380)` inner also guard++ <380; outer segment can consume all guard with tiny steps? DDA advances grid crossings so at most ~60 cells per bounce, fine.

Implement kRay inner carefully:
```
while (guard < 500) {
  guard++;
  ...
}
```
When crossing cell boundary into empty, advance tMin and small epsilon along direction, loop continues. tV/tH calculations handle negative coordinates. Out-of-bounds solid. `vCross` and `hCross` computed from tV<=tH; if corner both true reflect both.

For foes predicted position: pass targets with `vx,vy` already lead-scaled (0.92*velocity). Clamp predicted positions to arena. `hitR = r+3` (tank 18 + bullet 3 =21). Good.

kAngleQuality:
```
if (tr.bestId>=0) return 1000+tr.bestU;
return -tr.minD*1.2 - tr.minTime*8 - (tr.minB>0?25:0);
```
bestU computed:
```
let val = (reach - d)*3 - timeAbs*9 + (f.prio||1)*20;
if (d <= f.hitR) val += 50;
if (f.hp <= baseDmg*1.05) val += 40;
```
Multiply `(f.aimPrio||1)`. Store bestD etc.

Direct candidate angles: for top targets (up to 3), `aim` and ±.012; bank targets top 2 with lines 3 v 3 h => 6 lines*3 angles*2=36 plus 9 direct + 12 fallback = 57 rays every 12 frames; avg maybe okay (<3ms). Reduce lines to top 2 v, 2 h (4 lines*3*2=24), total 40. Local update 9 rays every frame. kRay maxDist 1500 DDA ~40 steps each. Fine ~1-3ms. Heavy search every 10 ticks. Cache best angle. On local update include memory.shot.angle ±.01,.02 and top targets aims. Choose highest quality.

One subtlety: `aimAngle` is world angle and turret rate 6.5 rad/s (~0.108 rad/frame). If bestAngle updates rapidly due to banking, turret may lag, trNow only fires when actual curTurret ray hits. Good. `outAim` should be bestAngle, except brick aim override.

Aim target velocity: enemy vx/vy maybe instantaneous; use smoothing 0.75 current +0.25 tracked average. Lead factor 0.94 to avoid overlead. Distance-based lead scale: close <160 lead 1, far 0.9. kInterceptAngle iterative.

Opening item coordinates and side:
West spawn six gets shield; initial item shield at (220,360). If our spawn west and x maybe 120? Distance 100. Great. East rapid at (900,360) near x~1000. So detour easy and doesn't miss hill. Prioritize at start if distance to item < 360 and no enemies within 180 of item. After picked goal clears. Hill initial at center (560,360), items between spawn and center, so perfectly along path. Nice.

Team anchor mid-lower: when blue west sideSign=-1, anchor offset (-14,+40) => lower-left inside hill. Good. Enemy approach mostly from east, position slightly toward own side (-x) could be behind hill; threat blend shifts toward enemies when needed.

Radio 顶 low HP retreat direction: away from nearest enemy, plus toward own spawn side x negative*side? own side = sideSign (west -1). Anchor at hill center + normalize(sideSign*0.8, 0.4 or nearestEnemyDir)* (hr+35). Only 2.5s on 顶. Otherwise low HP cover.

Contested & scoring: if enemiesInHill.length>0, even if ourIn>0 (contested stops scores), we should kill them fast and stay inside. Our fire targets inHill get high prio. If enemy outside hill and we are uncontested inside, stay inside (don't chase) — 绝不追残. Explicit in movement: only leave hill for pickup in non-urgent or low HP cover/preShift; never goal on enemy. Good.

Heal packs: captain says 维修包留伤员. We don't pick heal unless self.hp<78. If ally wounded near heal, ignore. Other bots likely do same? Fine.

Self shield property `shield` maybe boolean or number; use `!!self.shield`. rapid likewise.

Survival at long range: bullet dodge covers 0.45s; bullet speed 360 travels 162px in 0.45s. Incoming from >400 not dodged early enough? Steering only reacts when trajectory within future 0.45s, which is correct time-to-impact if bullet reaches us within 0.45s (distance <162). Enemy bullets at distance 200 will hit in .55s, we should look up to 0.65s. Old used 0.56 maxD and times up to .41. Use maxD = min(sp*0.7, lifeLeft*sp), times [0.08,0.18,0.3,0.45,0.62], kRay segment t values. This improves survival. Also lateral dodge better than turning into bullet: scoring naturally moves perpendicular.

Avoid getting within Sol range: if nearest enemy distance <130 and not in hill? push away vector in desired. In hill if enemy rushes, stay inside and orbit away from enemy direction. Add repulsion from enemies within 110 with weight (110-d)/110*1.5, tempered by hill stay penalty.

Aim threat penalty in steering candidate: if candidate position lies along locked's turret line within ±0.15 rad and d<400 add penalty 15, encouraging cover/angle off. Could help with Astra/Sol.

Let's draft sections in Chinese concise:
## 复盘与思考
- Last numbers, one key thing: hunter/boss mode produced 6 wins via shared, but 0 hill and 28.54% hit, plus turn slowdown. Next squad2 no shrink and 0 contribution no reward; win by hill.
- Specific death numbers: match 4 move .165 speed 17.33 at 102.8px from Sol, died tick1311; match1 etc. Explain min move clamp fix.
- Changes: role6 mapping and opening shield/rapid, mid-lower inside hill anchor and no chase; radio codes; target focus 红 and 断; fire verification bestD fix, wall block reduction; early shift 3s.
- Validation metrics: hill.teamScores / self.hillScore, personal hill contribution >0, team score win, shots hit rate target >35%, blockedShotRatio <4%, stuckRatio <1%, survival and low speed turns; four maps. Also watch 18s shifts.

## 战术笔记
Full updated notes (squad2 facts, role, radio, scoring, parameters, fire, movement).

## 赛后发言
One sentence maybe "六席已就位，占点不追残，暗号照打。" <=24 chars? Lounge text not limited maybe. Keep punchy based last round honors: "首杀折射都拿了；这轮进圈算分，谁站桩谁是活靶。" Fine.

Then code block only. No tools.

Should double check code thoroughly as writing.

Let's specify helper kAngleDiff kw.

A*:
- state.arena dims. clearR = selfR + 2 (~20), cells centers 20px from tile boundaries. Corridors one tile wide (40px) allow diameter 40 exactly: clearR 20.1 with cell center and adjacent wall distance 20 -> fails. Use clearR = selfR + 1.2 =19.2, good. kCircleFree uses `< r2`, distance 20 > 19.2 okay.
- kCorridorClear steps 16.
- kFindPath uses precomputed memory.walkCost? Could pass `narrow` array from memory. Keep signature kFindPath(state,..., clearR, narrow) and compute narrow array on init: for non wall cell count wall neighbors (including diagonals? cardinal only) >=2 => narrow penalty. Tile brick initially wall; after destroyed narrow stale okay minor. For diagonals ensure adjacent cardinal grid not 1 or 2.

kNearestFree uses ring radii.

Path following: If memory.path null and direct blocked, compute; `pathTick`. Advance waypoint if within 26 or next visible. Goal anchor inside hill and direct from self usually clear.

Goal update:
Compute each 10 ticks or goal null. Store memory.goalX/Y and goalMode. Don't invalidate on hp change too often (every 10 ticks okay, path retained if goal moves <30).

Low HP cover:
Function chooseCover(state, hill, foes, clearR, self, sideSign):
Sample 24 angles radius [hr+25, hr+65, hr+105] (117..197) plus own-side bias; require kCircleFree and distance to hill < hr+110; score:
- distance from enemies (<260 penalty if close, prefer 220-320 from enemies)
- near steel cover: compute distance to nearest steel within 80; ideal 30-60 (cover) but line of sight from enemy blocked? Better score if `!kLosClear(arena, px,py,e.x,e.y)` for nearest threat +40, while path to cover clear from self. Use cover behind wall (LOS blocked) excellent. Score -distanceFromSelf*0.25 + cover bonuses. Return best. Stay low cover until tick > memory.coverUntil (set 2.5s when hp<34, refresh not too often) or hp>=55.
If cover point requires path, A*.

Radio timers stored `memory.radioTick`, `memory.radioCmd`. In think before goal compute process ally say. `memory.radioCmd` considered active if tick - radioTick < 180 (3s), for 顶 maybe 150 (2.5s), 断 180, 红 150, 转 until shift. Only latest command.

Nearest ally to hill:
```
let nearestD = kh(self...); let nearestIsSelf = true;
allies.forEach(d=> { if(d<nearestD-5){nearestD=d; nearestIsSelf=false;} });
```
On enemyScoring, if nearestIsSelf or selfD < hill.radius+180 -> goal center/hill inside and say 断 if nearestIsSelf and cooldown. Else if enScore >= myScore and selfD < 550 also help.

Target enemy positions for inHill use e.x,e.y. Note `state.enemies` vision full map vision=0 so all alive visible.

Bullet friendly fire: skip `b.team === self.team` (self.team blue and bullet team blue). If b.team undefined fallback owner compare against allies ids? Build allyIds set, skip if allyIds[b.botId] or b.owner matches ally id. Use b.team check enough plus allies id map.

kRay for bullets `foes=[]` results still builds segs with bounces. Pass maxBounces and b.bounces. Seg push before bounce. `tStart=traveled/sp`. Good.

Steering bullet collision check: Precompute per segment and time? Number bullets maybe 30, segs up to 60, candidates 28*5*60 =8400 distance checks/frame ~0.5ms JS fine.

Near wall check loop 3x3 tiles.

Pickup goal override: Compute pickup target in goal update before strategic anchor:
- `memory.pickLock` until picked or tick>pickLockUntil. When selected set coordinates. If pickup disappears clear.
- Opening forced pickup as above, general.
- Don't override when enemyUrgent or shouldCover or preShiftLate.

Use one goal selection function `computeGoal` called every 12 ticks:
priority:
1. enemyScoring & (need rush) -> inside hill point toward center (center itself might crowd allies, offset toward our anchor by 15). If many allies at exact center separation handles. Use hill center plus unit*20.
2. cover active -> cover point.
3. pickup chosen -> pickup point.
4. pre-shift late (timeToShift<1.4 and !enemyScoring and myScore not about to win) -> waypoint 45% toward predicted (kNearestFree), else blended anchor.
5. hill anchor.
When no hill -> center.

Hill score myScore target:
`winSoon = myScore >= targetScore - 8 && ourCount>0 && enemiesIn.length===0`. In winSoon anchor radius 24 and no pickups.

Predict next hill:
Store `memory.hillSeq` initial {x,y} on init. On position change >20 from memory.curHillX: push old? At init push initial. On new position push new, curHill update. Cap 8.
Prediction:
- If seq length>=4: check period p=2 or3: if seq[n-p] ~ seq[n-1]? Next in cycle after last would seq[n-p+1]? Example sequence A,B,C,A,B,C, n=6, last seq[5]=C, period 3, next seq[n-3]? index 3 = A. Formula `seq[n - p]`? n-p = 3 -> seq[3]=A yes. Check seq[n-p] corresponds position at same phase previous cycle. Verify last p positions match earlier? Simply if n>=2p and dist(seq[n-1],seq[n-1-p])<30 then candidate seq[n-p] (for n=6,p=3: dist(seq5, seq2)=dist C,C yes -> seq3 A). Also p=2,4. Choose first p 2..4 satisfying last 2 cycles maybe.
- Fallback mirror across center `W - last.x, H - last.y` (if close to last i.e. last near center, mirror is same! Initial hill center -> mirror center = same. Then fallback extrapolation? If initial center, next unknown; choose offset toward enemy side or center? Better fallback candidates fixed ring around center: angles at ±45°, 135°, etc. Choose point at radius 170 from center in direction not equal recent: e.g. angle = Math.atan2(last.y-cy,last.x-cx)+2.1; if last near center angle = spawnWest ? -0.6 : 2.5 (toward enemy? preposition mid). Clamp nearest free. Blend only 35% early so harmless.)

Radio 转 say once per shift when timeToShift <=3.0 and nextShiftTick valid. If nextShiftTick absent/0, skip.

Say length Chinese each char 1, under 24.

Kimi self id mapping role: `roleIndex` from blue order or fallback 6; if `self.botId === 'kimi-k3-2-flash'` role=6. Use role in anchor offsets if role !=6? Not needed but can define offset table for all seats to show assignments? Simpler role6 always, code comment `// 蓝队六席`. Don't write comments too many.

Check return `aimAngle`: bestAngle can be memory.shot angle initialized to self.turretAngle. Good.

Fire brick:
Compute `brickAim` only if `locked && !locked.los && locked.d < 320` by ray along locked.aim? If ray hits brick (`trB.brick`) and no steel before (ray brick flag ensures first impact brick) then brickAim=locked.aim. Also if goal path blocked by brick and goalD>40. Use simple sample d 24..110 along steerAngle or locked.aim; only shoot brick when `self.cooldown<=0.035 && |kw(brickAim-curTurret)|<0.05` and no target shot. outAim set brickAim when no good target shot and brickAim not null. Note if outAim brickAim, next frame trNow along curTurret may not hit enemy, fine.

Self recoil: after firing recoil doesn't affect next because cooldown. Fine.

`self.cooldown` units seconds as given. Use <=0.03 (about 2 frames). Could fire at 0.036 old; use 0.034.

Movement turn values:
`const diff = kw(steerAngle - curAngle);`
`turn = kc(diff * 3.5, -1, 1)`
`move = kc(0.72 + 0.28 * Math.cos(diff), 0.62, 1)` — at diff=pi cos=-1 => .44 then clamp .62. So forward turning at 62% speed (~65px/s), no speed collapse to 17. Good.
Escape move=1.

Let's produce response. Ensure AGENTS says don't call tools — comply. Output in Chinese. Code block complete.

One more thought: prompt says "只在回复里交付复盘和完整控制器" plus notes and speech requested. Good.

Let's write code carefully now in final.

## 完整回复

## 复盘与思考
上轮最影响输赢的不是缺荣誉，而是**胜场没转成个人贡献，且躲弹时主动把车速压没了**。实测数据：

- 13 局第 9，25.98 分；6 胜里大部分是联军共享胜利。12 场猎人只拿 1 杀，总击杀 5，占点贡献为 0。换到本轮，0 伤害、0 击杀、0 占点就没有团队奖励，必须让自己留在占点与有效伤害统计里。
- 396 发中 113 发，命中率 28.54%；炮口前钢墙阻挡占 7.07%。旧逻辑在局部修正时还会直接把 `bestAngle` 覆盖成直线提前角，绕开了刚验证过的折射角。
- 9 次死亡里多次出现 `move:0.165, turn:±1`。第 4 局 1305 帧车速 17.33、距 `gpt-6-2-sol` 102.83px，1311 帧被收；第 11 局 1695～1709 帧车速 20.1，在多人弹道里站着挨打。根因是角差大时 move 被连续乘到 0.165，转向即停车。
- 本轮无缩圈、圈外扣血不再是问题；核心是据点 100 分、独占每秒 10 分、争夺停分、18 秒换点。队长定我为六席：中下宽路补防，西出生拿盾、东出生拿极速。

这版改动：
1. 六席默认锚点放在圈内偏中下位置，既不追残，又能提供个人占点贡献；敌独占圈时按距离与战况冲圈停分。
2. 落实「红」「顶」「断」「转」：读队友 `say` 执行，自己只在符合条件时发对应短暗号。换点前 3 秒发「转」并做有限预机动，避免为赌未知新点位提前放空当前圈。
3. 开局按出生半场取盾或极速；维修包只在自身受伤时用，不跟伤员抢。
4. 开火改为验证“当前炮塔实际射线”的最佳命中目标距离，不再用全局 `minD` 给别的目标背书；直线与一跳折射都过 DDA。保留折射，但减少贴钢墙反弹和盲射。
5. 底盘任何时候常规移动不低于约 0.62，角差大也保持走转；躲避候选点同时考虑子弹未来 0.62 秒轨迹、墙体、泥地，以及“别为了躲一发子弹跑出圈”。

下场重点看四件事：个人占点贡献与有效伤害是否都破零；独占时团队分是否稳定跳到 100；`hitRate` 能否过 35%、钢墙阻挡能否压到 4% 以下；18 秒换点前后的 3 秒是否掉点、低车速卡墙是否还出现。若「转」预机动在陌生点位上经常扑空，下版收窄预移动距离，只提前贴到换点路线口。

## 战术笔记
- 当前模式 squad2，6v6，蓝红两队，免友伤；shrinking=false，无圈伤。四局地图依次为十字要塞 #0、砖墙迷宫 #1、空旷狙击场 #2、四象限据点 #3，每局上限 5400 帧，换边出生。
- 基础参数：HP100、车速 105、弹速 360、冷却 0.82s、弹伤 14、最多反弹 1 次。钢墙与边界可反弹，砖墙 3 耐久吸弹不反弹。泥地移速 ×0.55，加速带 ×1.45。
- 据点：初始场心，半径 92，每 18 秒（约 1080 帧）转移。车心在圈内且本队独占时本队每秒 +10；两队同在圈内为争夺、停分。团队分先达 100 胜；限时则比团队分，平则平局。`hill.teamScores[self.team]` 看团队分，`hill.scores[self.botId]` 看个人占点贡献。
- 计分：击杀 +3；每 1 倍 maxHp 有效伤害 +1；个人占点按比例每 25 分 +1。必须有有效伤害、击杀或个人占点贡献之一才享团队奖励；胜队有效贡献者 +5，存活再 +1。本轮个人总分最后按比例瓜分 400 分池。
- 道具：开局维修 (560,360)、盾 (220,360)、极速 (900,360)；每 7 秒尝试补刷，最多 6 个。盾挡 1 发，极速冷却减半持续 8 秒，维修回 40%。六席西出生拿盾、东出生拿极速；维修包优先留给伤员，自己低血才抢。
- 我是蓝队六席 `kimi-k3-2-flash`，职责“中下宽路补防”。默认待在圈内偏中下锚点，不追圈外残血；敌独占圈且我方无人时，最近或较近时冲圈停分；团队分接近 100 时收缩圈内守胜。
- 无线电：「红」优先齐射圈内最低血敌；「顶」高血进圈、低血暂撤；「断」最近或近圈队友冲圈停敌分；「转」换点前 3 秒预机动。读 `allies[].say` 变化触发，自身发码设冷却，别刷屏。
- 火控：只对当前炮塔角轨迹做开火判定；命中距离、反弹次数、撞墙距离必须属于同一个命中目标。提前量考虑目标速度，折射按镜面路径长度估飞行时间。砖墙只在挡路或挡近处目标时打。
- 走位纪律：常规 move 不低于约 0.62，禁止大角差长期 0.165 爬行；每 20 帧检查位移，受阻走清晰方向脱困。躲弹看未来约 0.62 秒含反弹弹道，但在圈内给留圈加权，躲弹不等于出圈送分。

## 赛后发言
上轮折射和终结都拿了，占点挂零这锅认；这轮进圈算分，谁站桩谁是活靶。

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
  const steps = Math.max(1, Math.ceil(d / 16));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (!kCircleFree(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r)) return false;
  }
  return true;
}

function kLosClear(arena, x0, y0, x1, y1) {
  const d = kh(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(d / 10));
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    const t = kTile(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
    if (t === 1 || t === 2) return false;
  }
  return true;
}

function kPointSegDist(px, py, s) {
  const vx = s.x1 - s.x0, vy = s.y1 - s.y0;
  const vv = vx * vx + vy * vy;
  let t = vv > 1e-6 ? ((px - s.x0) * vx + (py - s.y0) * vy) / vv : 0;
  t = kc(t, 0, 1);
  return kh(px - (s.x0 + vx * t), py - (s.y0 + vy * t));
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.5 : (t === 4 ? 0.85 : 1));
      if (narrow && narrow[ni]) cost += 1.6;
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
  const px = tg.x + tg.vx * t0, py = tg.y + tg.vy * t0;
  const mp0 = kReflectPt(px, py, axis, pos);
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
    minD: 9999, minR: 21, minTime: 0, minId: -1,
    bestU: -1e9, bestId: -1, bestD: 9999, bestR: 21, bestTime: 0,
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
        res.minD = d; res.minR = f.hitR; res.minTime = timeAbs; res.minId = f.id;
      }
      const reach = f.hitR + 5;
      if (d < reach) {
        let val = (reach - d) * 3.4 - timeAbs * 9 + (f.aimPrio || 1) * 24;
        if (d <= f.hitR - 1) val += 48;
        if (f.hp <= 15) val += 42;
        if (f.inHill) val += 20;
        if (val > res.bestU) {
          res.bestU = val; res.bestId = f.id;
          res.bestD = d; res.bestR = f.hitR; res.bestTime = timeAbs;
        }
      }
    }

    traveled += segLen;
    if (hitType === 0) break;
    if (hitType === 2) { res.brick = true; break; }
    if (!sawWall) { sawWall = true; res.firstWall = traveled; }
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
  if (tr.bestId >= 0) return 1000 + tr.bestU;
  return -tr.minD * 1.25 - tr.minTime * 8 - 30;
}

function kPredictNextHill(memory, arena, hill) {
  const seq = memory.hillSeq || [];
  const n = seq.length;
  if (n >= 4) {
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

function kCoverPoint(state, hill, foes, clearR, self, sideSign) {
  const arena = state.arena;
  let best = null, bestS = -Infinity;
  const radii = [hill.radius + 26, hill.radius + 62, hill.radius + 98];
  for (let ri = 0; ri < radii.length; ri++) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI * 2 / 24 + 0.13;
      const px = hill.x + Math.cos(a) * radii[ri], py = hill.y + Math.sin(a) * radii[ri];
      if (!kCircleFree(arena, px, py, clearR)) continue;
      if (!kCorridorClear(arena, self.x, self.y, px, py, clearR)) continue;
      let s = -kh(px - self.x, py - self.y) * 0.28 + (Math.cos(a) * sideSign) * 12;
      for (let j = 0; j < foes.length && j < 4; j++) {
        const e = foes[j];
        const d = kh(px - e.x, py - e.y);
        if (d < 170) s -= (170 - d) * 2.2;
        else if (d < 360) s += 18;
        if (!kLosClear(arena, px, py, e.x, e.y)) s += 34;
      }
      const ct = kTile(arena, px, py);
      if (ct === 3) s -= 35;
      if (s > bestS) { bestS = s; best = { x: px, y: py }; }
    }
  }
  return best || kNearestFree(arena, hill.x + sideSign * (hill.radius + 45), hill.y, clearR);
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
    memory.spawnWest = self.x < arena.width * 0.5;
    memory.sideSign = memory.spawnWest ? -1 : 1;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.smoothSteer = self.angle || 0;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.allySays = {};
    memory.radioCmd = ''; memory.radioTick = -999;
    memory.lastSayDan = -999; memory.lastSayHong = -999; memory.lastTurnCodeShift = -1;
    memory.pickGoal = null; memory.pickUntil = -1;
    memory.coverUntil = -1; memory.coverPt = null;
    memory.hillSeq = []; memory.curHillX = null; memory.curHillY = null;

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

  const blueOrder = ['gpt-6-3-astra', 'gemini-neon', 'deepseek-v4-1-flash', 'kimi-k3-1-pro', 'hy-4-flash', 'kimi-k3-2-flash'];
  let seat = blueOrder.indexOf(self.botId || self.name) + 1;
  if (seat <= 0) seat = 6;
  const sideSign = memory.sideSign || (self.x < arena.width * 0.5 ? -1 : 1);
  const allies = state.allies || [];
  const pickups = state.pickups || [];
  const rawEnemies = state.enemies || [];

  const hill = state.hill || { x: arena.width * 0.5, y: arena.height * 0.5, radius: 92 };
  const hx = typeof hill.x === 'number' ? hill.x : arena.width * 0.5;
  const hy = typeof hill.y === 'number' ? hill.y : arena.height * 0.5;
  const hr = hill.radius || modeCfg.hillRadius || 92;
  const targetScore = hill.targetScore || modeCfg.targetScore || 100;
  const teamScores = hill.teamScores || {};
  const myScore = teamScores[self.team] || 0;
  const enemyTeam = self.team === 'blue' ? 'red' : 'blue';
  const enScore = teamScores[enemyTeam] || 0;
  const hillObj = { x: hx, y: hy, radius: hr };

  if (memory.curHillX === null || kh(hx - memory.curHillX, hy - memory.curHillY) > 24) {
    if (memory.curHillX !== null) {
      memory.hillSeq.push({ x: memory.curHillX, y: memory.curHillY });
      if (memory.hillSeq.length > 8) memory.hillSeq.shift();
    } else {
      memory.hillSeq.push({ x: hx, y: hy });
    }
    memory.curHillX = hx; memory.curHillY = hy;
    memory.goalTick = -999; memory.path = null;
  }

  let enemiesIn = 0, alliesIn = 0;
  const enemiesInList = [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    if (kh(e.x - hx, e.y - hy) <= hr) { enemiesIn++; enemiesInList.push(e); }
  }
  for (let i = 0; i < allies.length; i++) {
    if (kh(allies[i].x - hx, allies[i].y - hy) <= hr) alliesIn++;
  }
  const selfHillD = kh(self.x - hx, self.y - hy);
  const meIn = selfHillD <= hr;
  const ourIn = alliesIn + (meIn ? 1 : 0);
  const enemySoloScoring = enemiesIn > 0 && ourIn === 0;
  const exclusiveMine = meIn && enemiesIn === 0;
  const winSoon = exclusiveMine && targetScore - myScore <= 10;
  const enemyUrgent = enemySoloScoring && (enScore >= myScore - 12 || enScore >= targetScore - 25 || enemiesInList.some(e => kh(e.x - self.x, e.y - self.y) < 420));

  let nearestAllyHillD = Infinity;
  for (let i = 0; i < allies.length; i++) {
    const d = kh(allies[i].x - hx, allies[i].y - hy);
    if (d < nearestAllyHillD) nearestAllyHillD = d;
  }
  const amNearestToHill = selfHillD <= nearestAllyHillD + 24;

  for (let i = 0; i < allies.length; i++) {
    const a = allies[i], say = a.say || '';
    if (memory.allySays[a.id] !== say) {
      memory.allySays[a.id] = say;
      const cmds = ['红', '顶', '断', '转'];
      for (let k = 0; k < cmds.length; k++) {
        if (say.indexOf(cmds[k]) >= 0) { memory.radioCmd = cmds[k]; memory.radioTick = tick; break; }
      }
    }
  }
  if (tick - memory.radioTick > 180) memory.radioCmd = '';

  let say = '';
  let nextShiftTick = typeof hill.nextShiftTick === 'number' ? hill.nextShiftTick : -1;
  const secToShift = nextShiftTick > tick ? (nextShiftTick - tick) * dt : 99;
  if (secToShift <= 3.0 && secToShift > 0 && memory.lastTurnCodeShift !== nextShiftTick) {
    memory.lastTurnCodeShift = nextShiftTick;
    say = '转';
  }

  const foes = [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    const vx = e.vx || 0, vy = e.vy || 0;
    let svx = vx, svy = vy;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = vx * 0.75 + ((e.x - tr.x) / dtSec) * 0.25;
      svy = vy * 0.75 + ((e.y - tr.y) / dtSec) * 0.25;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 140) { svx = svx / sp * 140; svy = svy / sp * 140; }
    const dSelf = kh(e.x - self.x, e.y - self.y);
    const leadScale = dSelf < 170 ? 1.0 : 0.93;
    const lvx = svx * leadScale, lvy = svy * leadScale;
    const inHill = kh(e.x - hx, e.y - hy) <= hr;
    const r = e.radius || 18;
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    let score = (105 - (e.hp || 100)) * 1.35 - dSelf * 0.3;
    if (inHill) score += 180;
    if (memory.radioCmd === '红' && tick - memory.radioTick < 150) score += inHill ? 180 : 20;
    if (los) score += 40;
    if (threatAim < 0.28 && dSelf < 470) score += 32;
    if (e.shield) score -= 16;
    if (e.hp <= baseDmg * 1.05) score += 55;
    if (e.id === memory.lockId && tick < memory.lockUntil) score += 34;
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: e.hp || 100, shield: e.shield || 0,
      r: r, hitR: r + 3.2, raw: e, d: dSelf,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, turret: turret, score: score, inHill: inHill, aimPrio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);
  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || tick >= memory.lockUntil) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 38; }
  }
  if (memory.radioCmd === '红' && tick - memory.radioTick < 150) {
    let bestRed = null;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i];
      if (!f.inHill) continue;
      if (!bestRed || f.hp < bestRed.hp) bestRed = f;
    }
    if (bestRed) { locked = bestRed; memory.lockId = locked.id; memory.lockUntil = tick + 24; }
  }
  for (let i = 0; i < foes.length; i++) foes[i].aimPrio = locked && foes[i].id === locked.id ? 1.45 : 1.0;
  const rayFoes = foes.slice(0, 5);

  if (locked && locked.inHill && locked.hp <= 56 && tick - memory.lastSayHong > 170 && self.cooldown <= 0.05) {
    say = say || '红';
    memory.lastSayHong = tick;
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
  let bestQ = -1e9;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
      const q = kAngleQuality(tr);
      if (q > bestQ) { bestQ = q; bestAngle = a; }
    }
  };

  const heavyDue = !memory.shot || tick - memory.shot.tick >= 12 || (locked && memory.shot.targetId !== locked.id && tick - memory.lastHeavySearch >= 7);
  if (heavyDue) {
    memory.lastHeavySearch = tick;
    const angles = [];
    const nDirect = Math.min(foes.length, 3);
    for (let i = 0; i < nDirect; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.018, foes[i].aim - 0.018);
    }
    if (maxBounces >= 1 && foes.length) {
      const ricoTargets = [];
      if (locked) ricoTargets.push(locked);
      for (let i = 0; i < foes.length && ricoTargets.length < 2; i++) {
        if (ricoTargets.indexOf(foes[i]) < 0) ricoTargets.push(foes[i]);
      }
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          const out = [];
          for (let i = 0; i < lines.length; i++) {
            const L = lines[i];
            if (Math.abs(L - pos) > 600) continue;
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
          angles.push(ba, ba + 0.012, ba - 0.012);
        }
      }
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: locked ? locked.id : -1, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [a0, a0 + 0.01, a0 - 0.01, a0 + 0.022, a0 - 0.022];
    if (locked) local.push(locked.aim, locked.aim + 0.016, locked.aim - 0.016);
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: memory.shot.targetId, tick: tick, bestQ: bestQ };
  }

  const lowHp = self.hp <= maxHp * 0.34 && enemies.lengthNear !== 0;
  let nearThreatD = Infinity, nearestFoe = null;
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].d < nearThreatD) { nearThreatD = foes[i].d; nearestFoe = foes[i]; }
  }

  const wantCover = (self.hp <= 32 && nearThreatD < 330 && !self.shield && !enemyUrgent) ||
    (memory.radioCmd === '顶' && tick - memory.radioTick < 150 && self.hp < 58 && !enemyUrgent);
  if (wantCover && tick > memory.coverUntil) {
    memory.coverPt = kCoverPoint(state, hillObj, foes, clearR, self, sideSign);
    memory.coverUntil = tick + 135;
  }
  if (!wantCover && self.hp > maxHp * 0.52) memory.coverUntil = -1;

  if (memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 18);
    if (!still || tick > memory.pickUntil) memory.pickGoal = null;
  }
  if (!memory.pickGoal && !enemyUrgent && !winSoon && !(memory.coverUntil > tick)) {
    let bestPick = null, bestVal = 45, bestForced = false;
    const openingType = memory.spawnWest ? 'shield' : 'rapid';
    const openingPos = memory.spawnWest ? { x: 220, y: 360 } : { x: 900, y: 360 };
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > 420) continue;
      let val = 0, forced = false;
      if (tick < 720 && p.type === openingType && !(p.type === 'shield' ? self.shield : self.rapid) &&
          kh(p.x - openingPos.x, p.y - openingPos.y) < 140) {
        val = 320 - pd * 0.35; forced = true;
      } else if (p.type === 'heal') {
        val = self.hp < maxHp * 0.78 ? 80 + (maxHp - self.hp) * 3.4 - pd * 0.5 : 0;
      } else if (p.type === 'shield') {
        val = self.shield ? 8 : 135 - pd * 0.45;
      } else if (p.type === 'rapid') {
        val = self.rapid ? 12 : 110 - pd * 0.45;
      }
      const detour = Math.max(0, kh(p.x - hx, p.y - hy) - selfHillD - hr) * 0.35;
      val -= detour;
      if (val > bestVal || (forced && !bestForced && val > 90)) {
        bestVal = val; bestPick = p; bestForced = forced;
      }
    }
    if (bestPick) {
      const np = kNearestFree(arena, bestPick.x, bestPick.y, clearR);
      memory.pickGoal = { x: np.x, y: np.y };
      memory.pickUntil = tick + (bestForced ? 260 : 150);
    }
  }

  const baseA = Math.atan2(0.96, sideSign * 0.28);
  let anchorR = winSoon ? 22 : (seat === 6 ? 40 : 36);
  let ax = hx + Math.cos(baseA) * anchorR, ay = hy + Math.sin(baseA) * anchorR;

  if (enemiesIn > 0 && nearestFoe) {
    const ex = enemiesInList[0].x - hx, ey = enemiesInList[0].y - hy;
    const ed = kh(ex, ey) || 1;
    const blendX = Math.cos(baseA) * 0.55 + (ex / ed) * 0.45;
    const blendY = Math.sin(baseA) * 0.55 + (ey / ed) * 0.45;
    const bl = kh(blendX, blendY) || 1;
    const br = Math.min(hr - 22, 48);
    ax = hx + blendX / bl * br; ay = hy + blendY / bl * br;
  }

  if (memory.radioCmd === '顶' && tick - memory.radioTick < 150 && self.hp >= 58) {
    ax = hx + Math.cos(baseA) * 22; ay = hy + Math.sin(baseA) * 22;
  } else if (memory.radioCmd === '顶' && tick - memory.radioTick < 150 && self.hp < 58 && !enemyUrgent) {
    const rx = sideSign * 0.8, ry = 0.6;
    const rl = kh(rx, ry);
    ax = hx + rx / rl * (hr + 34); ay = hy + ry / rl * (hr + 34);
  }

  const goalDSlot = memory.radioCmd === '断' && tick - memory.radioTick < 180;
  const mustContest = enemySoloScoring && (amNearestToHill || selfHillD < hr + 210 || enScore >= myScore || goalDSlot);

  if (enemySoloScoring && amNearestToHill && tick - memory.lastSayDan > 220) {
    say = '断';
    memory.lastSayDan = tick;
  }

  let rawGX = ax, rawGY = ay;
  if (mustContest || (enemySoloScoring && selfHillD < 480 && self.hp > 42)) {
    rawGX = hx + Math.cos(baseA) * 16; rawGY = hy + Math.sin(baseA) * 16;
    memory.pickGoal = null;
  } else if (memory.coverUntil > tick && memory.coverPt) {
    rawGX = memory.coverPt.x; rawGY = memory.coverPt.y;
    memory.pickGoal = null;
  } else if (memory.pickGoal) {
    rawGX = memory.pickGoal.x; rawGY = memory.pickGoal.y;
  } else if (secToShift <= 3.0 && secToShift > 1.35 && !winSoon && ourIn > 0 && enemiesIn === 0) {
    const pred = kPredictNextHill(memory, arena, hillObj);
    const blend = secToShift < 2.1 ? 0.36 : 0.18;
    rawGX = ax + (pred.x - hx) * blend;
    rawGY = ay + (pred.y - hy) * blend;
  }

  const fnp = kNearestFree(arena, rawGX, rawGY, clearR);
  const newGoalMoved = memory.goalX === null || kh(fnp.x - memory.goalX, fnp.y - memory.goalY) > 28;
  if (newGoalMoved || tick - memory.goalTick >= 14) {
    memory.goalX = fnp.x; memory.goalY = fnp.y; memory.goalTick = tick;
    if (newGoalMoved) memory.path = null;
  }

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  let tvx = 0, tvy = 0;
  const stayCircle = !mustContest && (meIn || selfHillD < hr + 35) && memory.coverUntil <= tick && !memory.pickGoal && !(secToShift < 1.4 && !winSoon);

  if (goalD > 16) {
    const directOK = goalD < 210 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const lastPGX = memory.lastPGX === undefined ? -9999 : memory.lastPGX;
      const lastPGY = memory.lastPGY === undefined ? -9999 : memory.lastPGY;
      const goalMoved = kh(memory.goalX - lastPGX, memory.goalY - lastPGY) > 36;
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
  } else if (meIn) {
    const a = Math.atan2(self.y - hy, self.x - hx) + Math.PI * 0.5 * (Math.sin(tick * 0.011) >= 0 ? 1 : -1);
    tvx = Math.cos(a) * 0.75; tvy = Math.sin(a) * 0.75;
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
      if (d < 31) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (31 - d) / 31 * 1.0;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 52 && d > 0.1) { wx += dx / d * (52 - d) / 52 * 0.85; wy += dy / d * (52 - d) / 52 * 0.85; }
  }
  for (let fi = 0; fi < foes.length && fi < 3; fi++) {
    const f = foes[fi];
    const dx = self.x - f.x, dy = self.y - f.y, d = kh(dx, dy);
    if (d < 105 && d > 0.1) {
      const push = (105 - d) / 105 * 1.15;
      wx += dx / d * push; wy += dy / d * push;
    }
  }

  let desX = tvx + wx, desY = tvy + wy;
  let dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(memory.smoothSteer); desY = Math.sin(memory.smoothSteer); }
  else { desX /= dl; desY /= dl; }

  let steerAngle = Math.atan2(desY, desX), bestHScore = -Infinity;
  const times = [0.08, 0.18, 0.3, 0.45, 0.62];
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI * 2 / 28;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.4 + Math.cos(kw(a - (self.angle || 0))) * 0.65;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 150;
    if (!kCircleFree(arena, self.x + ca * 42, self.y + sa * 42, clearR)) s -= 42;
    if (!kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) s -= 14;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * 100 * t, py = self.y + sa * 100 * t;
      if (!kCircleFree(arena, px, py, selfR + 1)) { s -= 36; continue; }
      if (stayCircle) {
        const hd = kh(px - hx, py - hy);
        if (hd > hr - 12) s -= (hd - (hr - 12)) * 2.4 + 8;
      }
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 15) s -= (selfR + 15 - edgeD) * 1.4;
      if (kTile(arena, px, py) === 3) s -= 7;

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.03 || t > sg.t1 + 0.03) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 48) s -= ((48 - bd) / 48) * (ti <= 1 ? 120 : (ti <= 3 ? 78 : 46));
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 20) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 8) {
      let bestEsc = steerAngle, bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 32, self.y + sa * 32, clearR)) es += 24; else es -= 60;
        if (kCircleFree(arena, self.x + ca * 64, self.y + sa * 64, clearR)) es += 24; else es -= 20;
        if (kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR) === false) {
          es += (ca * (memory.goalX - self.x) + sa * (memory.goalY - self.y)) * 0.03;
        }
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 30;
      memory.escapeAngle = bestEsc;
      memory.path = null;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.15) * 0.18;
  }

  const curTurret = self.turretAngle || 0;
  let outAim = bestAngle;
  let brickAim = null;
  if (!memory.shot || memory.shot.bestQ < 90) {
    const checkB = (ang) => {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      for (let d = 24; d <= 104; d += 6) {
        const px = self.x + dx * d, py = self.y + dy * d, t = kTile(arena, px, py);
        if (t === 1) return null;
        if (t === 2) return Math.atan2(py - self.y, px - self.x);
      }
      return null;
    };
    if (locked && locked.d < 280) brickAim = checkB(locked.aim);
    if (brickAim === null && goalD > 55) brickAim = checkB(Math.atan2(memory.goalY - self.y, memory.goalX - self.x));
  }

  let fire = false;
  const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, selfR + 2, null);
  if ((self.cooldown || 0) <= 0.034) {
    const bounceOk = trNow.bestId >= 0 && (trNow.minB === 0 || trNow.firstWall > 32);
    if (trNow.bestId >= 0 && trNow.bestD <= trNow.bestR - 1.2 && trNow.bestTime < bulletLife - 0.08 && bounceOk) {
      fire = true;
    } else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.055) {
      fire = true;
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 80)) outAim = brickAim;

  const curAngle = self.angle || 0;
  const diff = kw(steerAngle - curAngle);
  const turn = kc(diff * 3.5, -1, 1);
  let move = kc(0.72 + 0.28 * Math.cos(diff), 0.62, 1);
  if (tick < memory.escapeUntil) move = 1;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };

  if (!say && tick === 2) say = '六席补防，暗号照打';
  const kills = self.kills || 0;
  if (!say && kills > (memory.prevKills || 0)) say = '收一辆，守点不追';
  memory.prevKills = kills;
  if (say && say.length <= 24) out.say = say;
  return out;
}
```