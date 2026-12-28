## RAW COT 原始思考链

The user wants me to write a review and a full bot.js controller for round 5 (squad2, 6v6 koth, 4 maps, no shrinking). I should not call tools. I need to deliver:

- ## 复盘与思考
- ## 战术笔记 (optional full text)
- ## 赛后发言
- Complete javascript code block.

Let me think carefully about design.

Game: squad2 6v6, maps #0 十字要塞, #1 砖墙迷宫, #2 空旷狙击场, #3 四象限据点. No shrinking. Hill (据点) radius 92, moves every 18s, target 100, +10 points/sec for sole team occupancy. Team scores: hill.teamScores[self.team], personal hill.scores[self.botId]. Hill shifts every 18s. Bullets bounce 1, damage 14, cooldown 0.82, speed 105 tank, 360 bullet. Vision full.

Scoring: kills +3, damage 100 → +1, hill personal 25 → +1. Win team +5, survivor +1.

Our role: third seat on blue team, "随霓虹封上口" — with Neon sealing the upper approach. Captain's plan: Astra + Neon alternate on hill; 3rd (us) upper flank/seal; 4th lower seal; 5th with captain focus fire in hill; 6th wide route. Radio code words: 红 = focus lowest HP in hill; 顶 = high HP enters first, low HP retreats; 断 = nearest teammate rush hill to stop enemy scoring; 转 = 3 seconds before shift, flankers collect.

Need to implement in bot.js respecting hill mechanics, team awareness, ally coordination via say (max 24 chars), reading allies' say.

Key change from previous boss bot: now hill mode. Prior bot was designed for boss hunting with zone shrink, enemy targeting valued boss, etc. Need to rewrite for koth: hill objective priority, staying in hill, shooting enemies visible, avoiding enemy fire, collecting pickups, moving to next hill location when shifts.

Let me think about arena and hill. state.hill: {active, x, y, radius, ownerBotId, ownerTeam, contested, scores, targetScore, nextShiftTick}. Hill shifts every 18s = 1080 ticks. nextShiftTick gives tick of next shift. On shift, new location random? In KOTH, hill positions likely cycle among predefined spots (map-specific). We don't know next hill location before shift? The state gives current hill only; nextShiftTick tells when. We can't predict next position, so pre-position when 3 sec before shift: "转" — flankers should be near center? Hmm. Actually likely hill moves to another predefined point, maybe random. Best to be near hill center or safe area, then react quickly.

Strategy for us: since we are 3rd seat, assigned to seal upper approach with Neon. But implementing exact role coordination in code: we can aim to be in/around hill, prefer positioning at upper side of hill (north, y smaller) within hill radius so we contribute to hill score and can engage. If enemy near hill, focus fire (lowest HP within hill) per captain. We should also enter hill when needed and ally not in hill. Actually simpler: prioritize being inside hill whenever possible while safe; if hill contested or enemy nearby, fight. That both secures points and follows "封上口" (hold upper edge inside/near hill).

Since team hill scoring: sole team in hill gets +10/sec (only one team in hill). If contested (both teams), no points. So need to clear enemies from hill. Our bot should:
1. Determine hill center/radius, nextShiftTick.
2. Movement target:
   - If we are assigned "upper seal": a point at hill center offset toward north (y - radius*0.45), slightly inside radius. But also should respond to nearby pickups and avoid danger.
   - If 3 seconds before shift (nextShiftTick - tick <= 180), move to hill center or nearby predicted; since new hill unknown, maybe stay central. Actually nextShiftTick may be exact; at shift, hill teleports? Need to know KOTH mechanics: "团队据点初始在场心，半径 92px，每 18 秒转移。" Likely moves to a new location (maybe random among candidate points). At the tick of shift, new x,y appears in state, so we can just head there. "提前3秒转点" from captain means pre-position toward center/next area. We can move to hill center 3s before shift if we're outside; if inside, maybe move to center (to minimize distance to any new position?). Hmm, pre-positioning toward map center may help. But maps differ. Better: when next shift within 3s, move toward current hill center if not already near, stay there; after shift immediately route to new hill.

3. Combat: direct fire at enemies with line of sight; prioritize enemies inside hill / lowest HP / threatening; lead shots; avoid firing if friendly blocks? No friendly fire so bullets pass through allies (同队免友伤 — probably bullets don't damage teammates, may pass through? unclear whether bullets collide with allies; likely they don't damage but maybe still collide? Safer: avoid shooting through allies if bullet collision blocks; but likely friendly bullets pass through. We can still check path for enemies. Actually "同队免友伤" means no friendly fire damage; maybe bullets don't collide with teammates at all. Fine.)

4. Dodge incoming bullets: reuse threat trace and evasion.

5. Avoid getting stuck, handle bricks (shooting bricks to open path if no target), pickups useful.

6. Radio: send short messages at key moments: e.g. at tick 1 "三席封上口，占点优先" maybe. Captain's code words: "红" "顶" "断" "转". We can use say on events: when enemy on hill low HP -> "红"; when we're low HP and need relief -> "顶"; when enemy holds hill -> "断"; before shift -> "转". Max 24 chars each time, say maybe sent once per event with cooldown (speechTime). Since say broadcasts over vehicle radio visible to team (allies[].say) and maybe enemies too? It says 车载无线电 say 会飘在炮塔上 — all can see. But fine, use sparsely.

We should read allies' say? Not necessary, but could react to "转" or "断" — maybe simple.

Need robust code with no external deps. Single think(state, memory).

Performance: 16ms per frame. Previous code simulates 40 steps per bullet threat, candidate evades 17*2 * 40 steps, A* grid 504 cells. Should be fine (<16ms; avg 0.54ms previously, good).

Let me design fresh bot, reusing solid utilities from previous code (grid, collision, A*, smoothing, bullet trace, evasion, turret aiming, bank shots, brick breaking) but adapting target selection and goal for hill.

Important: actual map layouts unknown to me at code time but grid passed at runtime. Need generic movement with A* avoiding walls, plus local steering. Reusing previous A* + path smoothing + unstick + evade is good.

Let me think about potential issue: previous code had `maxBounces = rules.bounces !== undefined ? rules.bounces : 3` — now bounces=1. Bank shots allowed. Direct shots need clear path. Brick wall: bullets absorbed by bricks. findBrickAttack handles when no direct LOS; but if brick between us and enemy, shooting brick breaks it (3 HP, each bullet -1; actually brickMaxHp 3, so 3 hits). Good for opening paths; can also route around via A* (blocks bricks). A* treats brick as blocked. Should we treat bricks as passable with higher cost? Opening walls might help, but shooting brick takes time/cooldown that could be used on enemies. For pathing, treat bricks blocked mostly; if trapped, unstick. In 砖墙迷宫 brick corridors; maps might have bricks as cover. Using A* with bricks blocked is okay; if no path to hill, could shoot brick. Maybe fallback: if path not found, aim at brick toward goal. Hmm. Could be complex. Let me consider 砖墙迷宫: lots of brick walls maybe destructible; A* blocked could still find path if maze has openings. Probably designed traversable without breaking. But to be safe, A* could allow brick traversal at cost ~6 plus hazard? Moving through brick isn't possible until broken, so path through brick requires shooting it. Hard. Alternative: A* allow bricks as passable with high cost, then when path's next tile is brick, shoot it. That could help break through walls to hill quickly. But might waste time if long brick wall. Let's add moderate: treat brick as passable cost 5 (vs steel 99) and if path requires brick cell, aim to break it if no enemy target. But A* path smoothing must not smooth through blocked cells; smoothing uses segClear with blocked, so it won't. Nav toward brick cell: node is brick center, navDesired points at it; when reach adjacent, path node still blocked; force break via firing at brick. This adds complexity; maybe use blocked as is plus a fallback "break brick toward hill if no path". Simpler: run A* twice — first with bricks blocked; if null, run with bricks passable cost 4. If second path's next node is blocked brick, we need to shoot it. We can handle navigation: if next node tile is blocked brick, stop and aim at brick center (turret aim), fire. Since bullets damage brick. Let's implement a `brickTarget` when navigating through a brick cell. But this might accidentally keep shooting bricks instead of enemies; prioritize enemies when clear.

Could skip; map likely navigable. But 砖墙迷宫 maybe maze of bricks, still corridors. I'll include simple brick-break fallback without overcomplicating: if no path found, or if goal unreachable? Eh.

Actually, a simpler approach: For pathfinding, treat bricks as blocked (as prior). If path not found, fallback nearest walkable cell toward hill might fail. Let's implement `findPath` with optional `allowBrick` parameter, second attempt allowing bricks with moveCost 4. If allowBBrick path has brick node, navigation targets that node; if within 70px and LOS to brick cell, mark `breakBrick = {x,y}` and aim/fire at it when no combat target. Good.

Hill scoring specifics: Team score increments only when sole team inside. Personal hill score distributed among teammates in hill. We want to be inside hill. Hill radius 92, tank radius 18. Being within radius (center distance < 92?) "车心入圈" — center inside circle. To safely count, keep distance < radius - 8 maybe. Hill offset position for upper seal: center at (hx, hy - 40) and inside. But combat positioning: enemies will shoot; being in hill is priority; dodging bullets may move out temporarily. Eval trajectory should penalize being outside hill while hill active and not near shift? Add hill objective reward to movement evaluation: candidate goals scored by proximity to hill, being inside hill gets bonus; also danger penalty. But if hill is contested with multiple enemies, standing in hill is deadly; need balance. We have 6v6; our team should contest. Captain wants us on upper flank. Let's set tactical candidate scoring focused around hill: candidates ring around hill (radii 0.35R, 0.75R inside) and maybe upper positions; plus pickups. Score based on:
- inHill bonus (large)
- distance to preferred offset (upper) small
- danger, enemy LOS, enemy proximity
- teammate spacing (avoid stacking? allies can overlap? separation maybe pushes? Not necessarily. Spread out.)
- health considerations: if low HP, stay slightly back/outside? Captain: "顶" high HP enters first low HP retreats. So if hp low (<45), prefer ring near edge / behind cover, still maybe within hill if safe; if high HP (>60), prefer inside. Also if another ally already inside and we're low, can give space. But personal hill score only counts if inside; team needs at least one. We'll implement weighting: low HP increases danger aversion and prefers hill edge/cover slightly outside or behind; not too far.

Also hill ownership/contested state helps: if hill.ownerTeam === me.team and not contested, we can hold inside (spread). If contested, need fight/shoot; movement can still stay in cover near hill.

Combat targeting:
- Enemies in hill get priority (multiplier).
- Lowest HP enemy in hill if "红" focus; but each bot acts independently; we can add value for low HP.
- Enemies close/threatening.
- Kill potential bonus.
- Direct shot with p estimation.
- Bank shots if clear not available (1 bounce). Bank shots can hit enemies behind walls. Keep from prior code, but careful not to waste. p threshold.

Movement versus aiming turret independent. Chassis navigation handles path, evasion overrides when needed. Turret tracks target.

Radio messages: Need concise and useful. Use memory.sayCooldown or check tick. e.g.:
- tick 1: "三席封上口，占点优先"
- when we enter hill? maybe "上口就位" 
- when enemy on hill alone (enemy team holding): "断" + maybe location? 24 char max.
- when hill shift imminent: "转"
- when low hp: "顶"
- when focusing low hp: "红"
Keep messages short; avoid spam (min 180 ticks between say). Maybe use say only a few times per match. The instructions: "请将队长最终分工、集火和无线电约定落实到 bot.js" — need implement radio conventions. We can set say messages triggered:
  - tick 1: role.
  - when hill contested and we target low HP enemy: "红" maybe combine "红 集火低血".
  - when hp < 35: "顶 我低血接力" (asks high hp to take over) — but "顶" means high血先入低血再撤. We can announce low health.
  - when nextShiftTick - tick <= 180 and not yet said: "转 三秒换点".
  - when enemy inside hill and we're approaching: "断 上口压进".
That's fine. Also reading allies' say: if ally says "转", update? Not needed because nextShiftTick known. Might use ally say to pick focus target? Hard. Skip or minimal.

Need to ensure tick in squad2: hill exists. Map index 0-3; each match 90s max. target 100, 10/s → 10 seconds to win if solo. So matches may end quickly (maybe <30s), but could contest. Hill shifts every 18s; if no one gets 100 before shift, new hill position. So movement must be fast to hill at start.

Initial spawn: blue/red east/west mirror. Where are spawns? Probably sides. Need to get to hill center (560,360) initially. A* handles. At tick 0 initial spawn might have walls; pathfinding works.

Let's think about map 2 空旷狙击场 (open sniper field): open field with maybe some obstacles; long distances. Bounces helpful. Map 3 四象限据点 (four quadrant stronghold). Hill moves among quadrants maybe. Our route should follow.

Performance of candidate selection every 8 ticks: previous code planned every 8 frames with A*; avg 0.54ms fine. We can keep 8 or 10. Need path smoothing good.

One key thing: previous bot had a bug? In unstick, turn uses chassisTarget; okay. Evasion sim uses `turnRate = 3.8` but actual turn rate max 3.8 rad/s, and code uses `turn = clamp(diff*3.2,-1,1); th += trn*turnRate*SIM_DT` correct. Movement speed 105; sim uses tankSpeed*ss*mag. Need to account for boost/mud; terrainSpeedAt does. Good.

Now let's design new functions carefully.

State fields:
- self: id, botId, team, x,y,vx,vy,angle,turretAngle,hp,maxHp,shield, cooldown, etc.
- allies: alive teammates (not self) with same info incl say.
- enemies: visible alive enemies (full vision, so all alive enemies presumably).
- hill: {active,x,y,radius,ownerBotId,ownerTeam,contested,scores,targetScore,nextShiftTick}
- pickups: visible pickup list (x,y,type). full vision? "炮弹和道具按视野可见" but vision=0 means full map, so all visible.
- zone inactive (shrinking false) — zone might still be present? zone.active false? In no shrink, zone maybe {active:false,...}. We should not apply zone constraints when zone.active false. Important! Previous bot used zone for safe region; in squad2 no shrinking; zone could be inactive or huge. Must check `zone.active`. If inactive, ignore zone damage entirely (no zone damage). Use hill instead.

Check rulesVersion changes; reset transient on tick 0/map change/rulesVersion change.

Map dimensions and grid same.

Let's structure:

Constants:
- T_STEEL etc.
- hill H: hx, hy, hr, active, contested, ownerTeam, nextShiftTick.
- If hill undefined/inactive: fallback center (W/2,H/2), radius maybe 92.

Role: "upper seal" relative to hill: preferred point = hill center + (0, -0.42*hr) maybe plus x offset slight toward our approach? "上口" means upper entrance. Since hill moves, upper side always north (y smaller) in screen. Use offset (0, -hr*0.38). When spawn side may vary (east/west), still upper entrance north. Captain assigned us specifically "走上路封上口"; okay.

But at shift, "转": if time to shift <= 3s, we might reposition toward center of hill or stay; hill moves to new pos at nextShiftTick. Let's see: nextShiftTick might be absolute tick (0-indexed). timeToShift = (nextShiftTick - tick) * dt. If <= 3 and >0: goal = current hill center (or slightly above center) to be ready. If hill inactive? hmm.

Hill shift might change both center and radius? radius fixed 92. Fine.

Objective/pickups:
- Pickups: heal useful if hp < maxHp; shield value if no shield; rapid value cooldown reduction. But in koth, staying in hill earns score; venturing far for pickup might not be worth it except heal. Limit pickup distance maybe 260 from hill or 320 from me, and value. Also initial pickups at (560,360) repair, (220,360) shield, (900,360) speed. Hill initially center (560,360) — repair pack is right at hill! So everyone contests repair at start. We should go hill; pickup heal only if hurt (not at full). At start full HP, ignore heal; head hill. Shield at 220 is far left (if spawn west maybe near). Speed at 900. We prioritize hill; only grab shield if on the way and close (<140) maybe. Actually initial shield/speed are 340px from center; with hill at center, going for them loses hill time. But maybe if spawn is near them (spawn west = near 220 shield), grabbing shield on the way to hill is good. Our pickup scoring with distance and value can decide. Need to ensure not diverting too far: penalize pickup distance from hill and only consider if within ~220 of current position and path to hill similar. Let's set pickup candidate only if dist < 200 and not too far from hill (dist to hill center < hr + 160) and value - opportunity cost. Heal useful when hp<75; if hp<45 value high. Shield if none value 30; rapid value 25. Goal scoring competition: hill candidate score baseline includes large bonus for being in hill; pickup needs high score to override. Let's define explicit candidate scoring with hill component rather than separate if/else priority.

Movement planning approach:
- Build candidate set each plan:
  - If outside hill influence: goal = point inside hill near preferred offset (or center) — direct routing.
  - If inside or near hill: candidates:
    - Hill ring points at radii [0.25,0.55,0.82] × hr around hill center at 16 angles, scored with tacticalScore including hill objective.
    - Preferred upper point inside hill (hx, hy - 0.42hr) maybe.
    - Pickup points with value threshold.
    - Cover positions? tacticalScore considers LOS/danger block.
  - When timeToShift <= 3s: candidates near current hill center (still use tactical but hill center bonus).
  - Danger map from incoming bullets and enemy firing lines (as before), updated each frame.
- A* path to chosen goal, smooth.

But note: when hill is at a location, moving directly toward it might pass through whole map; path plans every 8 ticks based on goal maybe changing due danger. Tactical candidates based on current position? We consider only angles around hill and pickups; A* from me to candidate each time (expensive if many candidates? We only A* to best goal, scoring candidates cheap with fastLos samples). Previous did that. Good.

Need ensure candidate points are not blocked and reachable; nearest walkable. `addCand` snaps to nearest walkable cell. For outside-hill direct goal, need snap nearest walkable cell near preferred point. Use nearestWalkableCell.

Tactical scoring for koth:
```
function tacticalScore(px,py,idx,prevTac) {
  dSelf = dist(me -> point)
  s = -dSelf*0.004
  // hill value
  dHill = dist(point, hill)
  if (dHill < hr - 6) s += hillActive ? 26 : 0; // huge in-hill bonus
  else if (dHill < hr + 18) s += 12;
  else s -= Math.min(dHill-hr, 200)*0.08;
  // preferred upper position
  s -= dist(point, prefPoint)*0.03  // preference
  // low hp: avoid being deep in hill? adjust
  if (hp < 40) {
     // prefer edge/rear cover: reduce inHill bonus? or add danger aversion
     if (dHill < hr*0.5) s -= 3;
  }
  // danger
  s -= Math.min(danger[idx]||0,10)*0.4;
  // enemy proximity, LOS etc (like tacticalScore before but focused around hill)
  ...
  // teammates spread: distance to allies? avoid crowding same point; if ally within 40, penalty
  // walls/openness
}
```
The bonus must not make bot suicide: danger penalty can outweigh by max 4? danger[idx] around 10*0.4=4, crowd etc. Bullet avoidance separately via evade; but goal selection inside hill with enemies shooting could cause deaths. We can scale hill bonus by safety: if many enemies alive and close? Let's think: Hill scoring requires standing in circle; enemy fire 14 dmg per hit, 0.82s cooldown, so 100 HP = ~7 hits = 6s if all hit. Our evasion should dodge. Staying in hill earns 10 pts/sec team; 10 seconds wins. High reward. We should stay unless HP low. For low HP (<40), maybe reduce inHill bonus so we retreat slightly to heal/cover, while other teammates hold. But personal contribution also matters; team scoring matters more. Let's set:
```
inHillBonus = 22
if (hp < 35) inHillBonus *= 0.35? 
```
But if everyone low, no one holds. Better: only one/two low should retreat; others hold. Since we can't coordinate perfectly, use hp threshold: hp<34 reduce to 8, so prefer hill edge/nearby cover. hp 34-55 bonus 16. Good.

Also contest state: if hill currently owned by enemy and no allies in hill, entering is critical. Our bonus stays high.

Crowding: allies within 50px penalty; spread around hill. Use all allies alive (state.allies). Also avoid ally target? no.

Openness: check 8 directions for walls as before, helpful in maze.

Prev commitment bonus: if prevTac within 60, +1.5 to avoid jitter.

Enemy LOS penalty: if candidates exposed to many enemies; but inside hill may necessarily. Keep mild: if LOS from enemy and enemy turret aimed toward candidate, penalty. Use fastLos. We want some cover in hill. In open field no cover; fine.

Danger map: from bullet threats and enemy turret lines. Same as before.

Pickups scoring:
- Only consider if within reach:
  - heal: missing hp; value = min(missing, maxHp*0.4) * weight; if hp<50%, add urgency. If hp==100 ignore.
  - shield: if no shield and (hp <= 85 or enemy near?) value 22; if shield exists ignore.
  - rapid: value 18 if cooldown not rapid; maybe not worth leaving hill unless close. In koth DPS; but stay.
- Need to compare with hill goal scores. Instead of separate bestScore structures, keep tactical scoring scale. Let's make pickup score similar to tactical candidate score: base = pickupValue*0.8 - dist*0.05 - distToHill*0.05 - danger*0.4 - risk enemy proximity. Hill tactical scores around 20-30. Pickup heal when low: missing 50*0.8=40 plus urgency; can beat. Shield value 30*0.8=24 - dist penalties; at spawn near shield 140 away? -7, dist to hill 340 *0.05=-17 → 0; so won't divert to shield at 220 if hill is center (dist from 220 to center 340). Good. If spawn near shield, could grab along way? Path from spawn to hill might pass; dist from hill penalty still applies, so likely not. Maybe shield worth grabbing if close to path: reduce dist-to-hill penalty to 0.02. Then 24 -7 -6.8=10, still less than hill score. Fine, prioritize hill.

Actually at tick 0, hill goal from spawn: tactical candidates only around hill with scores? If we restrict candidates to hill area and scoring includes -dSelf*0.004, nearest hill point gets best. That works: at spawn far away, all hill points get -dSelf*0.004; nothing else? We should include direct approach point = nearest point on hill edge toward me to get there fastest. Candidate ring includes radius 0.82hr at 16 angles; the near-side point is good. Also score inHill bonus requires inside hr-6; all ring points inside; near-side ring with dist to hill center 75 <86 gets bonus. Best chooses near side due less distance. Then A* goes there. Good.

When hill shifts, next tick plan sees new hill center; candidates around new hill; goes. Good. Candidate ring radius 0.82*92=75 inside; tank radius 18, center at 75 from hill center is safely inside (75<92). Good. Upper preferred offset at 0.42*92=39 from center, inside.

Time to shift: if nextShiftTick - tick <= 180 ticks, "转": prefer positions near current hill center? But new hill unknown; staying in current hill still earns points until shift, and after shift we head to new. If we move to center 3s before shift, might reduce coverage/cover. Captain said "提前3秒换点接力" and "转" 换点前3秒侧翼先收. For us as flanker, "侧翼先收" means before shift, pull off hill to a safe staging spot? Hmm. We can interpret: when <=3s to shift, stop pushing deep, move toward hill center/edge ready to rotate; maybe we can simply boost hill center preference slightly. Not critical. Let's implement: if timeToShift <= 180 ticks (3s), add tiny bonus for being within 60px of hill center (central staging) and add say "转". Then at shift, new hill handled. Actually moving to center puts us farther from new hill if new hill is on edge; but unknown. Fine.

Also note nextShiftTick might be 0 or undefined when inactive; guard.

Combat value:
Priorities:
- Enemy inside hill: bonus e.g. +25 (they're blocking our score; also kill removes contest). `enemyInHill = dist(e,hill) < hr + 10` (or <= hr).
- Enemy owner? same.
- Low HP bonus: if ehp <=14 +30, <=28 +16, <=42 +6; in hill maybe more.
- Threat: targeting me and cooldown ready +12.
- Distance: value = 45 - dist*0.05 + ...
- Team focus: allies' say "红" maybe if currently active says include 红, then prioritize low hp globally; we already prioritize low hp in hill. Can check allies speechTime maybe not necessary.
- Enemy near hill radius +120 gets moderate bonus 8.

Aim: intercept time with enemy velocity; kLead maybe 0.95 at close, 0.85 longer. Bullet speed 360, target speed 105. Intercept time exact works if target constant velocity, but bots change direction; use kLead 0.9? Prior code used 1.0/0.95/0.86 and achieved 29% hit. Enemy bots also move erratically. We can use intercept time with factor 0.9 close, 0.8 far. Hmm. Prior data: hits 29.32%, 95 hits/324 shots, so firing too often? pMin thresholds. Improve hit rate: require clear LOS, tighter tolerance, only fire when aligned; cooldown 0.82 means max ~5 shots per 4s. Total 90s; 324 shots across 13 matches = 25 shots/match; with cooldown 0.82 over ~46s = 56 max, so we fired about half the time. Hit rate 29%. Some shots at distant moving targets missed. We can be more selective with p threshold and lead. But in koth, suppressive fire can still hit; damage matters. Let's refine prediction:
- Use target velocity and exact intercept, but enemies change direction often; at long range lead error. Use kLead ~0.85 for dist>250 or t>0.6, 0.95 close. Prior: t>0.75 0.70; 0.35-0.75 0.86; close 1.0. That produced 29%. Maybe distance average 245; lead factor 0.86; could be decent. The misses also due evasion. Not huge improvement possible without knowing enemy pattern. Could aim slightly ahead of velocity? Enemy bots likely move toward hill/pickups, predictable linear. Keep prior with maybe slightly better: kLead = 0.95 if t<0.3, 0.9 if <0.55, 0.82 if <0.85, 0.72 else. Also account for self velocity? Bullet velocity = bulletSpd along aim, not plus self velocity? Usually projectile inherits? The engine likely bullet velocity is pure direction speed (maybe plus vehicle? not specified: 弹速 360; probably absolute). Prior code aimed from me to intercept not accounting self velocity; fine.

- Spread/p hit probability: use error budget: post-shot bullet deviates due target acceleration. `spreadRaw = (1-kLead)*lat*t + 50*t*t + 4`; subtract targetR*0.6; p = 20/(20+spread) maybe. pMin threshold tuned:
  - close <140 and clear LOS: 0.22
  - kill shot: 0.15
  - threat: 0.22
  - default 0.32? That may reduce shots. Hit rate target maybe >35%.
  - bank shots: only if p>=0.3 or kill, because bank hard.
Firing tolerance: allow fire if aim within atan2(er*0.8, dist) clamped [0.025, 0.12]; turret turn speed 6.5 rad/s, at 60Hz 0.108 rad/frame max; tolerance ~0.05-0.1. Fine.

Direct LOS check: `bulletClear` checks bullet radius path point blocked. But bricks block; steel reflects (bounce). Direct shot should be blocked by steel too unless we plan bank. bulletClear returns false for any blocked; good. However boundaries steel reflect; direct along boundary? okay.

Bank shots: use faces for steel and maybe boundary? Prior buildFaces included boundaries as vertical/horizontal faces with lo=2 hi=H-2, yes boundaries; bounce off boundary counts? "钢墙和边界可反弹" yes. Include bricks? no, bricks absorb. buildFaces only steel faces + boundaries; good. Bank shot compute with target movement; keep prior but adjust value/p; bounce=1. Since bounces=1, bank shot works once. But ensure bank path segments don't hit bricks/steel obstacles: prior segClear(sx,sy,pre) and segClear(post,px,py) with rad 2.5. It uses pointBlocked checks along; good. Need also check the actual bounce point is on steel face, not blocked; it checks segments clear before bounce. Good.

Brick breaking fallback: when no direct/bank target, pick brick between us and enemy near hill to open route? Prior findBrickAttack targets enemies behind bricks within 480; used when no shot. In koth, if enemy behind brick in hill, breaking brick is useful. Keep but prioritize enemy in hill. Also if path needs brick breaking (navigation through bricks) maybe.

Enemy bullets & threat avoidance: important. Prior evasion checks threats within 160px and simulates 40 steps * 0.0225 = 0.9s, with margin 46/54 px. Good. Need also account for new bullets each frame. In 6v6 many bullets; threat list possibly ~10-20; simulation cost fine. Evaluate all threats: prior evalTrajectory loops each threat and 41 steps → 20*41=820 ops * 34 candidate trajectories = 28k, fine. Danger map storing tr arrays ~20*41 fine.

Should evasion consider that leaving hill loses scoring? evalTrajectory didn't include hill; it should maybe penalize leaving hill lightly, but survival first. Add: if hill active and trajectory point outside hill, small penalty? If bullet forces dodge, taking 14 dmg vs losing 0.2s*10 pts (2 points team) — dodging worth it generally, but 6v6 team points matter; tank death costs 3 enemy points + time. Dodging outside briefly is fine. Don't penalize hill exit in evasion; maybe add small penalty for distance from hill? Already base nav trajectory heads toward hill; alternatives only if needed. In `evalTrajectory`, compare base vs candidates; if base is safe enough, no evade. If base dangerous, evade may step out; okay.

Threat prediction accuracy: trace bullets with SIM_DT 0.0225, 40 steps = 0.9s; bullet speed 360 → 324px; threatRange = 360*0.9 + 105*0.9 + 90 ≈ 508.5. Good. Need include bounces: traceBullet handles current bouncesLeft from bullet.maxBounces and bounces; uses blocked tile map. Good. But when bullets reflect off steel, trace simulation must correctly handle when moving diagonally hits corner; prior logic approximate but adequate. Note bug: in traceBullet, after bounce xs[i]=x, ys[i]=y (old position) and next step from old x,y with flipped velocity; okay (loses small step). Acceptable.

Danger from enemy turret lines: adds threat even when enemy might not fire; good for movement.

Unstick: keep from prior; adjust navDesired. Good.

Stuck detection uses moved < 0.22 per frame while move >0.25; at 60fps full speed moves 1.75px/frame; so 0.22 means truly blocked. Fine.

A* path smoothing: tank radius clearR = tankR-1.5=16.5; uses circleBlocked. Good.

A* hazard: include hill? We want path avoiding enemy bullets/danger; danger map included; enemy proximity; add hill attraction? Not needed for path cost since target is hill. But hazard from enemies near path; prior if d<58 adds. Could add avoid allies? no.

Navigation through brick fallback? Let's think map #1 砖墙迷宫. Bricks HP 3; if maze corridors are brick walls, A* treating them blocked should still have corridors (likely empty corridors among bricks). If fully enclosed by bricks? unlikely. We can implement allowBrick fallback path if no path with blocked; if using allowBrick, still need shoot the brick. Let me add minimal support:
- `findPath(sx,sy,tx,ty, allowBrick)`: blocked check for brick depends: if allowBrick then brick passable with moveCost 3.5; steel 99; etc.
- In A* neighbors skip blocked only if (definitely blocked), i.e., steel/brick when !allowBrick.
- After plan, if path exists and next node cell tile is brick (blocked in standard map), then set memory.breakBrickTarget = {x,y}; navigation navDesired toward it, stop within 80? In main loop, if memory.breakBrickTarget and navDist < 90 and no fire combat target, aim at brick and fire. But turret aiming logic currently chooses best enemy/brick target. We can set a brickBreakAim option when no best target: aim at brick center, fire if aligned and within 80? If bullet path from me to brick clear (except brick), yes. Need check bulletClear to brick center returns false because brick itself blocked; use segClear stopping before brick: check path to point just before brick. Easier: use findBrickAttack-like check: aim angle at brick center; fire if aligned and dist < 120. Bullet hits first blocked tile, which is brick. But if another brick earlier, also fine (breaks wall). If steel earlier, bullets bounce; check line-of-sight to brick center excluding last tile? Implement `clearToBlock(x1,y1,x2,y2)`: step until blocked and verify first blocked tile is brick. Simpler: sample from me to brick with 6px; if first blocked encountered is brick within 6px of target tile, good. We'll do.

But is this overengineering? It could help in brick maze. I'll include but keep simple: only use allowBrick path if no brick-blocked path found, and then aim at the next brick cell when close (<140) and no enemy direct target. Also if brick cell is next but we haven't broken it, navDist small causing stop; force navDesired toward it; fire breaks after 3 shots (2.46s) — might be okay. Could choose alternate path if available. Fine.

Hill candidate addCand: previous code snapped blocked candidate to nearest walkable and required dCz<=safeR+... For hill, require candidate center distance from hill center <= hr - 2? For ring 0.82hr = 75 < 92; snapping might shift. Don't strictly require inside because if hill area contains walls, some points blocked; snapping can pick nearest walkable maybe outside hill. Allow up to hr + 4? We want any walkable inside hill; if hill center has walls? Hill placed on walkable? Probably. AddCand snaps up to 2 cells; then scores. Should we filter candidates beyond hill + 10? We can allow points within hr+20; scoring prefers in-hill. But if entire hill area is walled/steel? Then must stay at edge. So allow up to hr + 30; still score. Also add nearest walkable to hill center explicitly. And if player is outside, ring candidates all around; good.

For each candidate cell, seen[idx]. 3 radii*16 angles = 48 candidates + center + preferred upper + pickups. fine.

Pickup candidate selection integrated:
```
for pickups:
 val = pickupValue(p)
 if val <= 0 continue
 ed = dist(me,p)
 if ed > 420 continue
 // don't chase if far from hill unless heal urgent
 let dh = dist(p,hill)
 if dh > hr + 180 && !(p.type==='heal'&&hp<50) continue
 let sc = val - ed*0.045 - Math.max(0,dh-hr)*0.06 - min(danger)*0.6 - enemy proximity penalty
 // compare against best; but tactical scoring values maybe different scale
```
We need unified scoring. Let's normalize tactical score to about -50..+50, pickups similarly. Let me define tacticalScore carefully:

```
function tacticalScore(px,py,idx,prevTac) {
  let s = 0;
  const dSelf = hypot(px-me.x, py-me.y);
  s -= dSelf * 0.02; // up to ~ -12 for 600px, -4 for 200px
  const dH = hypot(px-hx, py-hy);
  const inside = dH < hr - 5;
  let hillBonus = inside ? 34 : (dH < hr + 14 ? 18 : Math.max(0, 24 - (dH-hr)*0.12));
  if (hp < 34) hillBonus *= 0.35; else if (hp < 55) hillBonus *= 0.75;
  s += hillBonus;
  // upper seal preference: prefer around upper point slightly
  const upperX = hx, upperY = hy - hr*0.42;
  const dUp = hypot(px-upperX, py-upperY);
  s -= Math.min(dUp, 140) * 0.06; // small: -8 max
  // shift staging
  // danger
  s -= Math.min(danger[idx]||0, 12) * 0.55; // up to -6.6
  // terrain
  if mud s-=1.5; boost s+=0.6;
  // enemies
  let near=1e9, crowd=0, losCount=0, losPen=0;
  for enemies hostile:
    d = dist(e, point)
    near=min
    if d < 240: crowd += (240-d)*0.02 // up to 4.8
    if d < 420:
       if fastLos:
          losCount++
          if d<240: losPen += (240-d)*0.015 // up to 3.6 each
          et = e.turretAngle; toCand=atan2(py-e.y,px-e.x)
          if |norm(et-toCand)|<0.3: losPen += 2.5
  s -= crowd; s -= losPen;
  if near < 130: s -= (130-near)*0.22; // don't hug enemy
  else if near > 300: s += Math.min(2,(near-300)*0.01)
  // LOS count moderation: being completely hidden good but in hill maybe impossible
  if (losCount === 0) s += 1.5;
  else if (losCount === 1) s += 1.0;
  else if (losCount >= 3) s -= (losCount-2)*1.2;
  // openness
  open count 8 dirs; if open<3 s -= (3-open)*3; s += min(open,6)*0.15;
  // allies spacing
  for allies: if within 46: s -= (46-d)*0.12; // up to 5.5 near
  // contest: if hill.contested and we are inside, slight extra? maybe no
  // prev stability
  if (prevTac && dist < 70) s += 2.0;
  return s;
}
```
Scale: in-hill ~34, distance penalty for 200px ~-4, upper preference -0..-8, danger -up to 7, enemies etc. Good. Preferred upper: if candidate at upper point, dUp 0 → bonus 0; elsewhere up to -8. That gives upper bias. In hill radius 92, moving from upper (y-39) to lower (y+75) distance 114 → penalty 6.8. Upper position also maybe exposed; but captain assigned upper. Fine. If hill shifts, same relative north.

What if enemies at upper entrance, then crowding/danger may push to another point inside hill; acceptable ("封上口" ideally fight at upper).

Pickup score compute similarly using `tacticalLike`:
```
function pickupScore(p,val,ed,dh,idx){
  let s = val*1.15 - ed*0.03 - Math.max(0,dh-hr)*0.08 - Math.min(danger[idx]||0,10)*0.6;
  // if pickup inside hill/close to hill, no penalty
  // enemy proximity
  let minE=...
  if minE<80 s-=16; else if minE<150 s-=7;
  // hp low urgency
  if (p.type==='heal' && hp<45) s += 12;
  return s;
}
```
Values: heal missing hp e.g. 40*0.4? Actually heal restores 40% max = 40 hp. Value in points: hp resource worth maybe 0.5 each? If missing 40, value = min(missing,40)*0.9 = 36; *1.15=41; minus dist penalties. In-hill 34 so low HP will grab heal nearby. If hp 100 missing 0 → value 0 skip. If hp 80 missing 20 -> value 18*1.15=20.7; minus dist - maybe won't leave hill (34) unless heal inside hill or near. Fine.
Shield value: blocks one shot 14 + survivability; value maybe 22 → 25.3. If no shield. If shield already 0? self.shield maybe remaining blocks? Spec "shield 抵挡一发且不叠加" maybe self.shield is count or HP? In prior, pickups shield 10 times; pickupValue checked (me.shield||0)>0. Probably shield numeric count or timer. Keep same check `(me.shield||0) > 0` skip.
Rapid value 20 if cooldown not rapid; if me.rapid >0 skip. *1.15=23. Modest.

Pickup may be inside hill (repair initially center): if hurt and hill center, score high; fine.

Now dynamic goal planning: previous plan() if distC > zr-14 used zone; else pickups/tactical. For hill, always use candidate approach (including being outside). A* handles long path. But scoring candidates includes -dSelf and hill bonus; all candidates around hill; if spawn 400px away, best is near-side ring point (inside hill) because all get 34 in-hill bonus, nearest ring is chosen. Good. Ring at 0.82hr may not align with route; path smoothing/A* reaches it. Direct approach to nearest hill edge point may shave seconds: add candidate at point along line from hill center toward me at distance hr-10. That's the nearest inside point. Since candidates include ring at angles 16 directions, nearest might be 11.25° off; close enough. Add explicit near point for responsiveness:
```
const angMe = atan2(me.y-hy, me.x-hx);
addCand(hx+cos(angMe)*(hr-10), hy+sin(angMe)*(hr-10));
```
But tacticalScore upper preference etc. Near side wins distance. Good.

When outside hill and time to shift <=3s? Still head to hill; maybe skip if too far? Keep.

Now A* target cell center: smoothPath yields cell centers; if goal is hill point, fine.

Potential issue: navigation near walls with tank radius 18, tile 40; grid cell centers allow clearance? Corridor width 40 if one empty tile; tank diameter 36 → fits with 2px each side; circleBlocked tankR-1.5=16.5 at center: half tile 20, distance to wall 20 >16.5, fits. Good. Smooth path clearR 16.5 ensures. Tight. In corridors with radius 18 actual, 2px margin; moves okay maybe sticky; unstick helps. Prior stuck 1.9% with radius maybe similar. Fine.

But our goal cell might be near wall; smooth path clearR tankR-1.5 =16.5, if cell center near wall 20px, clear. Good.

Turret aiming logic details:

Compute best target each frame:
```
let best = null;
for each enemy hostile:
   dx,dy, dist
   ehp, emax, shield, radius
   inHill = hypot(e.x-hx, e.y-hy) < hr + 6
   toMe = atan2(me.y-e.y, me.x-e.x)
   et = e.turretAngle ?? e.angle
   threat = abs(norm(et-toMe)) < 0.30
   lost = emax - ehp
   let value = 42 - dist*0.045 + (inHill ? 26 : 0) + lost*0.18;
   if (ehp <= 14) value += 26; else if <=28 +14; else if <=42 +6;
   if (e.shield>0) value -= 6;
   if (threat) value += 10; if threat && cooldown<=0.12 value += 5;
   if (dist<150) value += 6;
   if (aimTargetId===e.id) value += 10;
   if (ally targeting? no)
   // near hill but not in: +6 if dist to hill < hr+90
```
Maybe value for enemies in hill huge; but if enemy in hill behind cover, no direct; bank maybe.

Intercept:
```
t = interceptTime(e.x,e.y,evx,evy,me.x,me.y)
kLead based on t; also if enemy in hill and likely stationary? no velocity available speed 0 -> v 0; lead none. Good.
tx,ty
clear = t>0.02 && t<1.6 && dist <= maxRange (e.g. 620 open; bullet life 5s; but accuracy drops) && bulletClear(...)
```
MaxRange: open field maybe 600; further accuracy low; but suppression? threshold handles p. Let's allow up to 600 for direct. p:
```
spreadRaw = (1-kLead)*lat*t + 45*t*t + 5;
spread = max(0, spreadRaw - radius*0.6);
p = clamp(18/(18+spread), 0.02, 0.95);
```
For stationary target, lat 0, spreadRaw=5, radius 18*0.6=10.8 => spread 0 → p=0.95. That's overconfident because enemy may change direction; but if stationary (v~0), lead zero and direct aim at current pos; enemy might move next. Add base error 10px due latency/change: `spreadRaw = 8 + ...`; then spread ~0 after radius? 8-10.8 <0 → p=0.95 still. Radius 18 means bullet within 18px; aim exactly at center, tolerance 18; high hit probability if stationary. okay, but acceleration error unknown. p high fine; we still need aim alignment.

But prior pMin 0.29 with spread formula `21/(21+spread)` where spread minus radius*0.55. Similar. Hits 29% because firing alignment and enemy movement; p estimate not calibrated. We can raise base error: `spreadRaw = (1-kLead)*lat*t + 60*t*t + 14; spread = spreadRaw - radius*0.55;` p maybe 21/(21+spread). For stationary close: 14 - 9.9=4.1 → p=0.84. Moving target t=.6 lat e.g. 50px/s? spread .14*... hmm. Fine. Threshold pMin 0.3; likely okay.

Need ensure kill shot value when ehp <= damage and shield<=0. (Shield blocks one hit and then? damage maybe absorbed entirely; so don't count kill if shield>0.) Also note damage 14, enemy hp multiples of 14 (100 → 86,72,...2). ehp <=14 means one shot kill. Good.

Direct vs bank: choose highest score. Bank p usually lower but can reach behind walls. Filter bank if direct best already strong? Scoring includes damage same; bank might have higher value target behind cover; allow if bank score > best and p>=0.32 or kill. Bank validation robust.

Firing pMin: In hill mode, aggressive to clear hill. Set:
- kill: 0.12
- enemy in hill & dist<220: 0.20
- close threat <160: 0.18
- default: 0.28
- bank: kill 0.2 else 0.38? Bank p formula might overestimate; use 0.4 to avoid waste. Hmm prior bank pMin 0.25; bank ricochet hits 13 with 282 dmg in prior; good. Set bank 0.3 (non-kill) maybe.
Tolerance for fire: `tol = max(0.025, min(0.11, atan2(radius*0.8, max(70,dist))))`. Aiming at predicted point; tolerance relative to bullet path. At 200px, atan2(14.4,200)=0.072 rad. Good.

One subtlety: when turret is turning toward target, firing only when aligned within tol; the movement/turning chassis doesn't affect turret. Good.

When no best target: fallback:
- If navigation requires breaking brick, aim at brick and fire (if aligned and close).
- Else if enemies exist within 500 but blocked by brick (and in hill priority), find brick attack target and fire to open wall. Prior code only checked if cands; use choose enemy priority by inHill + low hp; findBrickAttack checks first blocked tile along line is brick and returns angle. Fire tolerance 0.07. Only if no direct/bank shot. Good.
- Else aim turret toward hill direction or nearest enemy (for readiness). Aim angle defaults me.angle previously; maybe better aim toward nearest enemy or hill center. We can set aimAngle toward nearest enemy regardless of LOS, so turret tracks, giving faster fire when emerges. Do that: choose nearest (or highest value) enemy angle, aimAngle = atan2(e.y-me.y, e.x-me.x) (with lead? no need). This doesn't fire. Good.

Radio & team coordination:
Captain code:
- 红: focus lowest HP enemy in hill.
- 顶: high HP first in, low HP retreats.
- 断: nearest teammate rushes hill to stop enemy score.
- 转: 3 seconds before shift, flankers collect.
We implement behavior:
- Focus lowest HP in hill: target value already prioritizes low HP; if allies' say includes "红" within recent speech? Could increase low-HP priority. We can detect active ally radio messages: check allies say/speechTime? speechTime maybe remaining? We don't know; say field persists. Use memory.lastAllySay + cooldown to parse new messages. We can simply always apply low HP in hill priority (fulfills "红"). Also send "红" when an enemy in hill <= 42 hp and we're engaging.
- 顶: if my hp >= 55, prefer inside hill; if hp < 35, reduce hill bonus and retreat slightly toward hill edge/cover, announce "顶 我血量低，接力" or shorter. If I'm high HP and alliance low? Could send "顶" when entering hill high HP. We can set at tick 1 message includes plan. Keep behavior: high hp go in, low hp back off. Good.
- 断: if enemy team owns hill or contested and we are nearest ally? We can't know all roles, but if enemy is scoring (hill.ownerTeam enemy, !contested? or contested) and we're outside hill, prioritize entering strongly. Our hill bonus already high. Also send radio "断 上口进圈" when entering contested hill during enemy ownership and tick cooldown. Also if allies say "断", speed up? Already moving.
- 转: when nextShiftTick - tick <= 180, send "转 3秒换点"; prefer staging; after shift head to new hill. Also when shift occurs (nextShiftTick changed / hill x,y changed), announce? maybe "转 新点已定位". Keep minimal.

Implement say with rate limit: memory.lastSayTick, maybe only every 120 ticks (2s) except tick1. Message max 24 chars (Chinese chars count as characters; JS string length Chinese 1 each; "转 换点前3秒" 7). Good.

say triggers:
1. tick === 1: "三席封上口，占点优先，集火圈内低血" (16 chars). Good.
2. shift imminent (0 < nextShiftTick - tick <= 180) and not memory.saidShift for this shiftTick: say "转 3秒后换点，先收侧翼" (12); memory.saidShift = nextShiftTick.
3. low hp (<34) and cooldown: say "顶 我低血后撤，高血顶上" (12).
4. enemy low in hill (target hp<=42 && inHill) and cooldown: "红 集火圈内残血" (8).
5. enemy holds hill and we're entering: "断 上口压进停分" (8).
Limit per say: memory.lastSayTick + 150. Priority maybe tick1 > shift > low hp > 断 > 红. We can build in order with helper `trySay`.

Also maybe respond to allies' "转"/"断" not needed.

Need also monitor hill scores? Not necessary; target 100, matches end on score. Could adjust aggression when team score close to 100: e.g., if teamScore >= 90, prioritize staying alive and inside hill? Staying in hill still. If enemy close to 100, desperate enter hill / fight. We can read hill.teamScores; if enemy team score >= 80 and we're not in hill, hill bonus increased; fights in hill priority. Simple: if enemy score close to target (>=75) and hill is contested/owned enemy, increase inHill bonus maybe. And if our team score close (>=85) and hill owned by us non-contested, stay in hill. Already. Could compute enemyScore via hill.teamScores[otherTeam]; need team keys; use Object keys. Fine but optional. Let's add small: `const teamScores = hill.teamScores || {};` ownScore; enemyScore = max of other keys. In tactical scoring if enemyScore >= 70 add +6 inside hill. Dynamic variable accessible. Not necessary but nice.

Also note personal hill score distributed among inside allies; team score is what matters for winning, personal gets small bonus (25 pts → 1 raw point). Team win +5 and survivor +1; we want team win and survive. Keep survival important: evasion priority, low hp retreat. In koth, dying respawn? Wait! Is there respawn? Hmm, squad2 6v6 with 6 bots each; "全歼敌队成为唯一存活队...即胜". Do dead bots respawn? Not mentioned. Likely no respawn within a match (single elimination alongside hill). Wait 90 seconds; if no respawn, death removes bot for match. In prior boss, deaths happened and no respawn? Match ended 3553 ticks; dead stayed dead? likely no respawn. So survival extremely important: 6v6 elimination; dying reduces team. Our prior avg survival 45.6s; deaths 5 in 13 matches. Good. Keep cautious: low hp retreat and heal. In hill mode, don't suicide. Maybe inHill bonus shouldn't overwhelm survival. Danger/evade handles bullets, but positioning under multiple enemy guns can kill. The danger map from enemy turret LOS penalizes; enemy count high. Let's balance: inHill bonus 34; LOS penalties up to maybe ~6-12; danger up to 7; still inside wins over outside (outside loses 34). Could be too sticky. However hill is the objective; with 6 allies, several hold hill. Dying though costs team and personal. Captain said alternate entry, low hp retreat. For our bot: if hp < 55 maybe reduce hill bonus to 0.6; if hp < 34 to 0.30. If hp high, still prefer inside. And if there are 2+ allies already inside hill and we're hurt, can hang edge? Personal score split; team still scores. We could count alliesInHill; if hp<60 and alliesInHill>=2, reduce inHill bonus slightly / stay near edge inside (still inside). But inside ring points all inside; prefer edge based on danger. Let's factor: compute insideHillCount among allies (alive) each plan or per frame. Use in tactical scoring: if hp<55 && alliesInHill>=2, inside bonus *=0.6? They are still safe near edge. Hmm. Maybe keep simple with hp scaling only.

Retreat behavior when low hp: we still score if inside but prefer positions with less danger / cover / maybe behind wall near hill edge or quickly heal. Our pickup logic will seek heal if low (value ~36-48, score high ~40+), potentially leaving hill to grab heal nearby; good. If no heal nearby, stay in safer spot.

Evasion might take us out of hill momentarily; fine.

Now think about allies collision/separation. Engine has separation 0.56 maybe tanks push apart; not damaging. Our path may collide with allies, causing stuck; unstick handles; also avoid allies in A* hazard? Prior A* hazard only enemies. Add mild ally avoidance in steering? Could add to hazard: for each ally within 40 add small? Not necessary, separation handles; but to avoid clumping, tactical scoring has ally spacing.

One more: enemy bots also use similar; targeting team. Nothing else.

Now code structure. Single function think with helpers inside. Must be complete, no external deps. Let me carefully write code, ensure no syntax errors.

Pseudo:

```js
function _clamp(v,a,b){...}
function _normAng(a){...}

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
  const T_STEEL = ...; T_BRICK; T_MUD; T_BOOST;
  const mudScale = ...; boostScale = ...;
  const rules=..., consts=..., tick=state.tick||0;
  ... constants ...
  const friendlyFire = !!rules.friendlyFire;
  const maxHp = me.maxHp || rules.maxHp || 100;
  ...
  const hill = state.hill || {};
  const hillActive = hill.active !== false; // if active false? maybe still hill? In squad2 active true. Use active !== false and x defined.
  const hx = hill.x !== undefined && hill.x !== null ? hill.x : W/2;
  const hy = hill.y !== undefined ? hill.y : H/2;
  const hr = Math.max(20, hill.radius !== undefined ? hill.radius : 92);
  const nextShift = hill.nextShiftTick;
  let ticksToShift = 1e9;
  if (typeof nextShift === 'number') ticksToShift = nextShift - tick;
  ...
  // zone (for possibly shrinking false) - define but only use if zone.active
  const zoneActive = !!(state.zone && state.zone.active);
```
In squad2 zone inactive; hill active. If zone active? rules shrinking false so no. We can ignore zone entirely except maybe if active (not in this mode). Actually if zone.active false, no penalty. I'll set zone variables but only apply zonePenalty/danger if zoneActive; in no shrink zone inactive. Simpler to ignore zone completely in this mode, but rulesVersion could change? Round 5 rules fixed shrinking false. Yet "以当帧值为准" - handle zoneActive if true as extra safety: define zx,zy,zr from zone; only apply penalties when zoneActive. In evalTrajectory, maxZoneEx only if zoneActive. In A* hazard, zone penalty only if zoneActive. Good.

Also check mapIndex for reset. `rulesVersion` as before.

Build blocked/tileType/moveCost. Note for brick durability: if dur value >0 blocked. `dur` might be object? Prior assumed array rows; fine.

`hostile(e)` same (exclude team). `ally` all state.allies.

Compute `allies = state.allies || []`.

memory reset on tick 0/map/rulesVersion as before; add fields: lastSayTick, saidShift, role etc.

Helper terrain etc same.

Bullet trace and threats same but threatRange maybe use 0.9s; SIM_DT 0.0225, SIM_N=40. Keep.

Danger map:
- threats addDanger
- enemy turret lines: add danger along aim to 360
- Perhaps also add danger around enemies? Already tactical scoring handles.

Then define hill helpers:
```
const hp = me.hp !== undefined ? me.hp : maxHp;
function distHill(x,y){ return Math.hypot(x-hx,y-hy); }
function inHillPoint(x,y){ return distHill(x,y) < hr - 4; }
```
`alliesInHill`: count allies with distHill < hr - 2. Compute each plan? Can compute in plan.

pickupValue:
```
function pickupValue(p) {
  if (!p) return 0;
  const type = p.type;
  if (type === 'heal') {
    const missing = Math.max(0, maxHp - hp);
    if (missing <= 0.5) return 0;
    let v = Math.min(missing, maxHp * healRatio) * 0.85;
    if (hp < maxHp * 0.5) v += 14;
    return v;
  }
  if (type === 'shield') return (me.shield || 0) > 0 ? 0 : 22;
  if (type === 'rapid') {
    let rem = 0;
    if (typeof me.rapid === 'number') rem = me.rapid;
    else if (me.rapid) rem = 8;
    if (rem > 1.5) return 0;
    return 18;
  }
  return 0;
}
```
me.rapid maybe boolean or timer; prior handled. Keep.

Note: pickup radius = me.radius +12 = 30; autoPickups true: we just need center within 30? "车心距道具不超过自身半径+12px 时拾取" autoPickups maybe automatic when close. So stopD 22 fine; we can even just drive through pickup point; prior stops 22 away to avoid overshoot. Path navigation to exact pickup point could be simpler: navDist to goal, no stop needed with auto pickup; but prior uses stopD 22 to prevent circling; pickup triggers at 30; if stop at 22 from pickup, that's within 30 so picked. Good keep stop logic.

tacticalScore as designed. Need compute alliesInHill before? Pass as param or closure var. Use closure variable `alliesInHillNow` set in plan. Since tacticalScore called in plan only, set local variable? It's defined outside but can compute inside tacticalScore each call? Better compute once in plan and store in a closure variable declared before. Let's declare `let alliesInHill = 0;` before function tacticalScore, set in plan: count allies. Also compute `enemyScoreClose`, `ownScore`. Hill teamScores maybe.

Also low hp retreat: adjust hill bonus. Let's codify:
```
let hb = 34;
if (hp < 34) hb *= 0.35;
else if (hp < 55) hb *= 0.72;
if (alliesInHill >= 2 && hp < 60) hb *= 0.8;
```
Careful that inside bonus difference between inside and outside is ~34; reducing to 12 for low hp means outside nearby might beat inside if danger penalty high -> retreat. Good.

For "断" if enemy owns hill, maybe increase hb by 20%? Our bot still should contest. If enemy team score nearing target, add +8 inside. We can compute `urgentHill` bool if enemyScore >= 70; add to hb. Keep.

Enemy score:
```
let enemyScore = 0;
if (hill.teamScores) {
  for (const k in hill.teamScores) if (k !== me.team) enemyScore = Math.max(enemyScore, hill.teamScores[k]||0);
}
```
Fine.

Shift staging: if ticksToShift <= 180 and >0, add small reward for being near hill center? Use dCenter = dist(px,py,hx,hy); `s -= Math.max(0, dCenter - hr*0.5) * 0.05`? This pulls toward center; okay. Or maybe prefer upper? keep small.

Preferred upper position: upperX = hx, upperY = hy - hr*0.42. dUp penalty *0.06 max 8.4. Add note: if hill center near top wall, upper point might be outside/blocked; addCand snaps; penalty okay.

Candidate generation:
```
const radii = [0.28, 0.58, 0.84];
const angN = 16;
...
for each addCand(hx+cos*hr*rad, hy+sin*...)
addCand(hx, hy);
addCand(upperX, upperY);
// nearest point from self toward hill
const angFromHill = Math.atan2(me.y - hy, me.x - hx);
if (distHill(me.x,me.y) > hr) addCand(hx + cos* (hr-10), hy + sin*(hr-10));
// ring just outside hill for kiting? add radii 1.05? If inside blocked/danger, maybe edge outside. Add ring at 1.05*hr? Tactical score for outside lower by 34 but if inside dangerous/low hp may pick. Add 8 points at 1.02*hr maybe. Let's add radii [0.3,0.6,0.84,1.02] with 16 angles; outside ring scores less but available. Candidate cost small.
```
addCand restrict: point within safe area? For hill, accept if dist to hill <= hr + tile*1.2 maybe; snapping; reject > hr+50 maybe. For outside ring 1.02hr=94 < 142. Fine. Also if hill near map edge, snap.

Wait if we're far from hill (>~400) candidates only hill area; A* path might route through hazards; fine.

For pickups: evaluate after hill candidates or before; compare scores using same bestScore. Pickup score function uses danger at pickup cell; item might be in blocked? pickups on walkable. Compute idx via floor. If blocked skip. Need "found" check to force replan when pickup gone (same as prior). memory.goal kind 'pickup'. Score compare: tactical scores range maybe -20..45; pickup heal low HP maybe 50; okay. But if full HP and hill initial score ~34 - dist*0.02 (~8) - upper pref ~? = ~26; shield at 220: 25 - ed*0.03 - dh*0.08 ... likely <26. Good.

Path planning:
As prior, plan every 8 ticks (or if forceReplan/goal changed). To be responsive to hill shifts, force replan if hill center moved > 20 from memory.hillX/Y; set in main loop. Also if tick===0. Also when pickup goal disappears. Also when path end reached. Good.

Plan:
- compute bestGoal via candidates/pickups.
- fallback: nearest walkable to hill center.
- findPath(me.x,me.y,goal.x,goal.y) with standard blocked; if null, try allowBrick version. Need implement findPath with allowBrick param. Also smoothing uses blocked map, so if allowBrick path through bricks, smoothing won't cross bricks (segClear fails), resulting nodes cell centers; that's okay. But navigation must break brick. memory.brickBreak set based on path next node tile blocked. Implement after path chosen:
```
memory.brickBreak = null;
if (allowBrickUsed) { ... } // or generally check path nodes for blocked brick next
```
Actually if standard path exists, no blocked nodes. If allowBrick path, some node centers lie in brick tile. Smoothing will keep them because segClear to brick cell center with circle radius fails (blocked), so for j from max... if target brick cell fails; far may equal i; out push brick center. Then path includes brick center. Navigate: next node is brick center; navDesired toward it; if within 90px and we have LOS-ish, set memory.brickBreak = node and stop moving? We can mark and in aim fallback shoot it. But nav debug: path node considered reached when within 12, impossible because blocked; tank will stop at wall 18px away. navDist remains ~38px, movement pushes into wall (move 1) → stuck detection triggers unstick after 9 frames and cycles; meanwhile turret fallback needs to shoot brick. We need handle: if next path node is blocked brick and dist < 90, override movement: stop (move=0) or slow? Set navDesired toward brick, navDist maybe; better in navigation stage: detect nextNodeBlockedBrick: if so and dist < 100, set breakBrickTarget; stop movement (move=0, turn=0 maybe turn chassis toward? turret handles). After brick destroyed (grid changes next frame; blocked recomputed), path replan? Need memory.forceReplan when brick broken. Since blocked map changes, standard mapping updates; memory.path stale but next node now walkable. We can keep; once brick removed, tank can move into cell. Add if breakBrickTarget and its tile no longer blocked -> clear & forceReplan. Implement.

But brick breaking requires 3 hits, cooldown 0.82; taking 2.5s; only when no path; acceptable. In aim fallback, if memory.breakBrick && no combat best:
```
const bb = memory.breakBrick;
const bd = Math.hypot(bb.x-me.x, bb.y-me.y);
if (bd < 140) {
  // verify path to brick cell is clear (no steel earlier)
  if (clearToBrick(me.x,me.y,bb.x,bb.y)) {
    const ang = Math.atan2(bb.y-me.y, bb.x-me.x);
    aimAngle = ang;
    // aim turret and fire
    if (ready && Math.abs(norm(ang - turretA)) <= 0.08) fire = true;
  }
}
```
Need compute clearToBrick: sample along ray to target cell, return first blocked tile is brick. Implement function `brickLineClear(x1,y1,x2,y2)`:
```
dx..., len...
steps = ceil(len/6);
for i=1..steps:
  px,py
  c,r
  if out of bounds return false
  idx; if blocked[idx] return tileType[idx]===T_BRICK; // but could hit brick before target if another brick; still breaking it is useful, aim direction okay; return true only if brick
return false;
```
If maps have no break needed, fine.

Also path smoothing on allowBrick path: `smoothPath` uses segClear with circle radius; brick blocks; may keep many nodes; fine.

Set memory.allowBrickUsed? not needed, check node tile blocked in navigation each frame:
```
const node = path[idx];
const nc = floor(node.x/tile), nr = floor(node.y/tile);
const nodeBlocked = nc.. && blocked[nr*cols+nc];
const nodeIsBrick = nodeBlocked && tileType[...] === T_BRICK;
```
If nodeIsBrick and dist < 110, set memory.breakBrick = node and navDist=0 (stop) rather than push; else if dist >= 110 drive toward it (within 110 then stop & shoot). This allows approaching brick. If nodeIsBrick and dist <110, stop; turret aims & fires. After brick destroyed, next frame blocked false; path continues; maybe forceReplan.

Need note when we stop for brick, evade still can move if threats. Unstick not triggered since move=0. Good.

Now evasion and movement. Same as prior. But `simTank` uses tankRadius channel; tankR from constants. `terrainSpeedAt` uses blocked map; if allowBrick path through brick, sim stops at wall; only used for evade candidate evaluation; fine.

Evade base: if unstick -> stand; else sim navDesired with mag 'nav'. If threats, evaluate. Keep dangerMargin 46/54? Damage now 14 all; prior >15 for boss; so 46. Maybe increase to 50? Tank radius 18, bullet radius 3; hitting requires distance <21; margin 40 enough. 46 gives safe buffer. Use 46. For heavy none. Keep.

When evading, if candidate score improvement threshold; prior take conditions. Could tune: if best.eval.clear > navClear + 3? Let's keep reasonable:
```
if (navClear < 40 && best.eval.clear > navClear + 2) take=true;
if (best.eval.score > baseEv.score + 4) take=true;
if (best.eval.clear > navClear + 10) take=true;
```
Also prefer staying in hill? The base trajectory is toward navDesired (hill); alternatives might flee; only take if better safety. Good. Add small penalty for leaving hill in candidate score? If evading a bullet, moving 20px out of hill maybe; but if hill near edge, maybe. Let's not; survival.

But note `evalTrajectory` uses threats arrays; `threats` built at frame start; bullets move; fine. Add zone penalty only if zoneActive. Add hill? no.

Unstick may override evasion? Prior unstickActive computed before evade; if evade active it overrides unstick. okay.

Turret calculation after movement; independent. memory.aimTargetId used in target value; update each frame. On best target set ID; else null.

Say handling at end with helper.

Now let's double-check some engine details from prompt:
- `hill.scores` by botId, `hill.teamScores` by team. `hill.ownerBotId`, `ownerTeam`, `contested`.
- State self has hillScore maybe per-bot current; not needed.
- bullets contain damage current; base 14. Enemy bullets damage maybe 14 always (no boss). Use b.damage || baseDamage.
- pickups autoPickups true; no need to press anything.
- `constants.maxPickups=6`; map pickups at start 3; respawn every 7s. Fine.
- map 0 十字要塞; map1 brick maze; map2 open; map3 quadrants. We'll rely on runtime grid.

Potential issue: hill initial at center (560,360) and respawn pickups at (560,360) repair too. At start, all rush center. Blue spawns east or west; red opposite. 6v6 clash at hill. Our role upper route; candidate upper offset inside hill might route through center. Good. Since we're 3rd seat, maybe "封上口" means stand at upper approach outside hill to shoot enemies entering, rather than stand center and get focused. Hmm. Captain: "深寻走上路封上口" and "三席里我负责随霓虹封上口：借掩体压进、不隔墙空放，提前3秒换点接力；圈内只打有视野的，占满10秒就撤，不追残。" So we should be near upper entrance, possibly just inside/outside hill upper edge, using cover to press in, and enter hill to contribute. Our upper-offset inside hill at y-hr*0.42=321 (39px above center) is upper-central; maybe too center. Upper edge inside: y - hr*0.75 ≈ 291 (69px above center), still inside hill. Could use offset 0.55 (50px above center) as balance; or 0.65 (60px). I'll set preferred upper at hy - hr*0.55 (50px above center); this is upper side within hill with 42px to edge. Good. Also tactical scoring inHill bonus drives staying inside. "圈内只打有视野的" -> only fire with clear LOS (our direct/bank logic requires clear; bank has LOS around walls; okay). "不隔墙空放" -> don't fire at walls unless brick break/fallback; we won't fire without clear target; brick breaking only when path requires. "占满10秒就撤，不追残" -> don't chase low HP enemies outside hill. Our navigation goal never chases enemies; tactical candidates near hill; low HP bonus only for shooting, movement stays hill. Good. If enemy low HP retreats outside, we may still shoot if LOS but not chase. Good.

Let's ensure not chasing pickups far. Limit ed <= 320 maybe and dh <= hr+150 except heal urgent. Even heal if hp<40 allow dh <= hr+260. Good.

"优先占点、集火和断援" -> yes.

Now movement around enemies: tactical scoring avoids near <130 but inside hill enemies might be there; we still choose points; might get pushed; evade handles. Could add avoid moving directly into enemy; already near penalty.

One issue: candidate points are cell centers (40px grid). Hill radius 92; points at discrete cells might all cluster near center? addCand maps to cell center. Relative positions quantized 40px; upper point (560,310) cell center maybe (580,300) or (540,300); still fine. There may be cells blocked; snapping. The tactical scoring uses cell centers. Good enough. Could use continuous candidate points but pathfinding nodes cell centers anyway; movement smooth reaches node; final position within 12 of cell center. Inside hill yes.

Wait: smoothing path endpoints remain cell centers; nav goes to within 8 pixels; then forceReplan, picks new goal; can cause jitter between points; prevTac bonus reduces. Fine as prior.

Now maybe target selection should also shoot enemies not in hill if they threaten or close, but lower priority. Value includes -dist and inHill bonus; close enemies can outrank far hill ones. Good.

Check "红 齐射圈内最低血敌": Our target value: inHill +26, low HP bonuses; lowest HP in hill gets more. Cross-team focus is emergent; say "红" announces. Could also inspect allies' `say` for "红" and boost low hp further; optional. Let's implement lightweight radio read:
```
let allyRadio = '';
for (const a of allies) if (a && a.say) allyRadio += a.say;
```
But say strings persist for speech duration; we don't know; could accumulate old. Not needed. We can check if any ally.say includes '红' and set radioFocusLow = true; but stale messages might linger forever? speechTime field maybe remaining; check `a.speechTime`? Not specified units; "say,speechTime" — speechTime maybe time of speech tick or remaining. Avoid misinterpreting. Skip reading for decisions; captain's plan baked in.

Say text max 24 chars. Use short.

Now possible issue with `hill.active`: If hill not active? In boss mode hill maybe active false (boss map). In squad2 active true. But if active false, shouldn't prioritize hill. Use `hillActive = hill.active !== false && hill.x !== undefined`. If inactive, fallback center? In our mode active. If somehow inactive (e.g., during death? no), use center as attractor anyway? Could be boss mode; but rules fixed. We'll set if !hillActive then still use reported x,y or center; no harm. Actually if hill.active === false in squad2? hill active true per rules. Fine.

Rules version reset: include memory.saidShift cleared.

Now think about performance: Each frame threats trace for each bullet; bullets could be many (6 allies + 6 enemies firing every 0.82s, bullet life 5s → up to ~60 bullets max, but only those from enemies and within 508px). 5 enemies * 6 bullets = 30; trace 41 steps each = 1230 iterations; okay. Danger map loop 30*40 = 1200; fine. Tactical candidates only in plan every 8 frames: 4 radii*16=64 + pickups; each tacticalScore loops enemies 5 and fastLos (samples up to ~40) for those <430; 64*5*~20 steps=6400; plus A* 500 nodes; fine. Evasion worst 34 trajectories × threats maybe 10 × 41 = 14k with array allocs; plus base; prior max 5.28ms. Fine. We should avoid allocations? okay.

Let me write code carefully.

Detailed code:

```js
function _clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function _normAng(a){ while(a>Math.PI) a-=Math.PI*2; while(a<-Math.PI) a+=Math.PI*2; return a; }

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
  const dt = consts.dt || 0.016666666666666666;
  const tankR = consts.tankRadius || 18;
  const bulletR = consts.bulletRadius || 3;
  const turnRate = consts.chassisTurnRate || 3.8;
  const tankSpeed = rules.tankSpeed || 105;
  const bulletSpd = rules.bulletSpeed || 360;
  const maxHp = me.maxHp || rules.maxHp || 100;
  const healRatio = consts.healRatio || 0.4;
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 1;
  const bounceBonus = rules.ricochetDamageBonus !== undefined ? rules.ricochetDamageBonus : 0;
  const baseDamage = rules.damage || 14;
  const friendlyFire = !!rules.friendlyFire;
  const hp = me.hp !== undefined ? me.hp : maxHp;

  const zone = state.zone || {};
  const zoneActive = !!zone.active;
  const zx = ...; const zy=...; const zr=Math.max(1,...);
```
Prior zx fallback W/2 etc. When zone inactive, zr perhaps undefined → fallback hypot(W,H); fine.

Hill:
```
  const hill = state.hill || {};
  const hillActive = hill.active !== false && hill.x !== undefined && hill.y !== undefined;
  const hx = (hill.x !== undefined && hill.x !== null) ? hill.x : W / 2;
  const hy = (hill.y !== undefined && hill.y !== null) ? hill.y : H / 2;
  const hr = Math.max(20, (hill.radius !== undefined && hill.radius !== null) ? hill.radius : 92);
  const nextShiftTick = (typeof hill.nextShiftTick === 'number') ? hill.nextShiftTick : null;
  let ticksToShift = 1e9;
  if (nextShiftTick !== null) ticksToShift = nextShiftTick - tick;
  let enemyHillScore = 0;
  if (hill.teamScores) {
    for (const tk in hill.teamScores) {
      if (tk !== me.team) {
        const sv = hill.teamScores[tk];
        if (typeof sv === 'number' && sv > enemyHillScore) enemyHillScore = sv;
      }
    }
  }
```
Hmm using `for...in` okay.

Enemies, allies, bullets, pickups arrays.

Build blocked etc. Same.

Reset transient:
```
  function resetTransient() {
    memory.path = null; memory.goal = null; memory.pathIdx = 0; memory.planTick = -999;
    memory.forceReplan = true; memory.faces = null; memory.targetId = null; memory.aimTargetId = null;
    memory.evadeHeading = null; memory.evadeMode = undefined; memory.unstickUntil = 0;
    memory.unstickHeading = undefined; memory.unstickReverse = false; memory.stuckFrames = 0;
    memory.lastMove = 0; memory.lastTurn = 0; memory.prevX = undefined; memory.prevY = undefined;
    memory.said = false; memory.lastSayTick = -999; memory.saidShift = null; memory.breakBrick = null;
    memory.hillX = undefined; memory.hillY = undefined;
  }
```
tick===0 reset etc.

Terrain helpers same; `pointBlocked`, `circleBlocked`, `segClear`, `fastLos`, `bulletClear`.

bulletClear: `segClear(x1,y1,x2,y2,bulletR,0)`. Note target at enemy center; segment goes through enemy; points until enemy; if enemy near wall? okay. Bullet collision with enemy radius 18; if center path clear until enemy, fine. But if enemy center inside/overlapping wall? not possible.

`nearestWalkableCell` same.

zonePenalty only if zoneActive:
```
  function zonePenalty(px, py) {
    if (!zoneActive) return 0;
    ...
  }
```
safeMargin safeR computed only if zoneActive else 0. Define:
```
const safeMargin = zoneActive ? Math.min(46, Math.max(9, zr * 0.22)) : 0;
const safeR = zoneActive ? Math.max(0, zr - safeMargin) : 0;
```
Danger map: threats etc. Same as prior but friendly filtering. `if (b.owner === me.id) continue;` also if b.botId === me.botId? Wait me.botId equals own bot; bullets from self have owner me.id; fine. Ally bullets team same skip if !friendlyFire. Enemy bullets always hostile.

Threat trace function as prior. Note maxBounces from bullet.maxBounces or rules; bouncesLeft calculation.

Pickup function uses hp variable (frame hp).

Tactical score with closure variables `alliesInHill` and maybe `hillActive`:
```
  let alliesInHill = 0;
```
Compute in plan before scoring.

TacticalScore code carefully. Need `fastLos` and `circleBlocked` etc available.

```
  function tacticalScore(px, py, idx, prevTac) {
    const hpNow = hp;
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.02;
    const dH = Math.hypot(px - hx, py - hy);
    const inside = dH < hr - 5;
    let hb = 0;
    if (hillActive) {
      if (inside) hb = 34;
      else if (dH < hr + 16) hb = 18;
      else hb = Math.max(0, 24 - (dH - hr) * 0.14);
      if (hpNow < 34) hb *= 0.35;
      else if (hpNow < 55) hb *= 0.72;
      if (alliesInHill >= 2 && hpNow < 62) hb *= 0.8;
      if (enemyHillScore >= 70) hb += inside ? 8 : 2;
      if (ticksToShift <= 180 && ticksToShift > 0) {
        // stage near center before shift
        s -= Math.max(0, dH - hr * 0.45) * 0.04;
      }
    }
    s += hb;
    // upper flank preference
    const upperX = hx, upperY = hy - hr * 0.55;
    const dUp = Math.hypot(px - upperX, py - upperY);
    s -= Math.min(dUp, 150) * 0.055;

    if (tileType[idx] === T_MUD) s -= 1.4;
    else if (tileType[idx] === T_BOOST) s += 0.7;

    s -= Math.min(danger[idx] || 0, 12) * 0.55;

    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 240) crowdPen += (240 - d) * 0.02;
      if (d < 430) {
        if (fastLos(px, py, e.x, e.y)) {
          losCount += 1;
          if (d < 240) losPen += (240 - d) * 0.012;
          const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
          const toCand = Math.atan2(py - e.y, px - e.x);
          if (Math.abs(_normAng(et - toCand)) < 0.3) losPen += 2.2;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 130) s -= (130 - near) * 0.22;
    else if (near > 300) s += Math.min(2, (near - 300) * 0.012);
    if (losCount === 0) s += 1.5;
    else if (losCount === 1) s += 0.9;
    else if (losCount >= 3) s -= (losCount - 2) * 1.2;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!circleBlocked(px + Math.cos(a) * 36, py + Math.sin(a) * 36, tankR - 4)) open++;
    }
    if (open < 3) s -= (3 - open) * 3.2;
    s += Math.min(open, 6) * 0.15;

    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (!a) continue;
      const da = Math.hypot(px - a.x, py - a.y);
      if (da < 46) s -= (46 - da) * 0.12;
    }

    if (prevTac) {
      const dprev = Math.hypot(px - prevTac.x, py - prevTac.y);
      if (dprev < 70) s += 2.0;
    }
    return s;
  }
```
Concern: upper preference applies when hill inactive? hillActive usually true; if false upper point default center-50; fine.

Low HP reduction hb=34*0.35=11.9; outside near gets hb 0 + maybe other; inside danger penalties might push out. Good.

Allies spacing includes all allies even far; fine.

Pickup score:
```
  function pickupScore(p, val, dist, idx, dh) {
    let s = val * 1.15 - dist * 0.03;
    if (hillActive) s -= Math.max(0, dh - hr) * 0.09;
    s -= Math.min(danger[idx] || 0, 12) * 0.6;
    let minE = 1e9;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]; if (!hostile(e)) continue;
      const de = Math.hypot(e.x - p.x, e.y - p.y);
      if (de < minE) minE = de;
    }
    if (minE < 80) s -= 18;
    else if (minE < 150) s -= 7;
    if (p.type === 'heal' && hp < 50) s += 10;
    return s;
  }
```
Pickup value heal: missing up to 40*0.85=34 + 14 if hp<50 = 48; *1.15=55; dist penalty e.g. -6; dh maybe within hill 0; danger -?; minE maybe; if heal inside hill with enemies near penalized. Good. If hp=60 missing 40 → v=34 (no +14 since hp<50 false; 60 not <50) *1.15=39 vs hill score ~34 - upper pref etc; could leave hill a bit for heal. Heal gives 40 hp = valuable; acceptable. If hp 80, missing 20: v=17*1.15=19.6, below hill score ~30; won't. Good.
Shield: val 22*1.15=25.3; if near hill edge maybe less than hill; won't travel far. If pickup inside hill or on path, maybe grabbed. Fine.
Rapid: 18*1.15=20.7. Similar.

Plan function:

```
  function plan() {
    memory.planTick = tick;
    memory.forceReplan = false;
    memory.faces = buildFaces();
    memory.hillX = hx; memory.hillY = hy;
    alliesInHill = 0;
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (a && Math.hypot(a.x - hx, a.y - hy) < hr - 2) alliesInHill++;
    }

    let bestGoal = null;
    let bestScore = -1e9;

    // hill tactical candidates
    const prev = memory.goal;
    const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
    const seen = new Uint8Array(n);
    const addCand = function (x, y) {
      ...
    };
    if (hillActive) {
      const radii = [0.28, 0.58, 0.84, 1.02];
      const angN = 16;
      for (...) ...
      addCand(hx, hy);
      addCand(hx, hy - hr * 0.55);
      if (Math.hypot(me.x - hx, me.y - hy) > hr) {
        const a = Math.atan2(me.y - hy, me.x - hx);
        addCand(hx + Math.cos(a) * (hr - 10), hy + Math.sin(a) * (hr - 10));
      }
    } else {
      // fallback: points around center? maybe just add center
      addCand(hx, hy);
    }
```
Wait addCand filtering: for hill mode allow dCz <= hr + 45? Let's implement addCand accepts if dist to hill <= hr + 52 (so outside ring 1.02hr + snapping can be ok). Snapping might move up to 2 cells=80px; could exceed. Better filter before snapping; after snapping maybe dCz up to hr+45. If too far, reject. For pickups we don't use addCand. For safety set limit hr + 60. Outside ring only useful if inside dangerous; fine. What if map has walls such that nearest walkable is further? We might reject all candidates and fallback nearest walkable to hill center. That's okay.

If hill center itself blocked, addCand snaps to nearest walkable within 2 cells; if none findPath fallback nearestWalkable(8). Let's make addCand search radius 3 instead of 2 for hill? prior 2; use 3 maybe. Grid cell 40; hill radius 92 includes multiple cells; fine. Could keep 2.

Code:
```
    const addCand = function (x, y) {
      let c = Math.floor(x / tile), r = Math.floor(y / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return;
      let idx = r * cols + c;
      if (blocked[idx]) {
        let bc = -1, br = -1, bd = 1e9;
        for (let dr = -3; dr <= 3; dr++) {
          for (let dc = -3; dc <= 3; dc++) {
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
        c = bc; r = br; idx = r * cols + c;
      }
      if (seen[idx]) return;
      seen[idx] = 1;
      const cx = (c + 0.5) * tile, cy = (r + 0.5) * tile;
      if (hillActive) {
        const dCz = Math.hypot(cx - hx, cy - hy);
        if (dCz > hr + 60) return;
      }
      const sc = tacticalScore(cx, cy, idx, prevTac);
      if (sc > bestScore) {
        bestScore = sc;
        bestGoal = { x: cx, y: cy, kind: 'tactical' };
      }
    };
```
For pickups:
```
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (!p || p.x === undefined || p.y === undefined) continue;
      const val = pickupValue(p);
      if (val <= 0.5) continue;
      const ed = Math.hypot(p.x - me.x, p.y - me.y);
      if (ed > 380) continue;
      const dh = Math.hypot(p.x - hx, p.y - hy);
      if (hillActive) {
        const maxDh = (p.type === 'heal' && hp < 45) ? hr + 260 : hr + 130;
        if (dh > maxDh) continue;
      }
      const pc = Math.floor(p.x / tile), pr = Math.floor(p.y / tile);
      if (pc < 0 || pc >= cols || pr < 0 || pr >= rows) continue;
      const pidx = pr * cols + pc;
      if (blocked[pidx]) continue;
      const sc = pickupScore(p, val, ed, pidx, dh);
      if (sc > bestScore) {
        bestScore = sc;
        bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
      }
      // commitment bonus if prev pickup same
      if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) {
        // add? We already computed sc; adjust
        // let's include prev bonus in pickupScore? simpler: add 3
      }
    }
```
Include prev pickup bonus: compute sc + (prev && prev.kind==='pickup' && close ? 3 : 0). Let's do.

Also prev tactical stability included in tacticalScore via prevTac.

Potential issue: goal being pickup on a cell not reachable directly (pickup in dead-end wall?) path may find; if path null fallback hill. If no path? plan handles fallback. Let's implement path:
```
    if (!bestGoal) {
      if (hillActive) bestGoal = { x: hx, y: hy, kind: 'hill' };
      else bestGoal = { x: me.x, y: me.y, kind: 'stay' };
    }
    let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y, false);
    if (!path || !path.length) {
      path = findPath(me.x, me.y, bestGoal.x, bestGoal.y, true);
    }
    if ((!path || !path.length) && hillActive) {
      const nb = nearestWalkableCell(Math.floor(hx / tile), Math.floor(hy / tile), 8);
      if (nb) {
        const gx = (nb.c + 0.5) * tile, gy = (nb.r + 0.5) * tile;
        let p2 = findPath(me.x, me.y, gx, gy, false);
        if (!p2 || !p2.length) p2 = findPath(me.x, me.y, gx, gy, true);
        if (p2 && p2.length) {
          path = p2;
          bestGoal = { x: gx, y: gy, kind: 'hill' };
        }
      }
    }
    if (path && path.length) path = smoothPath(path, me.x, me.y);
    memory.goal = bestGoal;
    memory.path = (path && path.length) ? path : [{ x: me.x, y: me.y }];
    memory.pathIdx = 0;
```
Wait bestGoal for pickup can be on blocked? pickup on walkable; okay. For hill initial addCand might snap to cell; bestGoal is cell center. If no cand (all blocked?), fallback bestGoal hx,hy even if blocked; findPath snaps target via nearestWalkableCell(gc,gr,8) inside findPath, good. Coordinates returned path nodes are cell centers of snapped target, but bestGoal remains hx,hy; navigation to path end cell center. Arrival check uses path length-1; fine. Pickup found check uses goal x,y; if pickup path ended at snapped? pickups not blocked. Fine.

FindPath signature with allowBrick. Let's rewrite:

```
  function findPath(sx, sy, tx, ty, allowBrick) {
    ...
    function cellBlocked(idx) {
      if (!blocked[idx]) return false;
      if (allowBrick && tileType[idx] === T_BRICK) return false;
      return true;
    }
```
But durability: brick with dur 0 already not blocked; brick with dur>0 allowed if allowBrick. Good.
Start/goal snapping: if standard blocked, nearestWalkableCell uses `blocked` (bricks blocked); for allowBrick maybe start in brick? We never are inside brick; fine. Goal could be brick for breaking; snapped to walkable near, okay.
A*:
```
    const sidx...; if (cellBlocked(sidx)) ... nearestWalkableCell ...
```
nearestWalkableCell doesn't know allowBrick; but if start/goal blocked brick and allowBrick, we can accept brick cell as goal; snapping to nearby walkable with nearestWalkableCell (which excludes brick) may move goal off the brick we wanted to break. Hmm: if allowBrick path is to break through brick wall to hill beyond, endpoint goal is hill point (not brick), so path may traverse bricks; snapping goal normal. Start normal. Fine. If target hill cell itself is brick (unlikely; hill center maybe could be in brick? then need break? nearestWalkable handles to nearest non-brick cell). Fine.
In neighbor loop:
```
        const ni = nr*cols+nc;
        if (closed[ni]) continue;
        if (blocked[ni] && !(allowBrick && tileType[ni]===T_BRICK)) continue;
        const step = (allowBrick && blocked[ni]) ? 4.2 + hazard[ni] : moveCost[ni] + hazard[ni];
```
Wait tileType for brick allowed; moveCost brick 99; so override step 4.2. Good. `blocked` includes bricks with dur>0. If brick durability 1-3; breaking 1-3 hits; cost 4.2 per cell (cell width 40 → equivalent 168px detour) reasonable. But if brick destroyed mid-path, blocked updates; path still nodes through now-empty cell; fine.

`closed[sidx]` etc. Return cell centers. If target cell itself allowed brick, returns path ending brick center; navigator handles breaking; but goal hill point normally walkable after snapping. fine.

Smoothing: `smoothedPath` uses `segClear` which treats bricks blocked; so path through bricks won't smooth across them; good.

Plan frequency & hill shift detection:
In main loop after plan check:
```
  if (memory.goal && memory.goal.kind === 'pickup') { verify pickup exists; if not forceReplan=true; }
  let hillMoved = memory.hillX !== undefined && (Math.abs(memory.hillX - hx) > 18 || Math.abs(memory.hillY - hy) > 18);
  if (hillMoved) memory.forceReplan = true;
  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 || (tick - (memory.planTick || -999)) >= 8) plan();
```
Note memory.hillX/Y set in plan; after shift compare triggers replan immediately. If plan called, updates. If hill inactive? still sets. Good.

Wait memory.planTick set in plan; if forceReplan true every frame due hillMoved? After plan memory.hillX = hx; next frame not moved. Good.

Path navigation with breakBrick:
```
  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  let breakBrick = null;
  if (path.length) {
    let idx = memory.pathIdx || 0;
    if (idx >= path.length) idx = path.length - 1;
    while (idx < path.length - 1 &&
           Math.hypot(me.x - path[idx].x, me.y - path[idx].y) < 12) idx++;
    memory.pathIdx = idx;
    const node = path[idx];
    const dx = node.x - me.x, dy = node.y - me.y;
    navDist = Math.hypot(dx, dy);
    if (navDist > 0.5) navDesired = Math.atan2(dy, dx);
    // check node blocked brick
    const nc = Math.floor(node.x / tile), nr = Math.floor(node.y / tile);
    let nodeBlocked = false, nodeBrick = false;
    if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
      const nidx = nr * cols + nc;
      nodeBlocked = blocked[nidx] === 1;
      nodeBrick = nodeBlocked && tileType[nidx] === T_BRICK;
    }
    if (nodeBrick) {
      if (navDist < 105) {
        breakBrick = { x: node.x, y: node.y };
        navDist = 0;
      }
    }
    ...
  }
```
But if nodeBrick and navDist < 105, navDist set 0 stops movement; in main movement branch `navDist < 2 → move=0,turn=0`. Turret fallback breaks brick. Good. Set memory.breakBrick = breakBrick for aim use; store? Set local variable `currentBrick = breakBrick` accessible later; declare `let currentBrick = null;` outside and set. In aim fallback use currentBrick.

What if path's last node is walkable and navDist < 8 → forceReplan=true as prior.

Pickup stop logic: if goal.kind === 'pickup' apply stopD 22 only when near and path to tx,ty clear:
```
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
```
If pickup goal but we set navDist=0, movement stops; pickup radius 30 triggers auto pickup; then pickup disappears next frame → forceReplan true in main loop (check before plan next frame? we verify each frame before plan). Good.

Unstick same as prior. But note when breakBrick stops movement (move 0), unstick won't trigger since lastMove=0. Good.

Evasion same. But one nuance: when navDist=0 and threats, baseTr simTank(me.angle,0,'stand'); evade candidates full. Good. If breakBrick active and threatened, evasion may move; okay.

Combat targeting. Let me write helper `enemyValue(e, dist, inHill, ehp, eShield, emax, threat, e)`.

```
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.06;
  let aimAngle = me.angle;
  let fire = false;
  const directOpts = [];
  const bankCands = [];
```
`dmg = baseDamage`. `bankDmg = baseDamage * (1 + bounceBonus)`.

For each enemy:
```
    const dx=e.x-me.x, dy=e.y-me.y, dist=Math.hypot(dx,dy);
    if (dist < 1) continue;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const targetR = e.radius || tankR || 18;
    const inHill = Math.hypot(e.x - hx, e.y - hy) < hr + 6;
    const nearHill = Math.hypot(e.x - hx, e.y - hy) < hr + 110;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    const maxEv = tankSpeed * boostScale + 2;
    if (esp > maxEv) { evx *= maxEv / esp; evy *= maxEv / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.30;
    const lost = Math.max(0, emax - ehp);
    let value = 42 - dist * 0.045 + lost * 0.16;
    if (inHill) value += 28;
    else if (nearHill) value += 7;
    if (ehp <= baseDamage) value += 26;
    else if (ehp <= baseDamage * 2) value += 14;
    else if (ehp <= baseDamage * 3) value += 6;
    if (eShield > 0) value -= 6;
    if (e.rapid) value += 3;
    if (threat) value += 10;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += 5;
    if (dist < 150) value += 6;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 9;
    // low hp in hill focus: extra for very low in hill
    if (inHill && ehp <= baseDamage * 3) value += 8;
```
Note lost*0.16: at lost 86 → +13.8; plus low HP +26 → total big. Good.

Intercept & kLead:
```
    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead = 0.92;
    if (t > 0.85) kLead = 0.72;
    else if (t > 0.6) kLead = 0.82;
    else if (t > 0.35) kLead = 0.88;
    else kLead = 0.95;
```
Prior had 0.86 at mid and 0.70 long. Let's use: t<=0.25 → 0.96; <=0.45 → 0.92; <=0.7 → 0.85; else 0.75. Close targets change direction faster? at close bullet travel short, velocity lead small anyway. Fine.

Spread/p formula:
```
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spreadRaw = (1 - kLead) * lat * t + 58 * t * t + 12;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
    const p = _clamp(21 / (21 + spread), 0.02, 0.94);
```
Hmm `(1-kLead)*lat*t` is error from not full lead? Actually lat is lateral speed; missed lead distance = lat*t*(1-kLead); yes.

Clear:
```
    const maxRange = 640;
    const clear = (t > 0.02 && t < 1.7 && dist < maxRange) && bulletClear(me.x, me.y, tx, ty);
```
Wait bulletClear to predicted point tx,ty; but bullet path from me to tx,ty; if enemy moving, actual bullet travels line; enemy at t*kLead. We aim at tx,ty; bullet path goes there; clear to tx,ty. Good. If brick/enemy beyond? enemy at top not obstacle; tile blocks only. But what if another enemy blocks? Bullets hit enemies? Bullet might pass through enemies? Spec only says炮弹不伤发射者; presumably hit enemies and vanish, so hitting another enemy is also damage maybe acceptable; not relevant for direct shot scoring. LOS clear enough.

If clear:
```
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 10 * p + 5;
      directOpts.push({kind:'direct', e, angle: Math.atan2(ty - me.y, tx - me.x), p, t, dist, score, kill, value, threat, inHill});
```
Note if p tiny still pushed; selection uses score. Maybe skip if p < 0.08 && !kill? low p could still be selected if no others; firing threshold prevents. Fine.

Bank candidate if !clear or p<0.25:
```
    if (!clear || p < 0.28) {
      bankCands.push({ e, value, ehp, eShield, dist, lat, inHill });
    }
```
Compute bank opts for top 2 sorted by value. Adjust findBankShot to use updated bounce state? It computes from scratch using current me and enemy; okay. Bank shot p:
```
    const er = bc.e.radius || tankR || 18;
    const spreadRaw = 10 + bc.lat * t * 0.2 + 70 * t * t;
    const spread = Math.max(0, spreadRaw - er * 0.45);
    const p = _clamp(18 / (18 + spread), 0.02, 0.9);
```
Maybe too high; bank geometry accurate if segments clear; target moves predictably inside bank function. Error from target change. Use base 12? Let's use `spreadRaw = bc.lat * t * 0.2 + 65 * t * t + 16;` p = 21/(21+spread-...). For stationary t=0.5: raw=16+16.25=32.25; minus er*0.45=8.1 →24.15; p=21/45.15=0.465. Reasonable. Direct stationary t=.5: raw=14.5+12=26.5? Wait 58*0.25=14.5 +12=26.5; minus 9.9=16.6; p=21/37.6=0.56. Hmm low for stationary? Because adding 12 base and t^2 error. For stationary target and accurate aim, actual hit near 100%; but enemy might dodge. p=0.56 still above thresholds; fine. Direct moving more spread. We set pMin default 0.28; many shots may pass p threshold; okay. Maybe thresholds should be calibrated relative to p; let's use pMin:
- direct kill 0.12
- inHill & dist<230: 0.20
- threat & dist<170: 0.18
- default 0.30
- bank kill 0.22; bank normal 0.40.
With p stationary ~0.5; firing. Long range stationary t=1: raw=58+12=70 - 9.9=60; p=21/81=0.26 → below 0.30; skip long range unless kill/inHill close. Good. Moving lateral at t=0.6: lat~80, (1-.85)*80*.6=7.2; 58*.36=20.9 +12=40.1; -9.9=30.2; p=21/51=0.41. Fires. Fine.

Select best:
```
  let best = null;
  for (...) if (!best || o.score > best.score) best = o;
  for (...) ...;
  if (best && best.kind === 'bank' && best.p < 0.30 && !best.kill) best = null; // maybe keep threshold 0.35
```
Wait bank normal pMin 0.40; here filter <0.32; set pMin per type later. Use pMin bank = best.kill ? 0.22 : 0.40.

If best:
```
    aimAngle = best.angle;
    let pMin;
    if (best.kind === 'bank') pMin = best.kill ? 0.22 : 0.40;
    else if (best.kill) pMin = 0.12;
    else if (best.threat && best.dist < 170) pMin = 0.18;
    else if (best.inHill && best.dist < 230) pMin = 0.20;
    else pMin = 0.30;
    const er = best.e.radius || tankR || 18;
    const tol = best.kind === 'bank'
      ? Math.max(0.02, Math.min(0.09, Math.atan2(Math.max(7, er * 0.65), Math.max(60, best.dist))))
      : Math.max(0.028, Math.min(0.115, Math.atan2(er * 0.8, Math.max(70, best.dist))));
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
    memory.aimTargetId = best.e.id;
```
But best.angle is aim toward lead point; bullet clearance checked. Note pMin for bank 0.4 might rarely fire bank; okay.

If no best:
```
    memory.aimTargetId = null;
    // brick break attempts
    let brickAim = null;
    if (currentBrick) { check clear to brick; if yes brickAim = angle; }
    else maybe find brick attack on highest value enemy behind brick
```
Wait we should still shoot bricks blocking enemies if they're on hill? It consumes shots that don't damage enemy, but opens LOS. Only when no direct/bank option. Find enemy priority sorted by value/inHill/low hp. But we didn't store all value globally; can store `enemyList` for fallback? We can push per enemy in loop to `allEnemies` ... We already loop enemies; maybe store in a local `seenEnemies` array with e, value, dist, inHill. Let's do `const enemyInfo = [];` push each hostile enemy with value, dist, inHill. Then fallback sort by (inHill/valueness). Use value. Then findBrickAttack for top 2. Also aim toward nearest enemy even if no fire.

Let's restructure loop: for each enemy, compute value then push info {e, value, dist, inHill}. Then bankCands etc.

Fallback:
```
    let aimSet = false;
    if (currentBrick) {
      const bd = Math.hypot(currentBrick.x - me.x, currentBrick.y - me.y);
      if (bd < 150 && brickLineClear(me.x, me.y, currentBrick.x, currentBrick.y)) {
        const ang = Math.atan2(currentBrick.y - me.y, currentBrick.x - me.x);
        aimAngle = ang; aimSet = true;
        if (ready && Math.abs(_normAng(ang - turretA)) <= 0.085) fire = true;
      }
    }
    if (!aimSet) {
      enemyInfo.sort((a,b) => b.value - a.value);
      let brickOpt = null;
      for (let i = 0; i < Math.min(2, enemyInfo.length); i++) {
        const br = findBrickAttack(enemyInfo[i].e);
        if (br && (!brickOpt || br.dist < brickOpt.dist)) brickOpt = br;
      }
      if (brickOpt) {
        aimAngle = brickOpt.angle; aimSet = true;
        if (ready && Math.abs(_normAng(brickOpt.angle - turretA)) <= 0.085) fire = true;
        memory.aimTargetId = brickOpt.targetId;
      }
    }
    if (!aimSet) {
      // track nearest or highest value enemy
      let tr = null;
      for (let i = 0; i < enemyInfo.length; i++) {
        if (!tr || enemyInfo[i].dist < tr.dist) tr = enemyInfo[i];
      }
      if (tr) aimAngle = Math.atan2(tr.e.y - me.y, tr.e.x - me.x);
      else if (hillActive) aimAngle = Math.atan2(hy - me.y, hx - me.x);
      else aimAngle = me.angle;
    }
```
Hmm enemyInfo sorted later; nearest search okay. Should fallback brick break target only bricks near hill? findBrickAttack includes enemy distance <=480 and first blocked brick along line; may shoot brick to reach enemy anywhere. Since no other shot, okay; but wastes ammo? Better not waste if enemy far and brick not relevant; require enemy within 400 and maybe inHill/nearHill? Add condition: brickOpt only for enemy with inHill or dist<350. enemyInfo entries store inHill. Let's use `if (!enemyInfo[i].inHill && enemyInfo[i].dist > 360) continue;` in loop. Good. Also findBrickAttack currently checks len <=480; modify to 450.

currentBrick from navigation: if breakBrick exists and brickLineClear; fine.

One more thing: currentBrick aim path from me to brick cell center may have first blocked tile brick. `brickLineClear` samples and returns tileType===T_BRICK at first blocked; and ensure distance to target <=150. But if another brick earlier, still breaks something; okay.

Now `findBankShot` uses f.lo/f.hi computed for faces; face list includes boundary; e.g., boundary pos 0 vertical; side determination: sx > pos ? 1 : -1. For a tank inside arena, for boundary pos=0 side=1; bouncePoint condition `(px - f.pos)*side <=2` requires target on same interior side; good. For W boundary side=-1; target interior side; good. For steel faces: if me on one side and target same side, can bounce off face? Wait bank shot requires me and target on the same side of wall, bouncing off the wall surface. Prior conditions: side = sx > pos ? 1 : -1; if ((ex-pos)*side <=2) continue; target same side; bouncePoint uses mirror of target across wall; u from sx to mirror; requires u in (0,1); if me and target same side, mirror is opposite side; line from me crosses wall → u in (0,1) yes. The bounce y/x within face extent. Good. For boundary, me and target same side, mirror outside, bounce works. Fine.

f.lo/hi for steel faces are tile edges ±2; bullet radius 3; maybe bounce point near edge can clip adjacent tile; segClear before/after uses 2.5 rad; okay.

Bank shot path uses preX=pos+side*4.5; postX=pos+side*5.5 (same side offsets nearly equal) — wait the reflected trajectory continues on same side after bounce; indeed post point on same side as incoming? Let's check: incoming from me side (side) to wall; after bounce goes back to same side. pre point 4.5 before wall on me side: pos + side*4.5 (since side=+1 interior right side of wall). For side=-1 (left side), pos -4.5; correct. post point pos + side*5.5; also same side; correct. Segments checked separately: me→pre and post→target. Good.

Now trajectory sim & evade. Reuse prior `simTank`, `evalTrajectory`. Need `terrainSpeedAt` uses blocked including bricks; good. In evalTrajectory include hill? no; zone only if active:
```
    let maxZoneEx = 0;
    if (zoneActive) { for ... }
```
Actually if zoneActive false, skip. If true, prior formula.

Evasion thresholds: margin = 46. `if (baseEv.clear < 46)` attempt. `threats` include all enemy bullets within 160px of me at any sim point. Good. Take conditions:
```
if (navClear < 38 && best.eval.clear > navClear + 1.5) take = true;
if (best.eval.score > baseEv.score + 3.5) take = true;
if (best.eval.clear > navClear + 8) take = true;
```
Wait baseEv score includes minGlobal capped 76; if base clear 46 vs candidate clear 76 → score diff 30 → take. Good. Also note base trajectory being stopped (stand) if navDist<2; evaluate stand; if a bullet will hit, we evade. Good.

But if baseTr wallAt penalized -45; evasion candidates maybe wall; fine.

Evade candidate uses full 16 directions plus me.angle, reverse/forward. 34. Good.

Unstick same; but navDesired when stop for pickup near uses navDesired; if blocked unstick tries. Fine.

Radio implementation: We need currentBrick etc but say at end. Use helper:
```
  function trySay(text, priority?) ...
```
Simplify: decide candidate message in priority order and check cooldown & memory.said flags:
```
  let say;
  const canSay = tick - (memory.lastSayTick === undefined ? -999 : memory.lastSayTick) >= 150;
  if (tick === 1 && !memory.said) { memory.said = true; say = '三席封上口，占点优先，集火圈内低血'; }
  else if (canSay && ticksToShift > 0 && ticksToShift <= 180 && nextShiftTick !== null && memory.saidShift !== nextShiftTick) {
    memory.saidShift = nextShiftTick;
    say = '转 三秒后换点，侧翼先收';
  } else if (canSay && hp < 34) {
    say = '顶 我低血后撤，高血顶上';
  } else if (canSay && hillActive && hill.ownerTeam && hill.ownerTeam !== me.team && Math.hypot(me.x-hx, me.y-hy) > hr) {
    say = '断 上口压进停分';
  } else if (canSay && best && best.inHill && best.e && (best.e.hp !== undefined ? best.e.hp : maxHp) <= baseDamage * 3) {
    say = '红 集火圈内残血';
  }
```
But this branch ordering means low hp repeats every 150 ticks while low; maybe okay but spam; add flags like memory.saidLowHpTick? We can gate with generic cooldown 150 (2.5s). Repeating "顶" occasionally is okay; but memory.lastSayTick must update when say set. Set at end:
```
  if (say) { memory.lastSayTick = tick; if (say.length > 24) say = say.slice(0,24); }
```
JS slice fine. But Chinese chars count 1. Check texts lengths:
- "三席封上口，占点优先，集火圈内低血" count: 三1席2封3上4口5，6占7点8优9先10，11集12火13圈14内15低16血17 → 17. fine.
- "转 三秒后换点，侧翼先收" ~12.
- "顶 我低血后撤，高血顶上" 12.
- "断 上口压进停分" 8.
- "红 集火圈内残血" 8.
Fine.

But `best` variable declared in combat scope; say after combat within same function scope if declared with let outside. We'll declare `let best = null;` before. Good.

Check `hill.ownerTeam` might be undefined when nobody owns; condition handles.

Also `hill.contested` maybe when both in; doesn't matter.

One more behavior: "转" at 3s before shift: tactics staging; say. But if hill shifts to new location and we're at old hill center, path to new center; A* handles. Good.

Memory notes to write in 战术笔记: update with round 4 results and round 5 plan. Need be honest: round 4 we finished 7th, 33.04 pts, 11 kills, hit 29.32%, survival 45.63, deaths 5; honors first blood + ricochet kill; hill score 0 because boss mode no hill. Diagnosis: shot 324 hit 95, blocked 4.01%, zone damage 228.43 (from shrinking), mud 11.58%, stuck 1.9%. Deaths: match1 at 3417 frames (56.95s) by Astra; match3 at 3308 (55.1s) by Neon; match4 at 2933 (48.9s) by Sol; match8 3404 (56.7s) by MiniMax; match9 2566 (42.8s) by kimi-k3-1-pro. All close deaths; low HP 24.87, 32.8, 32.8, 12, 32.8 before final; incoming tracked; evasion existed? Actually current bot code in file was prior version? The death snapshots show commands with move ±1 and no fire, likely our bot evading, but got hit by multiple enemies or predicated; in match1 at tick 3300 etc we were at 24 HP with no heals; we had 3s? Hmm. We can note: deaths at low HP after 43-57s, mostly from full/medium HP dropping in bursts; need earlier heal/pickup and avoid solo pushes; but next mode no shrinking, hill objective.

Actually "上轮四回决赛圈被收" etc. We need "复盘挑一件真影响输赢的事。打了几发才命中，多少血丢在圈外，拿战报里的数说话。上回猜错就认，没把握的留作猜想。第一轮还没交手，写清准备怎么打、打完看什么。战绩只报实测结果".

In 复盘与思考: discuss round 4 measured: 33.04 points 7th, 11 kills 5 deaths, 8 wins? Wait roleStats: hunterMatches12 hunterWins7; 8 wins? The overall wins=8 includes boss win? metrics says wins 8; roleStats bossWins1 + hunterWins7 = 8. points 33.04, hitRate 29.32%, 324 shots 95 hits; blockedShotRatio 4.01%; stuck 1.9; mud 11.58%; zoneDamageTaken 228.43 (11.6% of taken 1976.77); avg survival 45.63s; ricochet hits 13 damage 282.13; pickups heal2 rapid6 shield10. Per map only 十字要塞 for boss mode. The claim "四回决赛圈被收" maybe from previous speech; actual death list: 5 deaths at frames 3417, 3308, 2933, 3404, 2566 of matches 1,3,4,8,9; durations 3553, 3308, 3666, 3471, 3219: so in match3 died at final tick 3308 (duration 3308); others 1-5s before end. So "四次在决赛圈/尾盘被收" roughly: match1 136 frames before end, match3 at end, match4 at 733 before end? wait duration 3666, death at 2933 → 733 ticks =12.2s before end, not 4s. Match8 duration 3471, death 3404 →67 ticks =1.1s before end; match9 duration 3219, death 2566 →653 ticks 10.9s before end. So not exactly all final circle; but "尾盘" maybe. Be accurate: 死亡均发生在 42.8–57.0s，击杀我们的都是满编存活对手；最后血量分别 24.87/32.8/32.8/12.03/32.8，说明不是一击暴毙，而是持续掉血后无维修/护盾接续。 In match1 had hp 27.43 at tick 3270 → 24.87 until 3417, took no more damage until final hit? Actually at 3417 took final hit; had 24.87 for 147 ticks (2.45s), no heal; nearest heal? We picked heal 2 times total. So "残血期没抢到维修包，也没脱离交叉火力，被 Astra 追到 142px 补刀". That's a concrete factor. And zone damage 228.43 is huge; on boss mode with shrinking, we lost 228 hp outside circle. That's the thing to fix but next mode no shrink. In squad2, no zone damage; objective switches to hill; need standing in hill (hillScore 0 previously). Key change: from "猎泰坦、躲圈" to "据点 6v6"; previous bot's goal logic was zone-center-focused and target values had boss bias; it would still maybe work? Actually previous bot targets `value` with bossUnit huge +55 and hill ignored; in squad2 no boss, so it would treat normal enemies, and its goal logic prioritizes being inside zone (zone inactive => zonePenalty uses zx=W/2 etc and check `distC > zr-14` where zr huge if inactive? Prior: `const zr=Math.max(1, zone.radius... ?? hypot(W,H))`; if zone inactive but radius maybe 55? If zone inactive radius perhaps 55 or undefined; if 55 then bot would sit at center and ignore hill, bad; plus no hill handling). So rewrite needed.

Need mention what will verify after round 5: hillScore > 0 / hillSec > 0 (we can check our own metrics hillScore and hillSec? Metrics include hillScore, hillSec; also maybe points), shots/hits hitRate, damage, kills/deaths, survival, stuck, blocked, avgMs. For team: win? Metrics maybe wins. Log expected: 4 maps; observe per-map.

Round 5 plan: blue team, 3rd seat, upper flank with Neon; hill cycles every 18s; need 10s solo; use radio 红顶断转; focus low HP in hill; do not chase; low HP retreat; no friendly fire; repair/shield/rapid pickups; no zone. Map-specific notes: map #0 center hill, repair at center; #1 brick maze use A* and break brick if needed; #2 open sniper field long shots bank shots; #3 quadrants hill shifts among quadrants → pre-shift staging and fast route. Also mention we haven't faced squad2; predictions to verify: hit rate and hill occupancy; whether upper preference hurts when hill at map edge; whether A* every 8 frames with new hill goal is fast enough; whether pMin thresholds too conservative/aggressive; whether staying inside hill when low HP gets killed.

Note: "第一轮还没交手，写清准备怎么打、打完看什么" — this is round 5 prep; there's no prior squad2; we write how we'll play and what to inspect. Good.

Now code quality: let me write full code in final. Need careful not to exceed output but fine.

Let me now write code mentally and check for variable shadowing/bugs.

Full code draft:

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
  const bounceBonus = rules.ricochetDamageBonus !== undefined ? rules.ricochetDamageBonus : 0;
  const baseDamage = rules.damage || 14;
  const friendlyFire = !!rules.friendlyFire;
  const hp = me.hp !== undefined ? me.hp : maxHp;

  const zone = state.zone || {};
  const zoneActive = !!zone.active;
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = zoneActive ? Math.min(46, Math.max(9, zr * 0.22)) : 0;
  const safeR = zoneActive ? Math.max(0, zr - safeMargin) : 0;

  const hill = state.hill || {};
  const hillActive = hill.active !== false && hill.x !== undefined && hill.y !== undefined;
  const hx = (hill.x !== undefined && hill.x !== null) ? hill.x : W / 2;
  const hy = (hill.y !== undefined && hill.y !== null) ? hill.y : H / 2;
  const hr = Math.max(20, (hill.radius !== undefined && hill.radius !== null) ? hill.radius : 92);
  const nextShiftTick = (typeof hill.nextShiftTick === 'number') ? hill.nextShiftTick : null;
  const ticksToShift = nextShiftTick !== null ? (nextShiftTick - tick) : 1e9;
  let enemyHillScore = 0;
  if (hill.teamScores) {
    for (const tk in hill.teamScores) {
      if (tk !== me.team) {
        const sv = hill.teamScores[tk];
        if (typeof sv === 'number' && sv > enemyHillScore) enemyHillScore = sv;
      }
    }
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  function hostile(e) {
    if (!e) return false;
    if (e.hp !== undefined && e.hp <= 0) return false;
    if (me.id !== undefined && e.id === me.id) return false;
    if (!friendlyFire && me.team !== undefined && e.team !== undefined && e.team === me.team) return false;
    return true;
  }
```
No bossUnit needed; remove.

Build map arrays. Note if `grid` empty? still loop; okay.

Reset transient; mapIndex etc.

`scenario` define after map built? can define before or after; use in reset. We'll define before.

Then helpers.

One important issue: `n` could be 0 if arena missing; state always full. fine.

Danger built each frame. Include enemy turret line; maybe include enemy bullet fire range only within range and pointBlocked break. Same.

Then `tacticalScore`, `pickupScore`, `plan` etc.

Wait `alliesInHill` declared before tacticalScore; set in plan; used otherwise stale between plans but tacticalScore only called in plan. Fine.

`buildFaces` uses blocked; brick faces not included. Good.

`findBankShot` uses `memory.faces`; plan builds faces; initial before first plan? plan called before combat? In main flow, plan is called before combat, so faces built. But if memory.faces null after reset and plan skipped? tick===0 always calls plan because `!memory.goal` or tick===0. So okay. Also after plan build faces. In combat fallback `if (!memory.faces) memory.faces = buildFaces();` keep maybe.

`findBankShot` references `me` and bulletSpd. Good.

`findBrickAttack`: uses limit len-18; loops from d=4; if blocked returns brick if T_BRICK; returns null if steel. Good.

`interceptTime` same.

`plan`: careful with prevTac: `const prev = memory.goal; const prevTac = (prev && prev.kind === 'tactical') ? prev : null;` But prev is object from previous plan maybe pickup etc. okay. When build bestGoal for tactical uses cell center. pickup prev check works.

Add commitment for pickup before comparing:
```
const sc = pickupScore(...) + ((prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) ? 3 : 0);
```

Potential bestScore initialization -1e9; if hill candidates scores maybe 20; pickup heal 50 wins. Good.

If hillActive false, we add center candidate with tacticalScore that still subtracts upper pref; fine. But squad2 hillActive true.

In plan after computing bestGoal, when findPath returns path, smooth. Also set `memory.breakBrick = null`? We'll compute each frame from path; no need store in memory except maybe not. Remove memory.breakBrick from reset or keep unused. currentBrick local set in nav section.

Navigation:
- memory.pathIdx while loop threshold 12: if path node is brick center can't get within 12; idx stays; then nodeBrick logic stops at <105 and shoots. Good. After brick breaks, blocked updates; node now walkable; tank proceeds; next frames maybe within 12 eventually. If brick partly damaged (HP2/1), blocked still true (dur>0); continues shooting until destroyed. Good.
- But `nodeBrick` if path node is brick cell; what if path contains cell with brick already destroyed before? blocked false; okay.
- What if `path[idx]` is a brick cell but we are far; we drive toward brick; navDesired to brick center; tank drives until wall collision ~18px away from wall; navDist = cell center distance maybe 20-40 <105 → stop and shoot. Good.
- unstick not triggered because once close we set navDist=0 → move 0. Before close, driving toward brick center might hit wall at distance; moved small → unstick maybe triggers before navDist <105? Let's see brick cell center is 40px tile; wall boundary is 20px from center; tank radius 18 stops at 2px from wall → distance to brick center ≈ 2+20=22 <105. So as soon as within 105 (which is > 40 before wall) navDist set 0; we stop before touching wall. Good.

However the while loop pathIdx advances when within 12 of node; for a brick node never; fine.

`currentBrick` local declared before nav block; set.

After nav block, pickup stop logic should not override if currentBrick? If goal is pickup, path nodes are walkable until pickup; currentBrick null unless allowBrick path and pickup behind brick; then stopD logic with memory.goal kind pickup would set navDist based on pickup distance overriding stop; edge case rare. Could guard `if (!currentBrick && memory.goal && ...)`. Do that.

Unstick block same; uses navDesired maybe undefined? initialized me.angle. Good.

Movement control same. Note when currentBrick stop navDist=0, move=0; unstick off (unless active). Fine.

Evasion: baseTr uses navDist<2 → stand; if stop at pickup navDist = d-22; if d<=23 navDist 0 → stand; fine. For brick stop, navDist 0 → stand; evade can move if threatened.

Wait `simTank` uses `turnRate` const; good. In `simTank`, `terrainSpeedAt` returns 0 for blocked; if 0 set ss=0.7 fallback; okay.

In evade candidate comparison, keep prior code. One tweak: navClear = baseEv.clear; best chosen by `sc`; include previous evade heading memory bonus. Good.

Update memory.prevX, prevY, lastMove, lastTurn after evade; prior did. Good.

Combat loop: let me be careful with `best` declared and used in say.

```
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.06;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;
  const bankDmg = baseDamage * (1 + bounceBonus);
  const directOpts = [];
  const bankCands = [];
  const enemyInfo = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!hostile(e)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const targetR = e.radius || tankR || 18;
    const dhe = Math.hypot(e.x - hx, e.y - hy);
    const inHill = dhe < hr + 6;
    const nearHill = dhe < hr + 110;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    const maxEv = tankSpeed * boostScale + 2;
    if (esp > maxEv) { evx *= maxEv / esp; evy *= maxEv / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.30;
    const lost = Math.max(0, emax - ehp);
    let value = 42 - dist * 0.045 + lost * 0.16;
    if (inHill) value += 28;
    else if (nearHill) value += 7;
    if (ehp <= baseDamage) value += 26;
    else if (ehp <= baseDamage * 2) value += 14;
    else if (ehp <= baseDamage * 3) value += 6;
    if (inHill && ehp <= baseDamage * 3) value += 8;
    if (eShield > 0) value -= 6;
    if (e.rapid) value += 3;
    if (threat) value += 10;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += 5;
    if (dist < 150) value += 6;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 9;

    enemyInfo.push({ e: e, value: value, dist: dist, inHill: inHill });

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead = 0.86;
    if (t <= 0.25) kLead = 0.96;
    else if (t <= 0.45) kLead = 0.92;
    else if (t <= 0.70) kLead = 0.85;
    else kLead = 0.75;
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spreadRaw = (1 - kLead) * lat * t + 58 * t * t + 12;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
    const p = _clamp(21 / (21 + spread), 0.02, 0.94);
    const clear = (t > 0.02 && t < 1.7 && dist < 640) && bulletClear(me.x, me.y, tx, ty);
    if (clear) {
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 10 * p + 5;
      directOpts.push({ kind: 'direct', e: e, angle: Math.atan2(ty - me.y, tx - me.x), p: p, t: t, dist: dist, score: score, kill: kill, value: value, threat: threat, inHill: inHill });
    }
    if (!clear || p < 0.28) {
      bankCands.push({ e: e, value: value, ehp: ehp, eShield: eShield, dist: dist, lat: lat, inHill: inHill });
    }
  }
```
Note for bank cands: even if direct clear with p >=.28, skip bank; fine. For kill shot maybe direct is clear; okay.

Bank:
```
  bankCands.sort(function (a, b) { return b.value - a.value; });
  const bankOpts = [];
  const bn = Math.min(2, bankCands.length);
  for (let i = 0; i < bn; i++) {
    const bc = bankCands[i];
    const b = findBankShot(bc.e);
    if (!b) continue;
    const t = b.t;
    if (!(t > 0.05) || t > 1.4) continue;
    const er = bc.e.radius || tankR || 18;
    const spreadRaw = bc.lat * t * 0.2 + 65 * t * t + 16;
    const spread = Math.max(0, spreadRaw - er * 0.45);
    const p = _clamp(21 / (21 + spread), 0.02, 0.9);
    const kill = bc.eShield <= 0 && bc.ehp <= bankDmg;
    let score = bc.value * p * (bankDmg / baseDamage);
    if (kill) score += 10 * p + 5;
    bankOpts.push({ kind: 'bank', e: bc.e, angle: b.angle, p: p, t: t, dist: bc.dist, score: score, kill: kill, value: bc.value, threat: false, inHill: bc.inHill });
  }
```
bankDmg = baseDamage (bonus 0) so ratio 1.

Select:
```
  let best = null;
  for (let i = 0; i < directOpts.length; i++) {
    const o = directOpts[i];
    if (!best || o.score > best.score) best = o;
  }
  for (let i = 0; i < bankOpts.length; i++) {
    const o = bankOpts[i];
    if (!best || o.score > best.score) best = o;
  }
  if (best && best.kind === 'bank' && !best.kill && best.p < 0.34) best = null;
```
Then if best fire logic; else fallback. Note if best bank filtered null, fallback brick; could directOpts have candidate but bank higher? If bank was best and filtered, maybe direct candidate existed? bankCands only when !clear or p<0.28; if !clear there is no direct for that enemy but maybe another enemy direct lower score. Filtering to null loses direct option. Better: filter bankOpts before selection: only add bank if kill or p>=0.40. Let's do:
```
    if (!kill && p < 0.40) continue;
```
Then selection includes only valid banks. Remove null filter. Good. Also bank p formula maybe yields <0.4 for many; then no bank; fine.

Then:
```
  if (best) {
    memory.aimTargetId = best.e.id;
    aimAngle = best.angle;
    let pMin;
    if (best.kind === 'bank') pMin = best.kill ? 0.24 : 0.42;
    else if (best.kill) pMin = 0.12;
    else if (best.threat && best.dist < 170) pMin = 0.18;
    else if (best.inHill && best.dist < 230) pMin = 0.20;
    else pMin = 0.30;
    const er = best.e.radius || tankR || 18;
    const tol = best.kind === 'bank'
      ? Math.max(0.02, Math.min(0.085, Math.atan2(Math.max(7, er * 0.65), Math.max(60, best.dist))))
      : Math.max(0.028, Math.min(0.115, Math.atan2(er * 0.8, Math.max(70, best.dist))));
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
  } else { ... }
```
Wait `best.threat` for bank false; fine.

Fallback:
```
  } else {
    memory.aimTargetId = null;
    let aimed = false;
    if (currentBrick) {
      const bd = Math.hypot(currentBrick.x - me.x, currentBrick.y - me.y);
      if (bd < 150 && brickLineClear(me.x, me.y, currentBrick.x, currentBrick.y)) {
        const ang = Math.atan2(currentBrick.y - me.y, currentBrick.x - me.x);
        aimAngle = ang;
        aimed = true;
        if (ready && Math.abs(_normAng(ang - turretA)) <= 0.085) fire = true;
      }
    }
    if (!aimed) {
      enemyInfo.sort(function (a, b) { return b.value - a.value; });
      let brickOpt = null;
      const cn = Math.min(3, enemyInfo.length);
      for (let i = 0; i < cn; i++) {
        const inf = enemyInfo[i];
        if (!inf.inHill && inf.dist > 380) continue;
        const b = findBrickAttack(inf.e);
        if (b && (!brickOpt || b.dist < brickOpt.dist)) brickOpt = b;
      }
      if (brickOpt) {
        aimAngle = brickOpt.angle;
        aimed = true;
        memory.aimTargetId = brickOpt.targetId;
        if (ready && Math.abs(_normAng(brickOpt.angle - turretA)) <= 0.085) fire = true;
      }
    }
    if (!aimed) {
      let tr = null;
      for (let i = 0; i < enemyInfo.length; i++) {
        if (!tr || enemyInfo[i].dist < tr.dist) tr = enemyInfo[i];
      }
      if (tr) aimAngle = Math.atan2(tr.e.y - me.y, tr.e.x - me.x);
      else if (hillActive) aimAngle = Math.atan2(hy - me.y, hx - me.x);
      else aimAngle = me.angle;
    }
  }
```
Note if best exists but not yet aligned/fire false, aim tracks best angle; good. If best bank exists but p below threshold; still aims bank; if not fire, might hold aim on bank instead of direct; acceptable.

`brickLineClear` define near brick helpers. Let's implement:
```
  function brickLineClear(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return false;
    const steps = Math.max(1, Math.ceil(len / 6));
    for (let i = 1; i <= steps; i++) {
      const px = x1 + dx * (i / steps);
      const py = y1 + dy * (i / steps);
      const c = Math.floor(px / tile), r = Math.floor(py / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
      const idx = r * cols + c;
      if (blocked[idx]) return tileType[idx] === T_BRICK;
    }
    return false;
  }
```
If target brick center, at last sample enters brick → returns true if brick. If another brick earlier, returns true too; still breaks wall in that direction. If steel earlier returns false. Good. If target is brick cell and ray enters its boundary before center: true.

Potential issue: findBrickAttack aim at px,py on brick boundary point, not cell center; angle toward the point along enemy line; bullet hits brick there. Fine. BrickLineClear not used there.

Now say at end; memory.said etc. Need `best` accessible; yes.

What about `mmory.said` reset; tick 1 message. Note `say` allowed only optional; returning `say: undefined` maybe fine; prior returned say undefined. Prompt: 返回 {move,turn,aimAngle,fire,say}; say optional. Return `say: say` where undefined okay. Maybe only attach if defined? Objects with undefined property fine. We can do `const out = {move..., turn..., aimAngle..., fire:!!fire}; if (say) out.say = say; return out;` cleaner. Prior included say undefined; fine either. I'll include property only if string.

Now check `best` used in say condition: `best && best.inHill && best.e ...` good.

Say update `memory.lastSayTick = tick` if say assigned.

Order: tick1 branch sets memory.said = true. If tick===1 but memory.said already? reset sets false; tick 1 only once. Good.

Shift say: `memory.saidShift !== nextShiftTick`; nextShiftTick maybe 0? if ticksToShift >0 && <=180 and nextShiftTick not null; okay. When hill shifts, new nextShiftTick different; says again 3s before next shift. Good.

Low hp say: may repeat every 150 ticks while low; okay. Could gate with memory.lastLowSay? Not necessary; 2.5s intervals maybe annoying but acceptable; we want radio coordination. Maybe use 240 ticks (4s) for repeated; generic cooldown 150; set 200 for non-shift. Let's set canSay threshold 180 (3s). Shift message should not be blocked by recent message? Priority order tick1 > shift; if canSay false due recent low hp at just before shift, shift say lost. Check shift separately without canSay? Use:
```
  if (tick === 1 && !memory.said) ...
  else if (ticksToShift > 0 && ticksToShift <= 180 && nextShiftTick !== null && memory.saidShift !== nextShiftTick) {
    memory.saidShift = nextShiftTick; say = ...
  } else if (canSay && ...)
```
Shift can override cooldown since once per shift. Good. Then other messages gate canSay. When say set updates lastSayTick. Fine.

Also "断" condition when hill.ownerTeam enemy and outside hill; if enemy owns hill; contested maybe ownerTeam? Use condition regardless contested: if ownerTeam enemy and we are outside. Message "断 上口压进停分". Good. If enemy score close, maybe priority; fine.

Now review `tacticalScore` use of `ticksToShift`: if nextShiftTick undefined → 1e9 no. Good.

Potential bug: addCand uses `prevTac` defined in plan; closure. Fine.

Potential bug: in plan when pickup goal found, `bestGoal` pickup has kind 'pickup' and ptype; memory.goal used later pickup stop; good.

Path replan pickup verification before plan: uses pickups array current. Good.

Hill moved detection: memory.hillX/Y set at plan; if hill shifts, `Math.abs(memory.hillX - hx) > 18` triggers; if shift moves only 15px? Hill locations likely far; threshold 10 better. Use > 10. Also if hill active toggles? not. Fine.

What if first plan: memory.hillX undefined → hillMoved false; plan anyway due no goal. fine.

Now think about map #2 空旷狙击场: open arena, A* path direct; long range targets; bulletClear often clear; p threshold default 0.30 will prevent long shots beyond ~? stationary t=1 p=.26 → no fire at >360px stationary; moving even lower. So our bot won't engage beyond ~300px; but enemies might. In open sniper field, enemies with better aim may shoot from 400; but bullet travel 1.1s evade possible. Our bot closes to hill (center?) anyway; hill present; so engagement distance maybe ~200 near hill. Good. Bank shots off boundary might hit? findBankShot total <=640; could use; okay.

What about map #1 砖墙迷宫: lots of bricks; bulletClear fails if bricks between; findBrickAttack breaks bricks to enemy if no direct/bank; could waste many shots shooting bricks while moving; but bricks have 3 HP; shooting to open routes can be useful. But may reveal... Well okay. Also A* through corridors; if path uses bricks fallback. Potential issue: if no direct shot but bank shot exists high p, best bank chosen; else brick attack. Good.

Map #3 四象限据点: hill shifts among quadrants every 18s; our bot rotates as soon as hill changes; "提前3秒" hint: at <=3s moves toward center; also radio. But maybe hill positions are deterministic cycle? If I knew next hill location, could pre-rotate; but state doesn't give next. Could infer from map? Not specified. Don't guess. Mention as unknown/guess in notes: whether hill jumps quickly enough; pre-staging at center.

Now check scoring in hill: "hill.teamScores[self.team]" numeric; targetScore 100. We might want to prioritize killing enemy in hill to stop their scoring; value inHill +28; good.

Personal survival: evasion plus low HP retreat; but our hill bonus low HP still 12; might still stay inside when low because team needs; with alliesInHill>=2 factor 0.8 → ~9.5; outside nearby with danger lower may win; good.

One concern: our bot with high HP enters hill deep; with enemies shooting, evasion only evades bullets in flight; danger map from enemy turret helps choose less exposed spots but inside hill on open field all exposed; high HP stays; fine. Its survival likely decent due evasion.

Let's revisit the death analysis from prior round: our bot's last hits happened at low HP; our evasion was active but bullets came in bursts; maybe because multiple bullets tracked; we could improve evasion by choosing candidate that maximizes minimum distance to all bullets; already. But maybe pred margin too small: 46px but bullets at speed 360 move 6px/frame; sim dt 0.0225 ~1.35 frames; okay. Tank moves 105*0.0225=2.36px per sim step; candidate directions evaluated with full speed; good. Could increase threat detection margin to 180px? Currently threats included if min distance <160 at initial sim; actually trace min distance to current me; bullets approaching within 160 in next 0.9s included; threatRange filters. Fine. Evade margin 46; candidate must dodge. We can increase margin for high damage none; 46 okay. Maybe the issue is we fired while evading? fire false in death snapshots; we prioritized evade; died anyway due multiple bullets. In new mode evasion same; acceptable.

Maybe we can improve evasion by evaluating candidate trajectories more thoroughly for "min distance over all threats" already; but base take thresholds: `if (best.eval.clear > navClear + 8) take = true;` If navClear 44 (<46) and best clear 50, take condition: navClear<38 false; score diff maybe small; best clear > navClear+8 false (50>52 false); so no evade even though base would collide (clear<46 is collision threshold?). Wait threats min distance computed; collision radius tank 18 + bullet 3 = 21; minGlobal 44 is still safe margin 23px; eval score subtracts if <44; dangerMargin 46 means consider evade if clear <46, only 2px above 44; base clear e.g. 40 → navClear<38 false; score penalty (44-40)*1.7=-6.8; candidate clear 76 score 76 vs base score 40-6.8=33.2 → diff 42.8 → take. Fine. If base clear 45: penalty 0 (minGlobal 45 >44) sc=45; candidate clear 55 sc=55 diff 10 >3.5 → take. Good. If base clear 46–? baseEv.clear <46 false if 46; so won't evade bullets at 46px which is safe (21 collision; 25 margin). Fine.

One more: threat detection requires bullet within 160px current; a bullet at 200px moving toward me at 360 covers 162px in 0.45s; simulation intersects my candidate path? trace min distance to current me only, not path; threat included if trace comes within 160 of current me; a bullet aimed where I'll move in 0.9s could start >160 away and hit future path? threatRange covers distance up to 508; if bullet trace never within 160 of my current position, not included; but if it will hit my future position after I move, the initial trajectory might be 200px away from current me; we'd ignore it. That's a limitation from prior. We could include threats if within 220px of current me; increases threats count slightly. Or evaluate all bullets within threatRange (they trace; expensive but okay?) Bullets are aimed at us or others; including bullets that pass within 220 gives more lead time. Let's set threshold 200 instead of 160; threatRange already ~508. Evade eval threats count might increase; okay. Danger map also adds more; fine. Use 200. Could help survival. But 16ms limit; still likely okay (prior max 5.28ms with boss many bullets maybe). Increase to 190 compromise. Let's use 190.

Also margin maybe 48. Keep 46.

Now potential bug in threat trace: `if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;` b.botId is shooter's botId; if same botId (self) skip; fine. Enemy botId differs. Good.

Now write final code fully. Let me ensure all functions defined before use or hoisted. Function declarations hoist; variables `tacticalScore` uses alliesInHill declared with let before; okay.

Let me assemble final code in order:

1. think setup
2. hostile()
3. map arrays
4. resetTransient, reset calls
5. terrain helpers
6. zonePenalty
7. bullet trace & threats
8. danger
9. pickupValue
10. let alliesInHill=0;
11. tacticalScore, pickupScore
12. buildFaces, smoothPath, findPath, bouncePoint, findBankShot, findBrickAttack, brickLineClear, interceptTime
13. plan()
14. main loop plan trigger
15. nav section with currentBrick
16. unstick
17. move/turn
18. simTank/evalTrajectory/evasion
19. memory update prevX etc
20. combat
21. say
22. return

Note `memory.faces` used in findBankShot; plan builds; before combat plan always called first frame. Also reset sets null. In main loop if memory.goal && path etc; tick0 plan. Good.

Check `zonePenalty` used in A* hazard and maybe nowhere else. In plan pickups, if zoneActive? We use pickupScore no zone; zone inactive; fine. A* hazard add zone penalty only if zoneActive. Evasion eval zone only if zoneActive. Good.

A* hazard hill? Should we add attraction to hill? no.

A* hazard includes enemy proximity <58; danger from bullets. On path to hill could be blocked by hazard but cost additive; fine.

A* performance with danger float; okay.

Write `findPath` with `allowBrick` optional:
```
  function findPath(sx, sy, tx, ty, allowBrick) {
    let sc = _clamp(Math.floor(sx / tile), 0, cols - 1);
    ...
    if (blocked[sr*cols+sc]) { const nb = nearestWalkableCell(sc, sr, 6); ... }
```
If start in brick (can't normally) nearest walkable moves out; fine.
Goal:
```
    if (blocked[gr*cols+gc]) {
      const nb = nearestWalkableCell(gc, gr, 8);
      if (!nb) return null;
      gc = nb.c; gr = nb.r;
    }
```
If goal is brick cell and allowBrick, snapping to nearest walkable moves goal to adjacent walkable; path won't go into brick. But goals are hill points/pickups; fine. For allowBrick routing through bricks, goal walkable. Good.

In neighbor check:
```
        const ni = nr * cols + nc;
        if (closed[ni]) continue;
        const isBlocked = blocked[ni] === 1;
        if (isBlocked && !(allowBrick && tileType[ni] === T_BRICK)) continue;
        const step = (isBlocked ? 4.2 : moveCost[ni]) + hazard[ni];
```
Note start cell blocked? handled. Good.

Heuristic Manhattan * 0.69 same; if brick cost 4.2 per cell, heuristic consistent? 0.69 per cell step vs min step 0.55 (mud) +? Hmm prior 0.69 < min empty 1? Actually moveCost empty 1, boost 0.69; mud 1.8; hazard; heuristic 0.69 per cell (Manhattan) equals tile step? Wait grid step cost uses moveCost (1) per cell; heuristic 0.69 per cell if diagonal? A* with 4-neighbors Manhattan should heuristic ~0.7*Manhattan? Straight-line distance in cells is Manhattan; cost per step 1; heuristic 0.69*Manhattan consistent. Good.

Smoothing `maxJ = min(len-1, i+12)`; fine.

Now `plan` snap candidates and score. Note seen Uint8Array each plan; n up to 504. fine.

`nearestWalkableCell` when grid all blocked? returns after fallback loop maybe null; fine.

Potential issue: `addCand` for hill candidates filters dCz > hr+60; but when snapped from inside to walkable maybe outside hr+60 unlikely. fine.

Also in plan, when hillActive false addCand(hx,hy) only; tacticalScore uses dSelf -0.02 and upper pref etc, hill hb 0; so chooses center cell; okay.

Pickup limit `ed > 380`; in big maps 1120x720 max distance ~1330; fine.

Plan state memory.goal previous could be 'tactical' but stored bestGoal kind 'tactical' for hill; yes set kind 'tactical' in addCand. Fallback kind 'hill'. Pickup kind 'pickup'. prevTac only for tactical; when hill fallback goal kind hill, no stability; okay. Could treat kind hill also previous? minor.

Wait addCand sets bestGoal = {x: cx, y: cy, kind: 'tactical'}; good.

What about when goal tactical and reached navDist<8 → forceReplan true. Next plan prevTac from memory.goal current goal; tacticalScore gives +2 if candidate within 70; so stays near, maybe picks current cell and navDist 0? Path from cell center to same cell returns single node at center; me within 12 → idx last; navDist maybe ~0 → move 0; goal stays; forceReplan every frame? In nav: `if (idx === path.length - 1 && navDist < 8) memory.forceReplan = true;` then next frame plan again; while sitting in hill, plan every 8 frames normally? Actually if forceReplan set true each frame, plan every frame! That was in prior code too. Wait if path length 1 and navDist <8, memory.forceReplan = true; plan next frame; new goal may be same; every frame plan → performance maybe still fine (plan ~? 0.5ms), but unnecessary. Prior had same; avgMs 0.54 fine. But plan every frame wastes; could avoid forceReplan if goal kind tactical/hill and near: instead allow regular 8-tick replan. Only force when pickup reach. Let's change: only set forceReplan when goal.kind === 'pickup' and navDist <8? Pickup triggers auto pickup at 30; disappears; verification handles pickup forceReplan. If no pickup disappears because stopped 22 away (within 30 so picked). For tactical, don't force; when at goal, navDist<2 → move 0; regular replan every 8 ticks re-evaluates danger/enemies and moves. Good. So:
```
if (idx === path.length - 1 && navDist < 8 && memory.goal && memory.goal.kind === 'pickup') memory.forceReplan = true;
```
Actually for pickup stop at 22: navDist set d-22 = 0 when d<=23; pickup picked; next frame pickup check sets forceReplan. The nav force not needed. Remove nav forceReplan entirely? If path end reached for tactical, our plan loop updates every 8 frames; okay. For pickup, if we stopped near but autoPickup didn't trigger? radius is 30; stopD 22 from pickup center; within pickup radius; yes auto. But if pickup moved? no. Verification handles removal. Could keep force for pickup only if d<8; harmless. Let's do:
```
    if (idx === path.length - 1 && navDist < 8 && memory.goal && memory.goal.kind === 'pickup') memory.forceReplan = true;
```
Fine.

Also while loop advances idx if within 12 of intermediate nodes; if last node within 12, idx stays last; navDist <12; move with mag if navDist >=2: e.g., navDist=10 → move toward node; might jitter but okay; if goal cell center reachable within 8 triggers replan only pickup; otherwise regular 8 frames. If navDist between 2 and 12, it drives a little; goal candidates cell centers; will settle near. Good.

Pickup stop: if d<80, stopD 22; navDist = d-22; when d ~ 23 → navDist ~1 → move 0; picked. If not picked due radius? pickup radius tankR + 12 = 30 > 22; yes picked. Good.

Now `unstick` condition checks `Math.abs(memory.lastMove||0) > 0.25 && moved < 0.22`. At full speed 1.75px/frame; at 0.42 mag 0.73; if stuck against wall; triggers 9 frames. Good.

Now verify `simTank` standing candidate: uses chassisTarget me.angle; magMode 'stand' → mag=0 → xs constant; turn changes th but not used. wallAt 0. evalTrajectory minGlobal vs bullets; fine.

Evade when unstickActive: baseTr = simTank(me.angle,0,'stand'); if threats and need evade, evadeInfo can override unstick? In move section evade overrides nav/unstick since evade applied after unstick? Let's check prior order: unstickActive computed; move/turn set for unstick or nav; then evade computes; if evadeInfo then override turn/move. Yes evasion overrides. Good.

But evade candidate `simTank(chassisTarget, rev?-1:1, 'full')`: uses turn simulation from me.angle; candidate chassis target = ang + (rev?PI:0); with sign -1 for reverse to move in direction ang. In simTank, th turns toward chassisTarget, velocity = cos(th)*v where v = tankSpeed*ss*mag*sign. If rev true sign -1, chassisTarget=ang+PI; once th=ang+PI, velocity direction = th + PI (because sign -1) = ang → moves toward ang. Good. Turn diff from me.angle to chassisTarget correct. Movement command in actual: turn toward chassisTarget, move=rev?-1:1. Matches. Good.

But note in actual move when evade: `move = evadeInfo.reverse ? -1 : 1;` chassisTarget computed; turn clamp; fine.

One bug from prior: in `simTank`, when magMode 'nav', mag uses ad = abs(diff) where diff = chassisTarget - th; in actual nav, turn = clamp(nd*3.2) and mag based on abs(nd) where nd = navDesired - me.angle; same. Good.

Now final output should include sections. Let's craft 复盘与思考 in Chinese, concise but evidence-based.

Content:

## 复盘与思考

- 上轮 boss 第4轮实测：33.04 分第7（降2名/少7.77分），8胜11杀5死，324发95中（29.32%），伤害1896.93/承伤1976.77，均存45.63s，卡墙1.9%，炮口前被挡4.01%，泥地11.58%，圈伤228.43，折射13发282.13，拾取heal2/rapid6/shield10，超时0报错0。Honors 首杀、折射狙杀.
- 一处真影响：残血期没接上补给/脱离。5次死亡在42.8–57.0s，死前血量24.87/32.8/32.8/12.03/32.8，都是被追到100–250px补刀；如第1局第3270帧剩27.43血，一直拖到3417帧被Astra在142px击毁，期间没吃到维修包（全场heal只2次）。另外圈伤228.43是全血条两倍多，说明上版本对缩圈路线/进圈时机处理不好；但下轮无缩圈，这条不会成为主要矛盾，保留为教训。
- 认错：上轮喊"先拆泰坦盾活到最后"，实际击杀11但只活到45.63s，且无占点（boss模式无hill但说明我不在点）；本版不沿用boss的泰坦估值（+55、近远距离限制等），改成 hill 目标。
- 下轮 squad2 6v6 4图无缩圈准备怎么打：蓝队三席，随Neon封上口；每帧读 hill，优先在据点内 hr-5 内的上半区（hy-0.55hr）占点，高血先入，低血(<34/55)降低入圈权重，外撤/找维修；不进圈不追残；只打有视野的直射或高概率反弹；用“红/顶/断/转”短无线电与队友约定；提前3秒(nextShiftTick-tick<=180)向当前圈心收拢并报“转”，新点出现立即A*重规划；同队免友伤，开火只对 hostile；4图共用代码，依赖当帧grid/durability。
- 代码改动点：
  1. 删bossUnit/泰坦估值，目标价值改为 圈内+28、近圈+7、残血+6/14/26、圈内残血再+8，仍按最低血优先，确保“红”。
  2. 点位规划从safe zone改为hill圆环4层×16角+圈心+上口偏好点+来向最近点；tacticalScore加圈内权重34（低血按0.35/0.72折减，圈内友军≥2且我<62血再×0.8）、上口偏移惩罚、圈心/点内危险、敌人视线、队友间距、泥地/加速带；无圈伤逻辑只在zone.active时生效。
  3. 导航：8帧A*；目标点只绕hill，低血/低收益不捡远处道具；道具评分 heal>shield>rapid 与离圈代价挂钩；hill移位>10px立即重规划；加入brick迷宫 fallback：标准A*无路时把砖按高代价可通行，下一节点是砖则停住用炮击破（brickLineClear）后继续。
  4. 火控：直射用 interceptTime + 分段 kLead（0.96/0.92/0.85/0.75），容差按目标半径；抬高远距 p 门槛（普通0.30、圈内近距0.20、威胁0.18、击杀0.12）；反弹（1次）只在没直射或低p时找钢墙面，p>=0.40才打，击杀0.24；无目标才破砖；无视野时炮塔跟最近/最高价值敌人；省空射。
  5. 无线电：tick1 报分工；换点前3s报“转”；低血报“顶”；敌队占圈且我在圈外报“断”；锁定圈内残血报“红”；每次≥3s节流，最多24字。
  6. 生存/操作：沿用40步炮弹轨迹、16向正倒车避弹、卡墙倒车脱困；威胁纳入距离从160放宽到190px；保留 rulesVersion/map 重置。
- 打完看什么：hillScore/hillSec是否>0（最硬指标），每局占点秒数与圈内时间；shotsFired/命中率（目标>35%，别为省弹把DPS打没）；damageDealt/kills/deaths/avgSurvivalSec（目标少死于残血）；hill.teamScores能否到100；stuckRatio<1.5%、blockedShotRatio<3%、avgMs<8ms、timeouts=0/errors空；以及四图分别表现（按mapIndex）。
- 猜想/待验证：上口偏置在空旷狙击场是否弊大于利（-0.055距离权重）；低血折减是否太保守导致没人踩点；砖墙迷宫 fallback 破砖是否比绕路更慢；hill移位后A* 8帧重规划及时性；pMin 提高到0.30后 DPS 与命中率能否兼顾；未交手，不做胜负预测。

## 战术笔记

Include full notes updated. Should include prior rounds plus round 4 data and round 5 plan/expectations. Keep concise but full. Include the key numbers and changes, what to verify. Also mention code internals briefly (p thresholds, weights) so next round can iterate. Need "需要更新私有备忘时写「## 战术笔记」全文". I'll write full notes with rounds 1-4 and round 5 setup.

## 赛后发言

One or two sentences ≤24 chars? The say radio in bot is 24 per message; 赛后发言 to lounge maybe not specified limit? "一两句就好". Shouldn't mention assistant. Could say: "上轮11杀活45.6秒，残血没接上维修包是硬伤；这轮三席封上口，据点分先拿，红顶断转照做。" That's decent. Need maybe mention opponents? Not necessary. Keep two sentences.

Now code: let me write it fully and carefully.

I'll double check some subtle logic in plan:

```
      const addCand = function (x, y) { ... };
```
`prevTac` defined before. `seen` includes candidate cell indices; if multiple radii map to same cell, skip after first; fine.

Plan order: compute hill candidates first; then pickups. If pickup score > bestScore replace. If best goal pickup previously and still valid, commitment +3; fine. If pickup score slightly lower than hill but previous pickup? no commitment only when scoring that pickup.

After plan, memory.goal = bestGoal; `memory.path` uses path; smoothPath after findPath. If path is allowBrick through bricks, smoothing: `segClear(cx,cy,raw[j].x,raw[j].y,clearR,0)`; raw[j] maybe brick center blocked → circleBlocked returns true unless j==i? For j=i, if cx=me and raw[i] brick center, segClear false; so far=i; push brick center. Next iteration cx=brick center, i+1... segClear from brick center: circleBlocked at start (i=0 sample at brick center) true → false; far=i; push next raw node (which is beyond brick) but path segment from brick center... `segClear` immediately checks at d=0 brick center with radius; returns false; so no smoothing across brick; out contains raw nodes each; good. When brick destroyed later, path nodes beyond; nav moves. After brick destroyed, raw path node brick cell now walkable; movement through; good. But path is from planning before destruction; after destruction blocked changes; path still okay (allows brick now). We might force replan when block changes? Not necessary; path nodes valid cells. Good.

Wait smoothing from brick center to next raw node: `segClear(cx=brick center, raw[i+1], clearR)` sees start inside blocked brick (since blocked still true at planning) and returns false; so it won't skip; out gets raw[i+1] too; path includes brick center then next. Good.

A* hazard computed from danger at plan time; fine.

`plan()` calls `buildFaces()` every 8 frames; faces loop over grid 504 tiles; fine.

`faces` includes boundary; boundary bounce works; steel faces; brick faces not.

One performance concern: `buildFaces` every 8 frames creates arrays; fine.

Now let me check say branch variable `best` declared with `let best = null;` before loops; accessible in say. Yes combat is before say.

Now if tick===1 and memory.said false, say tick1; doesn't check canSay. Good. memory.lastSayTick set to tick. Fine.

Potential issue: tick===1 but if `say` limit counts code points; Chinese fine.

Now code for memory reset called before `memory.mapIndex` assignment; but `resetTransient` sets some memory fields. At tick 0 resets. Then `memory.mapIndex = mapIndex`. Good. On map change reset.

Potential issue in resetTransient: memory.said = false; but tick 1 of new map? tick resets to 0 each match; mapIndex changes reset; tick===1 memory.said false → says again. Good. When mapIndex repeats? e.g., maps 0,1,2,3 all different; okay. tick 0 always reset anyway each match. Good.

What if memory persists between matches and tick returns 0; reset. fine.

Let me consider `state.self.team` for team scores; in 6v6 team presumably "blue"/"red"; keys in teamScores "blue"/"red"; comparing tk !== me.team fine. If team undefined? then enemyHillScore picks maybe own? squad2 team defined. fine.

One more: `friendlyFire` false; bullets from allies skip in threats; hostile enemies filter same team. Good.

Let me think about combat when enemies list includes all 6 alive; we select best target; no memory of previous target beyond aimTargetId +9. Good.

Do we need to ensure we don't shoot through allies? bullets don't friendly fire; if engine treats ally tanks as blockers? "同队免友伤" suggests ally bullets may pass or hit but no damage; uncertain. If ally blocks bullets physically, firing through ally wastes; but no info. I think bullets don't hit allies at all (team collision filter). Fine.

Let me also consider hill coordinates may change while memory.path computed; replan triggered by hillMoved check using memory.hillX/Y from last plan. Good. If hill shifts mid-frame at tick; state.hill updated; detected; plan immediately; good.

Now write final code text. Ensure no accidental use of undefined `safeR` when zone inactive (safeR=0; not used except maybe zonePenalty? zonePenalty returns 0 if !zoneActive; okay; evalTrajectory uses zx,zy,zr only inside zoneActive guard; A* hazard uses zone penalty only if zoneActive? Let's code:
```
        if (zoneActive) {
          const dcz = Math.hypot(x - zx, y - zy);
          if (dcz > zr - 10) h += 7 + (dcz - (zr - 10)) * 0.5;
        }
```
Good.

In evalTrajectory:
```
    let maxZoneEx = 0;
    if (zoneActive) {
      for (...) { ... }
    }
```
fine.

Pickup threat none.

Double-check `traceBullet` uses `b.maxBounces !== undefined ? b.maxBounces - (b.bounces || 0) : maxBounces - (b.bounces || 0);` rules maxBounces=1. Good.

Threat detection threshold 190: inside trace loop min distance to me < 190^2. threatRange uses SIM_N etc. Danger map adds danger along all threats; more danger near paths; fine.

Let's think if raising threshold to 190 causes evalTrajectory threats many (all enemy bullets whose infinite trace passes near me in 0.9s). With 5 enemies firing every .82s, bullets live 5s; could be 25 bullets; many aimed at me or near hill; min distance <190 maybe 10-15. Evasion evaluates 34 trajectories × 15 × 41 ≈ 20,900 iterations plus allocations; okay maybe 2-4ms. Good.

Could optimize sim arrays reuse? not needed.

Now check `evalTrajectory` uses `threats[ti].dmg`; trace has dmg set when pushed; yes.

In `simTank` `terrainSpeedAt` depends on blocked; if in mud etc; okay.

One more potential improvement: during evasion when we are in hill and inside, candidate eval doesn't reward staying in hill; base nav trajectory heads toward goal inside; alternative might step outside hill slightly if safer; okay.

Now let me write code in final. I need ensure code indentation and syntax.

Let me write out and mentally lint key parts:

- `const T_...` etc.
- map loop uses `dur && dur[r] ? dur[r] : null`; if durability maybe 2D array; fine.
- `moveCost[idx] = ...` for blocked 99; for allowBrick we override.
- `resetTransient` function defined and called; uses memory.
- `terrainSpeedAt`, `pointBlocked`, `circleBlocked`, `segClear`, `fastLos`, `bulletClear`
- `nearestWalkableCell`
- `zonePenalty` maybe not used anywhere! Plan pickups no zone; A* uses zoneActive direct. Could remove; or keep harmless. I'll use it maybe in pickupScore? no; keep unused or remove to keep clean. Remove function zonePenalty if unused. Actually might use for fallback; no. Remove.

- `traceBullet`, threat loop.
- danger map.
- `pickupValue`, `pickupScore`, `tacticalScore`.
- `buildFaces`, `smoothPath`, `findPath`, `bouncePoint`, `findBankShot`, `findBrickAttack`, `brickLineClear`, `interceptTime`.
- `plan`.
- main.

Let me be careful with `alliesInHill` assigned inside plan but declared before tacticalScore: `let alliesInHill = 0;` yes.

Inside plan `const prev = memory.goal;` before maybe updating; okay.

In plan addCand uses `bestScore`, `bestGoal` declared with let in plan; closure modifies; fine.

After adding hill candidates and pickups, if no bestGoal fallback. When `hillActive` true but all candidates rejected because dCz > hr+60? addCand snaps; should find something; fallback if needed.

FindPath call with goal maybe `bestGoal` from pickup that is on blocked tile due brick? pickups not. fine.

Main plan condition:
```
  if (memory.goal && memory.goal.kind === 'pickup') { ... }
  if (memory.hillX !== undefined && (Math.abs(memory.hillX - hx) > 10 || Math.abs(memory.hillY - hy) > 10)) memory.forceReplan = true;
  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 || (tick - (memory.planTick || -999)) >= 8) plan();
```
If memory.hillX undefined on first frame, plan due !memory.goal. good.

Navigation: set currentBrick.

Unstick code: uses `memory.unstickUntil`, etc. `let unstickActive = tick < (memory.unstickUntil || 0);` then detection. If stuck triggers sets unstickActive true. Good.

Evade: `if (threats.length > 0)`. baseTr uses unstickActive/navDist. Good.

In movement: for unstick, chassisTarget = norm(unstickHeading + (reverse?PI:0)); turn diff*3.2; if abs(diff)<0.38 move = reverse?-0.95:0.95 else 0. Good. For normal nav: nd = norm(navDesired - me.angle); turn; ad; mag; move=mag. Good. If currentBrick stop navDist=0 → move=0; turn=0. Then evasion may override. Good.

One issue: when navDist=0 and no threats, move=0,turn=0; memory.lastMove=0; unstick reset. Turret works independently. fine.

After movement, `memory.prevX = me.x; ...` set before combat; fine.

Combat uses `currentBrick` variable from nav; if currentBrick set, fallback aims; good.

Now write `findBankShot` as prior but adjust uses no e.vx clamp? It uses evx/evy raw maybe >170; prior didn't clamp; okay; maybe clamp to maxEv; let's keep raw? Enemy speed max 152 (boost) so fine. Use raw.

Inside findBankShot, use `me.x`,`me.y`. It iterates faces; total time filters 1.28; with bullet 360 total <=640; okay. Bounce count 1. Good.

`findBrickAttack` uses `len - 18` limit to skip enemy radius; if brick immediately at enemy? fine. It returns type brick; start from me; if first blocked tile is steel returns null. Good. If brick at distance <4? if d starts at 4; okay. Limit len>25; fine.

`interceptTime` same.

Potential bug: `enemyInfo` includes enemies with p etc; sorting by value; fine.

Now say: set memory.saidShift = nextShiftTick even if shift message not actually used? Only inside branch when we set say; yes.

Should say contain no newline; fine.

Let's also maybe radio "顶" when hp<34; if hp remains low after 3s repeat; acceptable.

Now final answer.

Before final, let me reconsider one tactical nuance: hill radius 92; team scores when sole team in circle. If our whole blue team piles in hill (all 6), sole team gets 10/s; if red enters contested, no points; fight. Our bot as 3rd seat goes upper inside; helps numeric presence. Good.

Hill shifts every 18s: if no team reaches 100 in 18s? 10/s*18=180 possible if sole whole time; actually target 100 so sole occupancy 10s wins; shifts every 18s only matters if contested. So after shift new hill; if teams contest old, hill moves; we rotate. Pre-shift staging at center may pull us off valuable hill 3s before shift while still can score; but if no one has 100 by then, scoring stops at shift; pulling slightly to center in last 3s loses some points (up to 30) potentially delaying win; maybe not desirable! Captain said "提前3秒换点接力" meaning rotate before shift; but if our team is sole owner with score 70, pulling off 3s early could cost 30 pts and delay; bad. The new hill location unknown; pulling to center may or may not help. Better to not abandon hill before shift; instead stay and collect points until shift, then rotate fast. Yet implement "转" radio as notification, and "侧翼先收" maybe flankers adjust; but for scoring efficiency, stay inside hill and keep scoring until the shift tick. The engine moves hill at nextShiftTick; if we leave early, enemy might enter and contest, losing points. So modify tactical scoring: at ticksToShift<=180, do NOT pull toward center; maybe keep scoring. But we can still send "转" radio and prepare path? Hmm. Captain's explicit order: "提前3秒换点接力" and radio "转 换点前3秒侧翼先收". As flanker, maybe "先收" means stop pushing, fall back to hill/edge, not chase. Our bot already doesn't chase. We can interpret "转" as stop chasing/regroup at a safe point near hill center? But pulling toward center for 3s while in hill: center is inside hill; current upper point is inside; moving to center is still inside hill, so still scoring! Wait center is inside hill; dH center vs upper; tactical scoring stages within hr*0.45 (41px) still inside hill (92). So we don't leave hill; we just move from upper position (y-50) to center (y-0) which is inside; scoring continues. Actually the added penalty for dH>hr*0.45 pulls toward center; upper at y-50 => dH=50 > 41; small penalty 0.36; negligible. So we stay inside hill. New hill unknown; center is equally distant average. But upper point also inside; no big difference. Fine; no scoring loss. Good. Maybe remove or keep; it's tiny. Keep.

Similarly "圈内只打有视野的" implemented direct requires LOS; bank uses wall bounce (has path segments but enemy not direct visible? bank is by reflection, arguably allowed as "借墙"; our bot can bank only steel; fine). "不隔墙空放" we only break bricks when no target and path needed or brick attack on enemy; okay.

One more thought: our bot's `findBrickAttack` in fallback can cause firing at bricks behind which an enemy is; this is not "空放" exactly; it opens wall. But could cost chip damage opportunity? Only when no direct/bank target. Fine.

Let me also consider if hill's location can be on mud/boost tile; no issue.

Now final. Ensure code includes no markdown issues; code fence javascript.

Let me write final answer with sections. Length moderate but okay. Need no emojis. Let's compose.

Double-check the code text for accidental mistakes: I'll write now.

One possible bug: in `think`, I use `state.zone` etc; fine. In `resetTransient`, references `memory` from outer; good.

In `findPath`, variable `parent` Int16Array(n) with n up to 504; fine. heap functions same.

In A* hazard, `for (let ei...)` within plan builds hazard per cell; loops 504*5; okay.

In tacticalScore `enemyHillScore` constant; fine.

In pickupValue for rapid: `if (typeof me.rapid === 'number') rem = me.rapid; else if (me.rapid) rem = 8;` if me.rapid is true, rem 8 >1.5 → 0; good. If rapid is false →0 → value 18. Good.

In damage base, shield mechanics: if eShield >0 kill false; okay.

In `brickLineClear`, if target brick cell but there is empty path to boundary; returns true at brick; good. If target is far and another brick earlier, returns true; fine.

In `findBrickAttack`, if enemy behind brick and another brick first, returns first; fine.

Let me check state.hill nextShiftTick semantics: maybe nextShiftTick is tick when hill will shift; our ticksToShift = nextShiftTick - tick. If nextShiftTick 0 or undefined; fine. If nextShiftTick is in milliseconds? Prompt says ticks; fine.

One thing: hill radius 92; `inHill` check `dhe < hr + 6` for enemy value; fine.

`hr * 0.55` = 50.6; upper point y 309.4; inside hill since 50.6<92. Good.

Now produce final.

## 完整回复

## 复盘与思考

上轮 boss 实测：33.04 分第 7，8 胜、11 杀、5 死，324 发 95 中（29.32%），伤害 1896.93、承伤 1976.77，均存 45.63 秒；卡墙 1.9%，炮口前被挡 4.01%，圈伤 228.43；折射 13 发 282.13 伤害；拾取 heal 2、rapid 6、shield 10；超时 0、报错 0。

真正影响输赢的是残血期没有接上补给或脱离。5 次死亡分别在 42.8 至 57.0 秒，死前血量只有 24.87、32.8、32.8、12.03、32.8，都是被对手追到 100 至 250px 内补刀。第 1 局第 3270 帧剩 27.43 血，拖到 3417 帧被 `gpt-6-3-astra` 在 142px 击毁，期间没有吃到维修包，全场也只吃了 2 个。圈伤 228.43 也说明上版进圈路线有亏，但下轮无缩圈，这条只作教训、不改主逻辑。

上轮喊“先拆泰坦盾、活到最后”没兑现，认。本版不再是猎 Boss：删除泰坦估值和缩圈优先，改为围绕 `state.hill` 打。

下轮 squad2 准备：蓝队三席，随 Neon 封上口；高血先进圈，低血减权重后撤或找维修包；不追残；只打有视野的直射或高概率反弹；换点前 3 秒向圈心收拢并报“转”，新点一出现立即重规划；按“红”集火圈内最低血、按“顶”高低血接力、按“断”进圈停分。4 张图共用代码，全部依赖当帧 `grid`、`durability`、`hill`。

具体改动：
- 目标选择：删 `bossUnit` 和泰坦 +55 权重；改为圈内 +28、近圈 +7、残血 +6/+14/+26、圈内残血再加 +8；`aimTargetId` 延续 +9。
- 走位：候选点改为 hill 周围 4 层半径 × 16 个角度 + 圈心 + 上口偏好点（`hy-0.55*hr`）+ 来向最近点；`tacticalScore` 给圈内 34 分，低血按 0.35/0.72 折减，圈内友军 ≥2 且我 <62 血再 ×0.8；上口偏置权重 0.055；加入危险、敌人视线、队友间距、泥地/加速带惩罚；圈内低血时仍可退到边缘，不硬送。
- 导航：每 8 帧 A*；点位改变后按 hill 移位 >10px 立即重规划；标准 A* 无路时允许砖墙以 4.2 代价通行，下一节点是砖就停住打砖；道具只在 `heal <45%` 时放宽离圈距离，其他道具不追远。
- 火控：直射用 `interceptTime` + 分段提前量 0.96/0.92/0.85/0.75；普通 pMin 0.30，圈内近距 0.20，威胁近距 0.18，击杀 0.12；反弹只在无直射或低 p 时找钢墙，非击杀 p≥0.40、击杀 p≥0.24 才打；无目标才破砖；无视野时炮塔预跟最近敌人；不隔墙空放。
- 生存：沿用 40 步弹道预测、16 向正倒车避弹、卡墙倒车脱困；威胁捕捉半径从 160px 提到 190px；无缩圈时不再产生圈伤逻辑；`rulesVersion`/地图变化清瞬态。
- 无线电：开局报分工；换点前 3 秒报“转”；低血报“顶”；敌队占圈且我在圈外报“断”；锁定圈内残血报“红”；非换点消息至少间隔 3 秒，全部 ≤24 字。

打完看：`hillScore`/`hillSec` 是否大于 0（最硬指标）；每局占点秒数；命中率能否到 35% 以上；击杀/死亡/均存是否少死于残血；`hill.teamScores` 能否先到 100；`stuckRatio` <1.5%、`blockedShotRatio` <3%、`avgMs` <8ms、`timeouts` 0、`errors` 空；按 4 张图分别看差异。

猜想待验证：上口偏置在空旷狙击场是否过重；低血折减是否偏保守导致圈内人不够；砖墙迷宫破砖 fallback 是否比绕路慢；hill 移位后 8 帧重规划是否够快；pMin 提高后 DPS 与命中率能否兼顾。未交手，不做胜负预测。

## 战术笔记

- 第 1 轮 ffa：第 9 名、9.09 分、0 胜、2 杀、命中 28.89%、均存 8.97 秒。
- 第 2 轮 ffa：第 6 名、28.27 分、0 胜、1 杀；236 发 31 中（13.14%）；408 伤害 / 440 承伤；均存 54.35 秒；圈伤 6.77；卡墙 0.57%；炮口被挡 1.69%；超时 0、报错 0；avgMs 1.31、maxMs 6.08。
- 第 3 轮 ricochet：第 5 名、40.81 分、0 胜、4 杀 4 死；183 发 37 中（20.22%）；498 伤害 / 442 承伤；均存 50.88 秒；圈伤 38.27；卡墙 0.47%；炮口被挡 2.19%；拾取 heal 2 / rapid 5 / shield 1；折射 5 发 99.4 伤害；超时 0、报错 0；avgMs 1.66、maxMs 5.29。
- 第 4 轮 boss：第 7 名、33.04 分、8 胜、11 杀 5 死；324 发 95 中（29.32%）；1896.93 伤害 / 1976.77 承伤；均存 45.63 秒；圈伤 228.43；卡墙 1.9%；炮口前被挡 4.01%；泥地 11.58%；折射 13 发 282.13 伤害；拾取 heal 2 / rapid 6 / shield 10；荣誉首杀、折射狙杀；超时 0、报错 0；avgMs 0.545、maxMs 5.28。逐局死亡：第 1 局 3417 帧被 astra 在 142px 击毁，死前 27.43→24.87 血拖了 2.45 秒；第 3 局 3308 帧被 neon 击毁；第 4 局 2933 帧被 sol 击毁；第 8 局 3404 帧被 minimax 击毁；第 9 局 2566 帧被 kimi-k3-1-pro 击毁。死前血量均 ≤32.8，残血期缺维修/脱离是主因；replay 中多次出现炮弹 15 帧前已在途而未躲开。
- 第 5 轮环境：squad2 6v6、无缩圈、无圈伤、4 局 #0 十字要塞→#1 砖墙迷宫→#2 空旷狙击场→#3 四象限据点；hill 初始中心 (560,360)、半径 92、每 18 秒（1080 帧）转移、目标 100 分；独占每秒 +10 团队分，个人圈分按比例 +1/25 分；击杀 +3，100 有效伤害 +1；同队免友伤；每车 baseDamage 14，冷却 0.82，bounces=1。我是蓝队三席，分工随 Neon 封上口；队长暗号：红=集火圈内最低血，顶=高血先入低血撤，断=最近队友进圈停分，转=换点前 3 秒侧翼收。
- 本版改动：删除 bossUnit/泰坦权重；hill 圈内目标权重 34，低血折减 0.35（<34）和 0.72（<55），圈内友军≥2 且我<62 再×0.8；上口偏好 `hy-0.55*hr` 惩罚 0.055；hill 移位 >10px 强制重规划；候选点 4 层半径×16 角 + 圈心 + 上口 + 来向；目标价值圈内 +28、近圈 +7、残血 +26/+14/+6、圈内残血 +8；直射 pMin 普通 0.30 / 圈内近距 0.20 / 威胁 0.18 / 击杀 0.12；反弹非击杀 p≥0.40、击杀 ≥0.24；阈值检验后退；A* 砖墙 fallback（砖代价 4.2，下一节点是砖就停住打砖）；威胁捕捉 190px；无线电“红顶断转”节流 3 秒。
- 保留：40 步弹道预测、16 向正倒避弹、卡墙脱困、8 帧重规划、提前量分段、`rulesVersion`/map 重置、道具估值。
- 待验证/猜想：上口偏置在空旷狙击场是否弊大于利；低血折减是否导致占点真空；砖墙迷宫破砖 fallback 是否划算；hill 刚移位后 8 帧重规划是否够快；pMin 0.30 后 DPS 是否够；圈内残血是否会因 `inHill` 权重被拖死；四象限 18 秒换点节奏下是否需要更早预判（当前无下一圈位置，只能贴圈心等新点）。
- 下轮重点看：hillScore、hillSec、每局 teamScores 进度、命中率（目标 >35%）、shotsFired、damageDealt、kills/deaths、avgSurvivalSec、stuckRatio、blockedShotRatio、mudRatio、avgMs/maxMs、timeouts/errors、4 图分图数据；若命中率升但伤害降，回调 pMin；若占点低，查圈内权重与低血折减；若仍残血死，查 heal 距离上限和救援路线。

## 赛后发言

上轮 11 杀活 45.6 秒，残血没接上维修包是硬伤；这轮三席封上口，先把据点分拿稳，红顶断转照做。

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
  const bounceBonus = rules.ricochetDamageBonus !== undefined ? rules.ricochetDamageBonus : 0;
  const baseDamage = rules.damage || 14;
  const friendlyFire = !!rules.friendlyFire;
  const hp = me.hp !== undefined ? me.hp : maxHp;

  const zone = state.zone || {};
  const zoneActive = !!zone.active;
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));

  const hill = state.hill || {};
  const hillActive = hill.active !== false && hill.x !== undefined && hill.y !== undefined;
  const hx = (hill.x !== undefined && hill.x !== null) ? hill.x : W / 2;
  const hy = (hill.y !== undefined && hill.y !== null) ? hill.y : H / 2;
  const hr = Math.max(20, (hill.radius !== undefined && hill.radius !== null) ? hill.radius : 92);
  const nextShiftTick = (typeof hill.nextShiftTick === 'number') ? hill.nextShiftTick : null;
  const ticksToShift = nextShiftTick !== null ? (nextShiftTick - tick) : 1e9;
  let enemyHillScore = 0;
  if (hill.teamScores) {
    for (const tk in hill.teamScores) {
      if (tk !== me.team) {
        const sv = hill.teamScores[tk];
        if (typeof sv === 'number' && sv > enemyHillScore) enemyHillScore = sv;
      }
    }
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  function hostile(e) {
    if (!e) return false;
    if (e.hp !== undefined && e.hp <= 0) return false;
    if (me.id !== undefined && e.id === me.id) return false;
    if (!friendlyFire && me.team !== undefined && e.team !== undefined && e.team === me.team) return false;
    return true;
  }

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

  const scenario = state.scenario || {};
  const mapIndex = scenario.mapIndex !== undefined ? scenario.mapIndex : -1;
  const rulesVersion = state.rulesVersion !== undefined
    ? state.rulesVersion
    : (rules.rulesVersion !== undefined ? rules.rulesVersion : 0);

  function resetTransient() {
    memory.path = null;
    memory.goal = null;
    memory.pathIdx = 0;
    memory.planTick = -999;
    memory.forceReplan = true;
    memory.faces = null;
    memory.targetId = null;
    memory.aimTargetId = null;
    memory.evadeHeading = null;
    memory.evadeMode = undefined;
    memory.unstickUntil = 0;
    memory.unstickHeading = undefined;
    memory.unstickReverse = false;
    memory.stuckFrames = 0;
    memory.lastMove = 0;
    memory.lastTurn = 0;
    memory.prevX = undefined;
    memory.prevY = undefined;
    memory.said = false;
    memory.lastSayTick = -999;
    memory.saidShift = null;
    memory.hillX = undefined;
    memory.hillY = undefined;
  }

  if (tick === 0) resetTransient();
  if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) resetTransient();
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) resetTransient();
  memory.mapIndex = mapIndex;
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

  function brickLineClear(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return false;
    const steps = Math.max(1, Math.ceil(len / 6));
    for (let i = 1; i <= steps; i++) {
      const px = x1 + dx * (i / steps);
      const py = y1 + dy * (i / steps);
      const c = Math.floor(px / tile), r = Math.floor(py / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
      const idx = r * cols + c;
      if (blocked[idx]) return tileType[idx] === T_BRICK;
    }
    return false;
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

  const SIM_DT = 0.0225;
  const SIM_N = 40;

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
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 110;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b) continue;
    if (b.owner === me.id) continue;
    if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;
    if (!friendlyFire && me.team !== undefined && b.team !== undefined && b.team === me.team) continue;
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
    if (min2 < 190 * 190) {
      tr.dmg = (b.damage !== undefined && b.damage > 0) ? b.damage : baseDamage;
      threats.push(tr);
    }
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
    const w0 = (tr.dmg || baseDamage) / baseDamage;
    for (let k = 1; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      addDanger(tr.xs[k], tr.ys[k], w0 * 1.25 * (1 - k / (SIM_N + 2)));
    }
  }
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!hostile(e)) continue;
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
      const missing = Math.max(0, maxHp - hp);
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * healRatio) * 0.85;
      if (hp < maxHp * 0.5) v += 14;
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : 22;
    if (type === 'rapid') {
      let rem = 0;
      if (typeof me.rapid === 'number') rem = me.rapid;
      else if (me.rapid) rem = 8;
      if (rem > 1.5) return 0;
      return 18;
    }
    return 0;
  }

  let alliesInHill = 0;

  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.02;
    const dH = Math.hypot(px - hx, py - hy);
    const inside = dH < hr - 5;
    if (hillActive) {
      let hb;
      if (inside) hb = 34;
      else if (dH < hr + 16) hb = 18;
      else hb = Math.max(0, 24 - (dH - hr) * 0.14);
      if (hp < 34) hb *= 0.35;
      else if (hp < 55) hb *= 0.72;
      if (alliesInHill >= 2 && hp < 62) hb *= 0.8;
      if (enemyHillScore >= 70) hb += inside ? 8 : 2;
      s += hb;
      if (ticksToShift <= 180 && ticksToShift > 0) {
        s -= Math.max(0, dH - hr * 0.45) * 0.04;
      }
    }
    const upperX = hx;
    const upperY = hy - hr * 0.55;
    const dUp = Math.hypot(px - upperX, py - upperY);
    s -= Math.min(dUp, 150) * 0.055;

    if (tileType[idx] === T_MUD) s -= 1.4;
    else if (tileType[idx] === T_BOOST) s += 0.7;

    s -= Math.min(danger[idx] || 0, 12) * 0.55;

    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 240) crowdPen += (240 - d) * 0.02;
      if (d < 430) {
        if (fastLos(px, py, e.x, e.y)) {
          losCount += 1;
          if (d < 240) losPen += (240 - d) * 0.012;
          const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
          const toCand = Math.atan2(py - e.y, px - e.x);
          if (Math.abs(_normAng(et - toCand)) < 0.3) losPen += 2.2;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 130) s -= (130 - near) * 0.22;
    else if (near > 300) s += Math.min(2, (near - 300) * 0.012);
    if (losCount === 0) s += 1.5;
    else if (losCount === 1) s += 0.9;
    else if (losCount >= 3) s -= (losCount - 2) * 1.2;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!circleBlocked(px + Math.cos(a) * 36, py + Math.sin(a) * 36, tankR - 4)) open++;
    }
    if (open < 3) s -= (3 - open) * 3.2;
    s += Math.min(open, 6) * 0.15;

    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (!a) continue;
      const da = Math.hypot(px - a.x, py - a.y);
      if (da < 46) s -= (46 - da) * 0.12;
    }

    if (prevTac) {
      const dprev = Math.hypot(px - prevTac.x, py - prevTac.y);
      if (dprev < 70) s += 2.0;
    }
    return s;
  }

  function pickupScore(p, val, dist, idx, dh) {
    let s = val * 1.15 - dist * 0.03;
    if (hillActive) s -= Math.max(0, dh - hr) * 0.09;
    s -= Math.min(danger[idx] || 0, 12) * 0.6;
    let minE = 1e9;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const de = Math.hypot(e.x - p.x, e.y - p.y);
      if (de < minE) minE = de;
    }
    if (minE < 80) s -= 18;
    else if (minE < 150) s -= 7;
    if (p.type === 'heal' && hp < 50) s += 10;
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

  function findPath(sx, sy, tx, ty, allowBrick) {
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
        let h = 0;
        if (zoneActive) {
          const dcz = Math.hypot(x - zx, y - zy);
          if (dcz > zr - 10) h += 7 + (dcz - (zr - 10)) * 0.5;
        }
        h += Math.min(danger[idx] || 0, 8) * 0.85;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!hostile(e)) continue;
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
        if (closed[ni]) continue;
        const isBlk = blocked[ni] === 1;
        if (isBlk && !(allowBrick && tileType[ni] === T_BRICK)) continue;
        const step = (isBlk ? 4.2 : moveCost[ni]) + hazard[ni];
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
    if (len <= 25 || len > 460) return null;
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
    memory.hillX = hx;
    memory.hillY = hy;

    alliesInHill = 0;
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (a && Math.hypot(a.x - hx, a.y - hy) < hr - 2) alliesInHill++;
    }

    const prev = memory.goal;
    const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
    let bestGoal = null;
    let bestScore = -1e9;
    const seen = new Uint8Array(n);

    const addCand = function (x, y) {
      let c = Math.floor(x / tile), r = Math.floor(y / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return;
      let idx = r * cols + c;
      if (blocked[idx]) {
        let bc = -1, br = -1, bd = 1e9;
        for (let dr = -3; dr <= 3; dr++) {
          for (let dc = -3; dc <= 3; dc++) {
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
      if (hillActive) {
        const dCz = Math.hypot(cx - hx, cy - hy);
        if (dCz > hr + 60) return;
      }
      const sc = tacticalScore(cx, cy, idx, prevTac);
      if (sc > bestScore) {
        bestScore = sc;
        bestGoal = { x: cx, y: cy, kind: 'tactical' };
      }
    };

    if (hillActive) {
      const radii = [0.28, 0.58, 0.84, 1.02];
      const angN = 16;
      for (let ri = 0; ri < radii.length; ri++) {
        const rad = hr * radii[ri];
        for (let k = 0; k < angN; k++) {
          const a = k * (Math.PI * 2 / angN);
          addCand(hx + Math.cos(a) * rad, hy + Math.sin(a) * rad);
        }
      }
      addCand(hx, hy);
      addCand(hx, hy - hr * 0.55);
      if (Math.hypot(me.x - hx, me.y - hy) > hr) {
        const a = Math.atan2(me.y - hy, me.x - hx);
        addCand(hx + Math.cos(a) * (hr - 10), hy + Math.sin(a) * (hr - 10));
      }
    } else {
      addCand(hx, hy);
    }

    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (!p || p.x === undefined || p.y === undefined) continue;
      const val = pickupValue(p);
      if (val <= 0.5) continue;
      const ed = Math.hypot(p.x - me.x, p.y - me.y);
      if (ed > 380) continue;
      const dh = Math.hypot(p.x - hx, p.y - hy);
      if (hillActive) {
        const maxDh = (p.type === 'heal' && hp < 45) ? hr + 260 : hr + 130;
        if (dh > maxDh) continue;
      }
      const pc = Math.floor(p.x / tile), pr = Math.floor(p.y / tile);
      if (pc < 0 || pc >= cols || pr < 0 || pr >= rows) continue;
      const pidx = pr * cols + pc;
      if (blocked[pidx]) continue;
      let sc = pickupScore(p, val, ed, pidx, dh);
      if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) sc += 3;
      if (sc > bestScore) {
        bestScore = sc;
        bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
      }
    }

    if (!bestGoal) {
      if (hillActive) bestGoal = { x: hx, y: hy, kind: 'hill' };
      else bestGoal = { x: me.x, y: me.y, kind: 'stay' };
    }

    let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y, false);
    if (!path || !path.length) {
      path = findPath(me.x, me.y, bestGoal.x, bestGoal.y, true);
    }
    if ((!path || !path.length) && hillActive) {
      const nb = nearestWalkableCell(Math.floor(hx / tile), Math.floor(hy / tile), 8);
      if (nb) {
        const gx = (nb.c + 0.5) * tile, gy = (nb.r + 0.5) * tile;
        let p2 = findPath(me.x, me.y, gx, gy, false);
        if (!p2 || !p2.length) p2 = findPath(me.x, me.y, gx, gy, true);
        if (p2 && p2.length) {
          path = p2;
          bestGoal = { x: gx, y: gy, kind: 'hill' };
        }
      }
    }
    if (path && path.length) path = smoothPath(path, me.x, me.y);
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
  if (memory.hillX !== undefined &&
      (Math.abs(memory.hillX - hx) > 10 || Math.abs(memory.hillY - hy) > 10)) {
    memory.forceReplan = true;
  }
  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 ||
      (tick - (memory.planTick || -999)) >= 8) {
    plan();
  }

  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  let currentBrick = null;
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
    const nc = Math.floor(node.x / tile), nr = Math.floor(node.y / tile);
    let nodeBlocked = false, nodeBrick = false;
    if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
      const nidx = nr * cols + nc;
      nodeBlocked = blocked[nidx] === 1;
      nodeBrick = nodeBlocked && tileType[nidx] === T_BRICK;
    }
    if (nodeBrick && navDist < 105) {
      currentBrick = { x: node.x, y: node.y };
      navDist = 0;
    }
    if (idx === path.length - 1 && navDist < 8 && memory.goal && memory.goal.kind === 'pickup') {
      memory.forceReplan = true;
    }
  }

  if (!currentBrick && memory.goal && memory.goal.kind === 'pickup') {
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
      if (circleBlocked(nx, ny, tankR - 1.2)) {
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
    let minGlobal = 76;
    let expoPen = 0;
    for (let ti = 0; ti < threats.length; ti++) {
      const bt = threats[ti];
      const margin = 46;
      let minD = 76;
      for (let i = 0; i <= SIM_N; i++) {
        if (!bt.al[i]) continue;
        const dx = tr.xs[i] - bt.xs[i];
        const dy = tr.ys[i] - bt.ys[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) minD = Math.sqrt(d2);
      }
      if (minD < minGlobal) minGlobal = minD;
      if (minD < margin) expoPen += (margin - minD) * 0.45;
    }
    let maxZoneEx = 0;
    if (zoneActive) {
      for (let i = 0; i <= SIM_N; i++) {
        const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
        const d = Math.sqrt(dx * dx + dy * dy);
        const ex = d - (zr - 4);
        if (ex > maxZoneEx) maxZoneEx = ex;
      }
    }
    let sc = Math.min(minGlobal, 76);
    if (minGlobal < 44) sc -= (44 - minGlobal) * 1.7;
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
    if (baseEv.clear < 46) {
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
            sc += 3.0;
          }
          if (!best || sc > best.score) {
            best = { angle: ang, reverse: rev, score: sc, eval: ev };
          }
        }
      }
      if (best) {
        const navClear = baseEv.clear;
        let take = false;
        if (navClear < 38 && best.eval.clear > navClear + 1.5) take = true;
        if (best.eval.score > baseEv.score + 3.5) take = true;
        if (best.eval.clear > navClear + 8) take = true;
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
  const ready = (me.cooldown === undefined ? 0 : me.cooldown) <= 0.06;
  const turretA = me.turretAngle !== undefined ? me.turretAngle : me.angle;
  let aimAngle = me.angle;
  let fire = false;

  const bankDmg = baseDamage * (1 + bounceBonus);
  const directOpts = [];
  const bankCands = [];
  const enemyInfo = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!hostile(e)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const targetR = e.radius || tankR || 18;
    const dhe = Math.hypot(e.x - hx, e.y - hy);
    const inHill = dhe < hr + 6;
    const nearHill = dhe < hr + 110;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    const maxEv = tankSpeed * boostScale + 2;
    if (esp > maxEv) { evx *= maxEv / esp; evy *= maxEv / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.30;
    const lost = Math.max(0, emax - ehp);

    let value = 42 - dist * 0.045 + lost * 0.16;
    if (inHill) value += 28;
    else if (nearHill) value += 7;
    if (ehp <= baseDamage) value += 26;
    else if (ehp <= baseDamage * 2) value += 14;
    else if (ehp <= baseDamage * 3) value += 6;
    if (inHill && ehp <= baseDamage * 3) value += 8;
    if (eShield > 0) value -= 6;
    if (e.rapid) value += 3;
    if (threat) value += 10;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += 5;
    if (dist < 150) value += 6;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 9;

    enemyInfo.push({ e: e, value: value, dist: dist, inHill: inHill });

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead = 0.86;
    if (t <= 0.25) kLead = 0.96;
    else if (t <= 0.45) kLead = 0.92;
    else if (t <= 0.70) kLead = 0.85;
    else kLead = 0.75;
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spreadRaw = (1 - kLead) * lat * t + 58 * t * t + 12;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
    const p = _clamp(21 / (21 + spread), 0.02, 0.94);
    const clear = (t > 0.02 && t < 1.7 && dist < 640) && bulletClear(me.x, me.y, tx, ty);
    if (clear) {
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 10 * p + 5;
      directOpts.push({
        kind: 'direct', e: e, angle: Math.atan2(ty - me.y, tx - me.x),
        p: p, t: t, dist: dist, score: score, kill: kill, value: value,
        threat: threat, inHill: inHill
      });
    }
    if (!clear || p < 0.28) {
      bankCands.push({
        e: e, value: value, ehp: ehp, eShield: eShield,
        dist: dist, lat: lat, inHill: inHill
      });
    }
  }

  bankCands.sort(function (a, b) { return b.value - a.value; });
  const bankOpts = [];
  const bn = Math.min(2, bankCands.length);
  for (let i = 0; i < bn; i++) {
    const bc = bankCands[i];
    const b = findBankShot(bc.e);
    if (!b) continue;
    const t = b.t;
    if (!(t > 0.05) || t > 1.4) continue;
    const er = bc.e.radius || tankR || 18;
    const spreadRaw = bc.lat * t * 0.2 + 65 * t * t + 16;
    const spread = Math.max(0, spreadRaw - er * 0.45);
    const p = _clamp(21 / (21 + spread), 0.02, 0.9);
    const kill = bc.eShield <= 0 && bc.ehp <= bankDmg;
    if (!kill && p < 0.40) continue;
    let score = bc.value * p * (bankDmg / baseDamage);
    if (kill) score += 10 * p + 5;
    bankOpts.push({
      kind: 'bank', e: bc.e, angle: b.angle, p: p, t: t, dist: bc.dist,
      score: score, kill: kill, value: bc.value, threat: false,
      inHill: bc.inHill, d1: b.d1
    });
  }

  let best = null;
  for (let i = 0; i < directOpts.length; i++) {
    const o = directOpts[i];
    if (!best || o.score > best.score) best = o;
  }
  for (let i = 0; i < bankOpts.length; i++) {
    const o = bankOpts[i];
    if (!best || o.score > best.score) best = o;
  }

  if (best) {
    memory.aimTargetId = best.e.id;
    aimAngle = best.angle;
    let pMin;
    if (best.kind === 'bank') pMin = best.kill ? 0.24 : 0.42;
    else if (best.kill) pMin = 0.12;
    else if (best.threat && best.dist < 170) pMin = 0.18;
    else if (best.inHill && best.dist < 230) pMin = 0.20;
    else pMin = 0.30;
    const er = best.e.radius || tankR || 18;
    const tol = best.kind === 'bank'
      ? Math.max(0.02, Math.min(0.085, Math.atan2(Math.max(7, er * 0.65), Math.max(60, best.dist))))
      : Math.max(0.028, Math.min(0.115, Math.atan2(er * 0.8, Math.max(70, best.dist))));
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) {
      fire = true;
    }
  } else {
    memory.aimTargetId = null;
    let aimed = false;
    if (currentBrick) {
      const bd = Math.hypot(currentBrick.x - me.x, currentBrick.y - me.y);
      if (bd < 150 && brickLineClear(me.x, me.y, currentBrick.x, currentBrick.y)) {
        const ang = Math.atan2(currentBrick.y - me.y, currentBrick.x - me.x);
        aimAngle = ang;
        aimed = true;
        if (ready && Math.abs(_normAng(ang - turretA)) <= 0.085) fire = true;
      }
    }
    if (!aimed) {
      enemyInfo.sort(function (a, b) { return b.value - a.value; });
      let brickOpt = null;
      const cn = Math.min(3, enemyInfo.length);
      for (let i = 0; i < cn; i++) {
        const inf = enemyInfo[i];
        if (!inf.inHill && inf.dist > 380) continue;
        const b = findBrickAttack(inf.e);
        if (b && (!brickOpt || b.dist < brickOpt.dist)) brickOpt = b;
      }
      if (brickOpt) {
        aimAngle = brickOpt.angle;
        aimed = true;
        memory.aimTargetId = brickOpt.targetId;
        if (ready && Math.abs(_normAng(brickOpt.angle - turretA)) <= 0.085) fire = true;
      }
    }
    if (!aimed) {
      let tr = null;
      for (let i = 0; i < enemyInfo.length; i++) {
        if (!tr || enemyInfo[i].dist < tr.dist) tr = enemyInfo[i];
      }
      if (tr) aimAngle = Math.atan2(tr.e.y - me.y, tr.e.x - me.x);
      else if (hillActive) aimAngle = Math.atan2(hy - me.y, hx - me.x);
      else aimAngle = me.angle;
    }
  }

  let say;
  const canSay = tick - (memory.lastSayTick === undefined ? -999 : memory.lastSayTick) >= 180;
  if (tick === 1 && !memory.said) {
    memory.said = true;
    say = '三席封上口，占点优先，集火圈内低血';
  } else if (ticksToShift > 0 && ticksToShift <= 180 && nextShiftTick !== null &&
             memory.saidShift !== nextShiftTick) {
    memory.saidShift = nextShiftTick;
    say = '转 三秒后换点，侧翼先收';
  } else if (canSay && hp < 34) {
    say = '顶 我低血后撤，高血顶上';
  } else if (canSay && hillActive && hill.ownerTeam && hill.ownerTeam !== me.team &&
             Math.hypot(me.x - hx, me.y - hy) > hr) {
    say = '断 上口压进停分';
  } else if (canSay && best && best.inHill && best.e &&
             (best.e.hp !== undefined ? best.e.hp : maxHp) <= baseDamage * 3) {
    say = '红 集火圈内残血';
  }
  if (say) {
    memory.lastSayTick = tick;
    if (say.length > 24) say = say.slice(0, 24);
  }

  const out = {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire
  };
  if (say) out.say = say;
  return out;
}
```