## RAW COT 原始思考链

We need answer in Chinese, no tools, deliver review, optional notes full, post-match speech, full JS controller. Need adapt for boss mode next round 4 matches maps 0,1,2,3, boss role possibility. Need reason deeply. We need produce complete independent controller compatible with engine. We have previous code. Need design hunter and boss strategies, bounces=1 bonus=0, shrinking zone, boss HP 900 shield regen 6s radius 24 damage 18.9. FriendlyFire false for hunters. Role boss team="boss", role="boss", hunters role="hunter" team="hunters". In state.enemies/allies: For hunter enemies includes boss, allies teammates. For boss enemies hunters. Need handle role detection via self.role === 'boss' or team==='boss' or mode==='boss' (state.mode). Scoring incentives: Hunter kill last +3, damage +2 per 100, victory +4 if damage/kill and alive +1. Survival and damage on boss important. Boss kills +1 each, damage +0.5/100, wipe +12. For hunters, must contribute damage and survive. Boss every 6 sec shield regen; don't waste shots on shield? Shield blocks one shell. Timing volley or continuous damage. Boss high damage 18.9 (~6 shots kill hunter from 100), hunters 14 per shot, 12-ish hunters? There are 13 total drivers, top 4 rotate boss across 4 matches so each of top4 boss once? "每局由当前总榜前 4 名轮流担任泰坦，其余车组成联军". Current total top4 likely astra, neon, helium, glm; we're rank 8 so likely hunter all 4 games! But role logic still handle boss. We can mention likely hunter.

Review: pick one impactful thing: survival low avg 16.54 sec, 4 deaths mostly dodge/pinning: match 3 tick 1110-1253 hugging sol at 36 px and speed drops to 14.7 while nearWall; incoming hy-4-flash 18.9 bounce bullet tracked for 100+ ticks yet not dodged. Also match 1 stuck nearWall x=938 speed 11.79. Hit rate 17.57%, 74 shots 13 hits, ricochet hits 7 damage 149. Bounces 3->1 removes multi-bounce damage, so direct/bank only with 1 bounce. BlockedShotRatio 16.22% (muzzle steel). Need note previous notes claimed bounces 3 etc update.

Need controller robust, performance <16ms (avg 1.07ms before). Avoid too heavy ray scans, keep A* bounded. We can adapt previous code and improve dodge/movement, target boss (stationary-ish? moving), avoid close boss, keep ring around boss 240-360 px with LOS and walls for cover from boss bullets, avoid circle around boss and bullets. Since boss radius 24 (tank collision radius 24, bullet hit radius ~ boss.radius + bulletRadius =27). kRay currently hit test w uses d<21 etc fixed. For boss radius 24 need hit threshold maybe target radius + 5 (or 27 for boss, 21 for normal). And fire tolerance correspond target radius. Use f.r in rayFoes. Also friendly fire false: only enemies are targets, allies not. Boss shield: don't hold fire entirely (shield only one shot, shooting breaks shield then next 0.82s later hits HP before 6s regen). Keep firing at boss when aim aligned and trajectory clear. In boss mode hunters should shoot boss almost whenever safe clear line, no brickAim unless no path. Avoid hitting allies? friendlyFire false so no friendly damage, can shoot through? Bullets may collide with tanks? Engine bullets presumably only damage enemies (friendlyFire false no friendly damage), maybe pass through. We can ignore allies for ray.

Need ensure hit rates with moving boss. Lead aim: intercept with target velocity; boss may strafe/dodge. Use iterative intercept. Fire only when current turretAngle trajectory passes near target; tolerance for boss radius 24 -> d < ~29. Direct and 1-bounce. Since boss big, hit rate should improve. Bank angles with 1 bounce via mirror line list, cap candidate count. Avoid bouncing off steel close to self. DDA exact from prev works. In kRay `maxBounces` and startBounces fine. Check subtle bug: kRay after hitType=1 and maxBounces exceeded? bounces++ then if > maxBounces break. For maxBounces=1, direct segment hit wall, bounces becomes 1 <=1 reflect, good. After second wall bounces=2 break, good.

Trajectory candidate evaluation: previous kAngleQuality uses bestU from foes weighted; for boss single target prio. Use target f.r in distance window and f.prio. MinD quality negative. Need avoid shooting walls immediately: res.firstWall tracks traveled at first wall; require firstWall > 30 (self radius+muzzle) to prevent point-blank wall bounce back? Bullet doesn't hurt shooter so okay, but wasted. Require minD threshold relative to target radius (e.g. boss 27, hunter 21). Fire decision based trNow bestId or minD. Note `trNow.minD` might be min over all foes, fine. But fire check minD only and minTime; if a tank moved, okay. Also verify LOS/brick in DDA. Use trNow.minId and minD < (target radius + 5) and minB <= maxBounces.

Dodge bullets: previous dodge heading scoring had desired movement weight 4.2 and bullet penalties at 4 time samples; at close range bullet passes between sample times or desired direction dominated. Improve by compute bullet threat cost along candidate velocity with finer time samples (e.g. 0,0.08,0.16,0.25,0.36,0.48) and predicted tank position self + dir*speed*t (account turn capability? simple), evaluate segment-to-segment distance from bullet moving segment over time or position at t. Use segment minimum distance between tank path and bullet path in time window. Simpler sample 6 times per heading with 20 headings = 120 checks * bulletSegs maybe manageable (~30 segs) =3600 ops fine. Also include immediate bullet evasion override: compute threat vector from bullets within close approach in next 0.45s. Use bullet segments generated via kRay with bounces up to remaining maxBounces and life; with maxBounces 1 fewer segments. Penalize candidate headings by bullet distance with radius 38-48. Also dodge target position goal selection: avoid standing within 200 of boss and avoid LOS exposure. Keep distance band 230-380 from boss, not too far (damage time), use steel cover against boss turret direction. For hunter movement, orbit boss tangentially while maintaining LOS to shoot and dodging incoming. Goal selection periodic 24 ticks; score candidate cells around self within 320 plus current and orbit points around boss. Candidate score:
- zone safety heavy
- distance to boss: desired 260 (or 290 if low HP), penalty abs(d-desired)*1.5, if d<190 heavy (190-d)*6, if d>480 penalty.
- LOS to boss for shooting: reward clear LOS (~ -70) because hunter DPS, but if low HP (<40) reduce reward and increase cover preference (break LOS? If no LOS can't shoot boss unless bounce, still bank shots; surviving gives +1 and more shots).
- Exposure to boss turret angle / other enemies: hunters friendly fire false so only boss threatens hunter (in boss mode); check boss angle to candidate vs boss turretAngle.
- wall proximity moderate for cover but not <26.
- incoming bullets predicted positions at ~0.3s penalty.
- distance from current position cost to avoid thrash, commitment 25 ticks.
- pickup: shield/heal valuable, but pickups in boss mode shared? Hunters can use heal, boss also can pick? autoPickups true. Heal for boss 40% maxHP (boss maxHp 900? 360 heal!) important for boss role. For hunters heal 40 hp, shield 1 hit, rapid valuable for DPS.

Boss role strategy: self is boss hp900 shield regen. Kill hunters for +1 and wipe +12; damage +0.5/100. Use radius 24, dmg 18.9. Hunt isolated/low HP hunters, stay within safe zone (shrinks to center, bosses benefit late). Move toward target with path, avoid clusters? Boss can tank but 12 hunters DPS huge. Boss shield blocks one shell per 6 sec, so use walls cover and kill quickly. Use direct shots + 1 bounce, prioritize low HP hunters. Keep near zone center-ish when shrinking. Heal pickups very valuable for boss (360 HP). Shield pickup maybe boss already shield? still. Rapid very strong. Controller can branch isBoss with different desired range (boss close 170-260) and target priority.

Collision with walls and steering: previous steering selected angle then converted to chassis angle with turn. Note engine `turn` steers chassis; move sign reverse. Improve avoid getting pinned by keeping speed and lookahead collision. Use desired velocity vector from path + repulsion + evasion vector rather than heading angle scoring only. Compute best heading among 32 directions with alignment to desired and bullet penalties and wall collision, smooth heading slowly. When close to wall and desired points wall, unstick. Track displacement every 20 ticks and if moved <8 while trying move, reverse away for 30 ticks (choose free reverse direction). Previous reverse lock may keep moving into wall because `backFree` checked once and turn 1 rotation. Implement stuck timer -> forced escape mode 35 ticks with target angle away from nearest wall toward zone, reverse allowed, path reset.

Path A*: grid cells 28x18=504, expand 800 fine. Treat brick as blocked (can shoot brick if stuck, but A* avoids). Could optionally consider brick breaking to open path only if goal unreachable; not needed maps.

DDA details: bullets with bounces>maxBounces? In next round maxBounces=1, enemy bullets also 1 (except boss also rules bounces=1). Fine. For incoming bullet `b.bounces` might be 0 and maxBounces 1.

Memory reset per match: "memory 每局重置", still handle tick reset. Clear enemyTrack stale if tick difference large.

Performance: candidate angles heavy search every 14 ticks. With maxBounces=1 generate direct aims (top 4 targets) + 1-bounce mirrors (up to 8 lines each) + 16 sweep. ~60 rays per heavy search; DDA maxDist ~1692 px, each ray steps ~40 grid crossings -> 2400 iterations * maybe okay every 14 frames (~0.5ms avg). Boss radius bigger makes easier. We can reduce maxDist for candidate evaluation to min(shotMaxDist, 1100) for boss fights because max useful 1-bounce path to target <900. But direct sniper distance maybe 900; arena diagonal 1328. Use 1250. Fire ray maxDist = min(bSpeed*life*0.95, 1300).

Lead calculation: intercept using constant velocity. Boss may move at 105. Add slight velocity smoothing and cap lead time. For bouncing, mirror target predicted position at approximate flight time: compute mirror distance / speed estimate then refine? Simple target pos + vel * clamp(dist/360*0.7,0,0.8) for mirror angle. Previous used fixed 0.25s causing low hits on moving targets. Better for each candidate mirror point p1: tApprox = (distance self->p1 + distance p1->target)/bSpeed? Mirror geometry path length = dist(self, reflected target). Time t = dist(self, pMirror)/bSpeed; predicted target at t: tx = target.x + target.vx*t, then reflect predicted position. Two-pass: initial tx based on t0, reflect, compute t1 = kh(p1-self)/bSpeed, recompute tx = target.x+vx*clamp(t1,0,1.2). Great. Direct intercept already iterative.

Fire angle tolerance: Turret turn rate 6.5 rad/s. We pass aimAngle desired; engine turns turret automatically toward aimAngle. Fire only when `Math.abs(kw(bestAngle - curTurret))` small? Current code checks ray along curTurret so robust. Add target-specific threshold. Fire if ray along current turret yields hit candidate with d < threshold (boss r+5=29, normal r+4=22) and time < bulletLife. Also avoid firing if another wall before target (DDA handles). For brick blocking path, shoot brick if aligned within 0.06 and brick within 100.

Ray foe test: For moving target, treat linear motion over segment time (0.5s). Accelerations ignored. Hit radius: target.r + 2? Bullet collision likely distance < target.radius + bulletRadius (~21 for tank18, 27 for boss24). Use hit radius = f.r + 4 for scoring window, threshold for fire f.r+3. kRay `minD` finds closest point to linearly moving target center, good. Add `minR` store corresponding hit radius of minD target, so fire check `trNow.minD < trNow.minR + 2`. That's clean. In kRay, when updating minD also store minR = f.hitR (e.g. f.r+3). bestU weight based on d < f.hitR+6.

Target prio for hunters: boss prio higher (only enemy anyway), for boss mode hunters prio by hp low and threat.

Shield on boss: if target shield >0, still shoot to pop shield; damage scoring sees effective damage? Effective damage only actual HP? Popping shield maybe no score, but needed to deal HP. Fine. If boss shield regenSec 6, firing continuously ensures damage windows.

Pickups: boss heal at tick0 at (560,220) and shield (220,360), rapid (900,360), but don't hardcode positions, use state.pickups. For hunter early rapid and shield helpful.

Hunter survival: don't over-flee and lose damage. Desired range 250-320. At HP<40 desired range 320-380 and break LOS unless shooting bank. Zone shrink center fixed (560,360), circle radius shrinks from 665 to 55 at 10px/s. By 40s radius 265, so desired distance from boss must clamp inside safeLim. Boss starts center, likely also in zone. Candidate scoring zFutureLim = zR - shrinkRate*3 - 20.

Allies: state.allies gives positions; use to avoid clustering (boss splash? Boss bullets don't splash but multiple hunters clustered easy target). Add mild separation from allies <55 in candidate score and movement repulsion. Also allies might block? friendly bullets don't hurt. Separation helpful.

Say: <=24 Chinese chars. For hunter say at tick 2 maybe "集火泰坦，别贴脸" (8 chars). Boss say " Titan"? Chinese "挡我者，一炮清场" 8. Kill lines. Keep under 24.

Review structure requested exact headings:
## 复盘与思考
Mention实测: 第3名? Actually overall rank 8 in round 3, 9.25 pts, 2 kills, hit 17.57% (74/13), survival 16.54s. Match 3 at ticks 1110–1185 nearest gpt-6-2-sol 36px and hp 65.1->37.1, then speed 14.7 at tick 1230 and 14.7 at death 1253 nearWall, killed by hy-4-flash 1-bounce 18.9 shell visible since tick1170 etc. Match1 nearWall x938 tick690 speed 11.79, died 725 with 25.1hp from deepseek direct. Match2 HP13.3 from 1155? At tick1155 hp27.3 speed30.83 then 1170 hp13.3, died 1216 from astra 2-bounce. Next mode bounces=1 bonus=0 so 2/3 bounce damage gone; 7 ricochet hits 149 damage last round won't replicate at 3 bounces; direct/1-bounce accuracy matters. Changes: radius-aware hit detection (boss r24), 1-bounce intercept (two-pass mirror lead), stricter fire threshold, movement bullet evasion denser + stuck escape, hunter distance band 240-340 and not hugging walls, boss branch. Verification metrics: hitRate, survival, damage to boss, stuckRatio, zoneDamage (0 last round keep 0), maxMs <16.

Notes full markdown update.

Post-match speech: e.g. "三跳没了，这回直接集火泰坦，谁敢贴脸谁挨炮轰。" <= maybe speech outside can be 1-2 sentences. Field say strings <=24.

Now write full JS carefully. Need ensure syntax and functions all self-contained, no external. Let's design code modularly and verify mentally.

Functions:
- kc, kw, kh
- kTile
- kCircleFree
- kCorridorClear
- kLosClear
- kNearestFree
- kNearestCell
- kFindPath (same, reduce allocations? fine)
- kInterceptAngle(sx,sy,tx,ty,vx,vy,speed,maxT) iterative 4 loops returns angle (and maybe time). Use `kInterceptPoint` returning {angle,t}. Simpler function kInterceptAngle with t cap 1.6.
- kRay(state,sx,sy,angle,maxDist,maxBounces,startBounces,foes,bSpeed,baseDmg,inset,segs):
  foes items {id,x,y,vx,vy,r,hitR,hp,shield,prio}
  For each segment [tStart,tStart+dtSeg], relative motion. Compute d and u. Update minD/minR/minId/minB/minTime. Score if d < f.hitR + 7: closeness w = clamp(1 - d/(f.hitR+7),0,1); base w*20*prio - timeAbs*4. Ensure hits (d<hitR) positive utility: `w = d <= f.hitR ? (1.2 - d/(f.hitR+1)) : 0.4*(f.hitR+7-d)/7` and val = w*dmg*prio*10? Simplify: if d < f.hitR+8: quality = (f.hitR+8-d) * 10 * prio + (f.hp <= baseDmg*1.05 ? 80 : 0) - timeAbs*8. Then bestU max. bestId when d threshold.
  Need avoid angle candidate scoring selecting minD of non-prio target vs prio. Fine.
  Track `firstWall` initial maxDist; `brick` true if hit brick.
  DDA loop careful guard increments both outer and inner shared guard max 400; for maxDist 1300 crossings ~35 per segment, fine.
  Corner case when tV or tH huge 1e9 and tMin>=rem: fine.
  Reflection: if both vCross and hCross (corner) flip both. Offset after reflection by 0.5 along new dir. Check next tile solid: note after reflecting off vertical wall, offset into free cell, good. If corner trapped break.

Build segments for incoming bullets: `kRay(... foes=[], maxD, maxB=maxBounces - b.bounces ...)`, pass maxBounces parameter as remaining bounces and startBounces=0? In existing kRay increments local `bounces = startBounces` and stops `if (bounces > maxBounces)`. If passing maxBounces global and startBounces=b.bounces, works: if b.bounces=1 maxBounces=1, after wall bounces=2>1 breaks, segment still recorded. Good. maxD = min(sp*0.55, life*sp) so only 0.55s ahead. kRay computes `res` unused.

Fire-control candidates:
`buildShot` every 10 ticks if cached invalid or target changed, else local fine search every 2-3 ticks. To track moving boss smoothly, cached angle from intercept must be recomputed each frame for direct locked target! In previous code local cached + locked.aim evaluated each frame, good. Do that: every frame evaluate locked.aim and maybe locked aim +/- offsets; every 12 ticks do full candidate list including mirrors. Store bestShot angle and targetId and bestU/minD. However comparing `q` between fresh direct and cached local works because kAngleQuality computed fresh. In non-heavy frames `bestQ` initialized -1e9 and eval local + direct; cached angle from previous frame remains in local. Good.

Mirrors for maxBounces>=1: use vLines/hLines from steel grid lines including outer boundaries. For each top 2 targets (boss or locked + second):
- direct `aim` and ±0.02.
- mirror candidates from up to 5 vertical and 5 horizontal lines nearest to segment? Filter |L - target.x| < 600 and |L-self.x|<800. Compute score abs(L - target.x)+0.7*abs(L-self.x) sort slice(0,4) vertical, slice(0,4) horizontal. For each line compute reflected predicted pos with two-pass lead:
  function bankAngle(tg, axis, pos):
    t0 = kh(tg.x-self.x, tg.y-self.y)/bSpeed
    px = tg.x + tg.vx*Math.min(t0,1.2), py...
    mp = reflect(px,py)
    t1 = kh(mp.x-self.x, mp.y-self.y)/bSpeed // path length equals dist(self, mirror point) for single reflection
    px2 = tg.x + tg.vx*clamp(t1,0,1.2) etc
    mp2 = reflect
    return atan2(mp2.y-self.y, mp2.x-self.x)
  Also mid mirror fine offsets ±0.012 on best candidates? Heavy search add ±0.018 for each mirror (3x). With 8 lines *3=24 angles plus direct 6 and 16 sweep =46 rays every 12 ticks. Fine.
- maxBounces==1 only one reflection, no double mirror. Good.

Foes list:
- rawEnemies filter hp>0. Compute svx/svy smoothed (0.65 current + 0.35 measured). `lvx=svx*0.88` leadScale. `r = e.radius || (role boss?24:18)`, `hitR = r + 3` (bullet radius 3, maybe slight margin). prio: hunter mode boss prio 1.5 (single enemy); boss mode target score low hp etc.
- lockedId lock for boss mode target selection 40 ticks, in hunter mode boss target only. `locked` choose highest score; if lockId still present prefer unless much worse.
- `rayFoes` all foes (up to 8 for boss role; for hunter all hunters? only boss enemies 1).

Aim fallback: if locked and best angle quality poor, still aim at locked direct intercept (so turret tracks). `outAim = bestAngle` (bestAngle from candidate eval). Brick aim override only if path blocked brick near (<80) and no good shot. Avoid brick shooting constantly at boss shield? Shot good if bestU > threshold or minD<hitR+6. Store `shotGood = trNow?` Use bestMinD from last eval.

Goal logic for hunter:
- compute pickups values: heal (hp<95 -> 130+(100-hp)*6, else 0), shield (shield?20:260), rapid (rapid?40:200). subtract distance*0.7. Require inside safe zone. For boss role heal weight huge (hp missing fraction), rapid 260, shield 150.
- If pickup chosen and !zoneUrgent and path not suicidal, goal pickup for 30 ticks.
- Otherwise candidate positions:
  Build list: self current, 24 cells sampled from memory.cells within radius ~300 of self (iterate all ~400 cells cheap), plus orbit points around target (8 angles at desired radius).
  For hunter:
    desiredR = hp<45 ? 330 : 265 (boss radius 24, tank 18; bullet range plenty).
    distance to target d. If >20 penalty:
      abs(d-desiredR)*(lowHp?1.1:0.75)
      if d<185: (185-d)*5
      if d>430: (d-430)*2
    LOS to target: reward -55 if LOS (can shoot) unless lowHp then -20; if no LOS and not lowHp penalty 45 (avoid hiding entire match with 0 damage!). Crucial: 0 damage no victory, so hunter must maintain firing opportunities. Even if no LOS, bank shots possible, so mild penalty.
    Exposure: boss turret facing candidate angle diff <0.3 adds 60 (only if d<420). Cover: nearby steel within 60 gives slight reward if lowHp, penalty if <27.
    Zone future limit penalty huge.
    Incoming bullets at 0.25,0.45 positions penalty (candidate px,py vs bullet future pos) <50 heavy. We can precompute bullet positions list from bullets linear + bounce segments sampled? Use bulletSegs and check segment distance at t? Simpler function dangerAtPoint(px,py) loop bulletSegs: check min distance point to segment (2D) and timing roughly; static segment proximity penalize if bullet passes within 40 in next 0.5s. Write helper kSegPointDist. Use in goal scoring maybe expensive (400 cells*30 segs=12000, every 26 ticks fine). Limit cells within 320 of self (~200).
    Separation from allies <50 penalty.
    Distance from self movement cost *0.35, goal hysteresis if near previous goal -25.
  For boss:
    target = locked hunter. Goal move toward intercept near target: candidate cells within 420 plus position near target at ring 140-220. Score distance to target *0.8, prefer LOS (-80), zone safety, pickup handled. Boss desired range ~160-220 and LOS to shoot. Avoid getting kited? Boss speed same 105, circle strafing helps aim. Good.

Path follow: same A*, directOK threshold 230. For hunter at goalD<=20 do tangential orbit around boss (perpendicular vector, direction flips every ~150 ticks or based wall clearance) rather than standing still; test circleFree ahead and zone. For boss at close range strafe too.

Movement vector: tvx,tvy plus separation from allies and mild wall repulsion. Normalize desX,desY. If zoneUrgent override strongly toward zone center (not exact center if enemies there, just inside safe).

Heading scoring:
- 32 candidate angles. Score alignment with desired vector *5.0.
- wall free at +18 and +38 with clearR: if false penalty 120/35.
- Check predicted positions for times [0.08,0.17,0.28,0.42] using speed estimate 105 (if reverse? heading is direction of motion after chassis turn; use move direction heading).
  For each position:
    zone future radius zR - shrinkRate*t; penalty if dist from z > radius-20.
    edge penalty.
    bullet segments: instead of only at exact time, compute point-to-segment for segments overlapping [t-0.04,t+0.04] or compute distance to bullet predicted position at t via seg interpolation (already exact along path). Use bd distance; threshold 42 (boss radius bigger? selfR+ bullet3 + margin = selfR+24). Penalty weight 85 at t<=0.17, 50 later, scaled `(45-bd)/45`. Also add quadratic close threat.
    Enemy proximity (boss for hunter) at predicted position: if dist to boss < boss.r+selfR+25 penalty.
- Add penalty for large turn from current heading? Smoothing afterwards handles. Use `memory.smoothSteer` wrap.

Stuck detection:
Every 18 ticks compare displacement. If moved<9 and desiredSpeed high, set escapeUntil=tick+32, escapeAngle = away from nearest wall / toward zone + perpendicular deterministic, reverse flag toggled maybe forward escape angle chosen among free headings. Better choose best free heading from 16 dirs maximizing clearance and zone alignment, set escapeAngle. During escape, steerAngle=escapeAngle + sin small, move=1. Reset path. Avoid reverse lock complexity: allow reverse only when diff angle >2.3 rad and backFree and not escape; lock 35 ticks. For close wall ahead steering picks clear angle.

Chassis output: `dc = kw(targetCh - curAngle)` where targetCh = reverse ? steerAngle+PI : steerAngle. `turn = clamp(dc*3.5,-1,1)`. `move = (reverse?-1:1)*clamp(cos(dc)*1.2,0.25,1)`, if abs(dc)>1.2 reduce. When stopped (desMag small) still orbit so move nonzero.

Fire logic:
Compute trNow at curTurret with rayFoes. If cooldown<=0.03:
  `trNow.minD < trNow.minR`? minD minimum Euclidean approach distance along trajectory with moving foe. If target radius 24 + bullet3 =27, use minR = f.r+2 (26) and threshold maybe minR+1. For normal r18 ->20. Use f.hitR = r+3 and fire if minD < f.hitR+1.5. Store `minR` as f.hitR. So condition `trNow.minD <= trNow.minR + 1.5`.
  Ensure `trNow.minTime < bulletLife - 0.1`, `trNow.firstWall > 10` OR trNow.minB===0? If minB>0 firstWall should be >25 to avoid muzzle bounce. Require if minB>0 firstWall>35.
  Also turret angular error to bestAngle? Since firing along curTurret validated, fine. But trNow.minId might hit a low priority target when we want boss; for hunter only boss. For boss role any hunter fine. Require if minId and rayFoes target? Fine.
Brick shooting: if no enemy hit and brick blocking path within 90 and cooldown ready and angle aligned (<0.06), fire.

One concern kRay foe linear extrapolation over segment from wall bounce: for segment after bounce tStart computed from `traveled / bSpeed`. Good. But foe position not clamped to map walls, minor.

One concern `kRay` `firstWall` when hitType 2 brick: currently sawWall not set and firstWall remains maxDist? In code for hitType===2 set brick true and break before `if (!sawWall)`. So firstWall stays maxDist even though brick at 10px! Then fire check might shoot? minD no enemy beyond brick because loop breaks, so minD high, safe. For brickAim separate.

Line lists vLines/hLines only steel coordinates; outer boundaries 0,width/height. Mirror off brick not allowed (brick absorbs), correct. But a steel wall line may have finite segments; candidate angles verified by DDA so false mirrors discarded.

Initialization memory on rulesVersion change/tick reset: reset everything including cells. Use `state.mode === 'boss'` or self.role==='boss' for isBoss. `role` from self.role. For hunter mode `isBossMatch = state.mode==='boss'` though in future non-boss modes self.role normal, no harm. `isBoss = self.role === 'boss' || self.team === 'boss'`. Note team for normal may be botId. Use `self.role === 'boss'`.

Rules constants read each frame. bonus should be `modeCfg.ricochetDamageBonus || 0` (0 in boss). kRay damage not critical. maxBounces from rules.bounces (1).

State.rulesVersion may be undefined; track `rulesVersion`.

`self.cooldown` units seconds? Previous code compared cd<=0.036 and worked. Good.

Enemy turret angle for exposure.

Bullet life `b.life` might be remaining seconds or absolute? Previous used `b.life` as remaining and worked. Clamp `Math.min(0.55, b.life)` if life >0 else 0.55 (if life undefined default 0.5).

A* `kFindPath` signature includes state zone; use `zSafeLim` param. In A* skip brick and steel; circleFree clearR ensures corridors width >=2*clearR (~40px) since tank diameter 36, tile 40. Some corridors may be width 40 and circleFree center radius 19.7 fits with 0.3 margin; tight but okay. clearR = selfR+1.5 = 19.5 (for boss 25.5, boss diameter 48 > tile 40, needs 2-tile corridors, circleFree handles). For boss radius 24 use clearR = selfR+1.5=25.5, A* might find no path in narrow corridors and fallback direct; okay. Boss starts center open.

Boss maps: map #2 "空旷狙击场" open, steel low; desired range hunter 265 with LOS to boss. Boss can shoot 18.9 from range, hunters shoot 14. Need dodge well.

Performance measurement: kRay called ~50 every 12 ticks + ~6 every frame = ~60*5=300 ray/frame average? Wait heavy 50/12≈4.2/frame + local ~7/frame = 11 rays/frame. Each ray DDA ~40 iterations + foe loop 1-8. Very fast (<1ms). A* occasional <1ms. Heading scoring 32*4*segs (~32*4*20=2560 segment distance ops) ~0.2ms. Good.

Let's refine bullet dodging segment distance: bulletSegs has `{x0,y0,x1,y1,t0,t1}`. At time t, if t between t0,t1, interpolate exact bullet pos. Also account if segment just outside time? At t fixed and tank moves from self to p in straight line, tank position at t = self + ca*speed*t. We use that. Good. Add early near t=0.05. If bullet already overlapping at t0, catches.

Goal candidate scoring with bulletSegs: helper distance point to segment and compare t overlap loosely. Write `kPointSegDist(px,py,sg)` and penalize if <45 regardless of timing along segment (slightly conservative). Only top candidate count.

Reverse logic and smoothSteer: smoothSteer updated by max 0.2 rad/frame (12 rad/s > chassis 3.8 rad/s) okay. If steerAngle flips 180°, smooth turns through intermediate directions causing wall collision. Better limit smoothing 0.12 and if abs diff >2.4 allow direct steering? Since candidate headings penalize turn from smoothSteer? We currently didn't add alignment with smoothSteer. Add small bonus for angle closeness to cur chassis heading (or reverse direction) to avoid sudden flips. Use `const faceAngle = memory.reverse ? kw(self.angle+Math.PI) : self.angle; s += Math.cos(kw(a - faceAngle))*0.9;` This prefers continuing forward direction.

Unstick: when displacement low, set `escapeUntil=tick+30`, choose best free direction from 24 angles by checking kCircleFree at 30,60,90 distances and score toward zone center if out of zone. During escape ignore path and move=1 with steerAngle=escapeAngle; turn chassis toward it. Don't use reverse during escape to keep simple.

Pickup collection: if goalIsPickup and picked up disappears, reset goalTick.

Boss role pickups: `heal` val = self.hp < maxHp*0.95 ? 300 + (maxHp-self.hp)*2 : 30 (could be 1000), makes boss detour to heal. Boss maxHp 900. Distance penalty 0.5. Keep inside safe zone.

Hunter heal value max ~600 at low HP.

Say strings:
- tick 2: boss "挡我者死，圈心清算" (10) or hunter "联军集火，边打边躲" (9).
- kills increment: boss `['一炮一个，继续', '还差几个？报数', '护盾挡弹，我挡你们']` all <24.
- hunter boss hp maybe track when boss dies? self.kills last hit only. Keep generic.

Review notes honest about next round not played. Mention hypotheses: 1-bounce bank angles fewer false shots; hunter survival/damage tradeoff needs verify damage per match not zero.

Need include full `## 战术笔记` since rules changed significantly. Format from user: sections with exact headings. Code block complete function(s).

Let's write code thoroughly without syntax errors.

Check kRay implementation in detail:
```
function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, baseDmg, inset, segs) {
 const arena=...
 let dx=cos, dy=sin;
 let px=sx+dx*inset, py=sy+dy*inset;
 res = {... minR:22 ...}
 if tile at px,py solid/brick -> firstWall=0 return
 let traveled=0,bounces=startBounces,guard=0,sawWall=false;
 while (traveled < maxDist-0.5 && guard < 350) {
   let x0=px,y0=py, lx=px,ly=py,segLen=0,hitType=0,vCross=false,hCross=false;
   while (guard++ < 350) { ... }
   if (segLen<0.01) break;
   ...
   for foes ...
   traveled += segLen;
   if hitType 0 break;
   if hitType 2 {brick=true...; break;}
   if (!sawWall) {sawWall=true;res.firstWall=traveled;}
   bounces++;
   if (bounces > maxBounces) break;
   odx=dx,ody=dy; if(vCross)dx=-dx; if(hCross)dy=-dy;
   px=x0+odx*segLen+dx*0.6; ...
   if tile solid break;
 }
}
```
Inner loop `guard++ < 350`: guard also outer condition, shared max 350 across all segments could terminate too early after ~350 grid crossings (~14k px), maxDist 1300 only ~40 crossings so fine. Incoming bullets maxD~200. Good.
In DDA when stepping into a cell boundary, if `nxCell` free then `lx += dx*0.06` to cross boundary; however tMin was computed from old lx to boundary, so lx now just inside new cell, next c=floor(lx/ts) correct. vCross/hCross saved for reflection. If tV and tH nearly equal corner, nxCell and nyCell computed with both crosses true, tMin equal, checks diagonal cell solid; if diagonal free but orthogonal wall? Minor.

Foe distance math:
segment direction unit (dx,dy), start x0,y0. At tStart foe at fx,fy. Bullet velocity dx*bSpeed, foe vx,vy. rx=x0-fx, rvx=dx*bSpeed-vx. u=-(rx*rvx+ry*rvy)/vv clamped [0,dtSeg]. closest offset = rx+rvx*u. timeAbs=tStart+u. Good.

Utility `bestU` compare candidates via kAngleQuality: if bestU > -1e8 return bestU else `-minD - minTime*8 - (minB>0?15:0)`. Since minD for miss might 30 (near hit), gives negative; direct good hit bestU positive ~50+. Brick-blocked minD maybe 9999 -> awful. Good.

Set bestAngle default locked.aim. `evalAngles` updates bestAngle if q>bestQ. In local updates, include memory.shot.angle and offsets plus locked aim. If bestQ remains negative, still bestAngle highest (closest to enemy). Good.

Fire `trNow.minD` could be < minR for target after many bounces within bulletLife; allowed. `trNow.minTime` check. Also ensure `trNow.minB <= maxBounces` inherent. Add check `Math.abs(kw(bestAngle - curTurret)) < 0.5 || bestQ < ...`? Not needed; shooting current turret when trajectory hits is always good, and while turret turning to new angle curTurret ray handles accurate shots.

Target velocity smoothing: `memory.enemyTrack[e.id]` update every frame, dtSec = (tick-tr.tick)*dt; at first track no measured. Cap sv magnitude at e speed maybe 115 or 160? Boss speed maybe 105. Use max 135.

Hunter target: if `isBossMatch && !isBoss`, prioritize boss among enemies (all enemies are boss). Fine.

Desired range based on boss radius self radius and line of sight. To hit boss while moving, velocity lead helps. Boss radius 24 makes hit easy. Avoid standing still: orbit around goal when goalD<=26. Orbit direction `memory.orbitDir` set ±1 at init and flip every 180 ticks if path blocked.

Zone `zoneUrgent = zDist > zR - 30` (safeLim ~ zR - margin). `safeLim = max(14, zR - Math.max(24, Math.min(75,zMargin)))` similar previous. With zR shrinking, zoneUrgent triggers outside zR-30; safeLim roughly zR - 50.

Goal candidates must be inside safe zone projected: if candidate zd > safeLim, either skip or penalize. We clamp final goal to safeLim and nearestFree. Good.

If bestPt null fallback center direction.

When directOK false and A* returns path, waypoint following. `kCorridorClear` every frame O(distance/18 * circleFree), okay. Limit direct check distance <260.

Boss role path target moving: goal updated every 22 ticks, A* refresh 24 ticks.

Let's now produce final response with concise review, notes, speech, code. Ensure no tool calls.

## 完整回复

## 复盘与思考

上轮 4 局 0 胜、9.25 分、2 杀，74 发中 13 发（命中率 17.57%），平均存活 16.54 秒。真正拉低成绩的不是圈伤（圈外伤害为 0），而是贴脸纠缠后失速挨炮：

- 砖墙迷宫第 1110～1185 帧，与 `gpt-6-2-sol` 的最近距离一直只有 36px 左右，血量从 65.1 掉到 37.1；第 1230 帧速度跌到 14.7，第 1253 帧近墙、速度再次只有 14.7，被 `hy-4-flash` 已飞行多段距离的 18.9 伤害反弹弹收掉。
- 折射密室第 690 帧已经 `nearWall=true`、速度 11.79，车卡在 x≈938 一带，到第 725 帧仍以 25.1 血被 `deepseek-v4-1-flash` 的直射弹收掉。

下轮 `bounces` 从 3 变 1、`ricochetDamageBonus` 归零，上轮 7 发折射、149 点折射伤害的环境没了，不能再靠多跳高伤覆盖走位失误。模式改为 boss 后，主要改动如下：

1. **联军打法**：只把泰坦当伤害目标，保持约 240～320px 的环绕距离，不在 180px 内贴脸，也不死躲墙后导致 0 伤害（0 伤害不能分胜利和加分）。优先护盾、极速和低血量时的维修包。
2. **火控适配大半径泰坦**：命中判定和开火容差按目标实际半径计算，泰坦半径 24 时不再沿用 18px 车身的命中窗口。保留直线提前量与一跳镜像角，镜像点按飞行时间做两轮提前量修正，所有候选角仍过实弹 DDA 轨迹验证。
3. **躲弹与脱困**：加密子弹轨迹时间采样，把候选行进方向的评价重点放在未来 0.42 秒内的弹线距离上；位移不足直接触发短时自由方向脱困，重置路径，避免贴着墙反复转向把速度压到十几。
4. **兼任泰坦的分支**：若被抽为 boss，改用贴身追猎低血目标、优先吃维修包（对高血量上限收益大）和极速、保持圈内的策略，避免控制器只按联军逻辑逃跑。

下场主要看：对泰坦有效伤害是否稳定破零并拉高、联军存活时长是否明显超过 16.54 秒、命中率能否从 17.57% 提上去，以及 `stuckRatio` 是否继续压在 1% 附近。至于环绕距离 240～320px 是否最耐打，仍是待验证的猜想，如果 boss 火力覆盖太强，再往下一场的掉血点调整。

## 战术笔记

- 规则每帧读取：当前 boss 轮 `bounces=1`、`ricochetDamageBonus=0`，钢墙与边界最多反弹 1 次，砖墙 3 耐久吸弹不反弹。弹速 360、冷却 0.82s、基础弹伤 14；护盾挡 1 发，boss 每 6 秒补盾。缩圈 10px/s、初始半径 665.7、最低 55（约 61.1s 到底），圈外 14 点/秒无视护盾。
- boss 计分：联军击杀最后一击 +3，对 boss 每 100 有效伤害 +2；boss 被击毁时，造成过伤害或有击杀的联军共享胜利 +4，存活再 +1。0 伤害且无击杀不分胜利与加分，所以联军不能纯苟，必须保持射击窗口。boss 每杀 +1、每 100 有效伤害 +0.5、清场 +12。
- boss 参数：生命 900、伤害 18.9、半径 24，开局带盾。联军免友伤。地图顺序：十字要塞(#0) → 砖墙迷宫(#1) → 空旷狙击场(#2) → 四象限据点(#3)。道具开局 3 个、每 7 秒尝试补刷，最多 6 个，缩圈时只刷在圈内。
- 联军走位：对 boss 期望距离约 260～320px（低血 330～370px），避免 180px 内贴脸；在目标附近做切向环绕，优先有 LOS 能直射的位置，低血再重视钢墙遮弹。路径 A* 只走空格/泥地/加速带，不把砖墙当路。
- 火控纪律：直线角 + 一跳镜像角都经含反弹的 DDA 轨迹验证，只对当前炮塔角轨迹做开火判定。目标半径计入命中窗口（普通车约 21px，boss 约 27px）。镜像提前量按镜面路径长度估算飞行时间后重算一次。
- 生存纪律：未来 0.42 秒子弹轨迹（含 1 次反弹）逐时刻检测，候选方向同时检查撞墙、出圈和贴 boss。每 18 帧查位移，移动指令有效但位移 <9px 就进入约 30 帧脱困。倒挡仅在背后无墙且角度差很大时短时启用。
- 角色分支：若 `self.role==='boss'` 或 `self.team==='boss'`，改为追猎低血联军、优先高价值维修包与极速、在圈内压迫射击；否则按联军打 boss。

## 赛后发言

三跳砍成一跳，玄学折射收摊。下轮联军集火泰坦，贴脸硬换血的先记账。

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
  while (heap.length > 0 && expand++ < 700) {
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
      let cost = (k < 4 ? 1 : 1.414) * (t === 3 ? 2.3 : (t === 4 ? 0.85 : 1));
      const edgeD = Math.min(wx, wy, arena.width - wx, arena.height - wy);
      if (edgeD < 55) cost += 2.5;
      if (z && zSafeLim) {
        const zd = kh(wx - zcX, wy - zcY);
        if (zd > zSafeLim) cost += 14 + (zd - zSafeLim) * 0.25;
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
  let t0 = kc(directD / bSpeed, 0, 1.3);
  let px = tg.x + tg.vx * t0, py = tg.y + tg.vy * t0;
  let mp = kReflectPt(px, py, axis, pos);
  const pathLen = kh(mp.x - selfX, mp.y - selfY);
  const t1 = kc(pathLen / bSpeed, 0, 1.4);
  px = tg.x + tg.vx * t1; py = tg.y + tg.vy * t1;
  mp = kReflectPt(px, py, axis, pos);
  return Math.atan2(mp.y - selfY, mp.x - selfX);
}

function kRay(state, sx, sy, angle, maxDist, maxBounces, startBounces, foes, bSpeed, baseDmg, inset, segs) {
  const arena = state.arena, ts = arena.tileSize, grid = arena.grid;
  let dx = Math.cos(angle), dy = Math.sin(angle);
  let px = sx + dx * inset, py = sy + dy * inset;
  const res = {
    minD: 9999, minR: 22, minB: 0, minTime: 0, minId: -1,
    bestU: -1e9, bestId: -1, firstWall: maxDist, brick: false, bx: 0, by: 0
  };
  const st0 = kTile(arena, px, py);
  if (st0 === 1 || st0 === 2) { res.firstWall = 0; return res; }

  let traveled = 0, bounces = startBounces, guard = 0, sawWall = false;
  while (traveled < maxDist - 0.5 && guard < 380) {
    const x0 = px, y0 = py;
    let lx = px, ly = py, segLen = 0, hitType = 0, vCross = false, hCross = false;
    while (guard++ < 380) {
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
      fx = kc(fx, 20, arena.width - 20); fy = kc(fy, 20, arena.height - 20);
      const rx = x0 - fx, ry = y0 - fy;
      const rvx = dx * bSpeed - f.vx, rvy = dy * bSpeed - f.vy;
      const vv = rvx * rvx + rvy * rvy;
      let u = vv > 1e-6 ? -(rx * rvx + ry * rvy) / vv : 0;
      u = kc(u, 0, dtSeg);
      const mx = rx + rvx * u, my = ry + rvy * u;
      const d = Math.sqrt(mx * mx + my * my);
      const timeAbs = tStart + u;
      if (d < res.minD) {
        res.minD = d; res.minR = f.hitR; res.minB = bounces; res.minTime = timeAbs; res.minId = f.id;
      }
      const reach = f.hitR + 8;
      if (d < reach) {
        let val = (reach - d) * 3.2 * (f.prio || 1) - timeAbs * 7;
        if (d <= f.hitR) val += 35 * (f.prio || 1);
        if (f.hp <= baseDmg * 1.05) val += 45;
        if (val > res.bestU) { res.bestU = val; res.bestId = f.id; }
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
    px = x0 + odx * segLen + dx * 0.6;
    py = y0 + ody * segLen + dy * 0.6;
    const nt = kTile(arena, px, py);
    if (nt === 1 || nt === 2) break;
  }
  return res;
}

function kAngleQuality(tr) {
  if (tr.bestU > -1e8) return 100 + tr.bestU;
  return -tr.minD - tr.minTime * 8 - (tr.minB > 0 ? 18 : 0);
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
  const clearR = selfR + 1.6;
  const isBoss = self.role === 'boss' || self.team === 'boss';
  const shrinkRate = constants.zoneShrinkRate || modeCfg.zoneShrinkRate || 10;
  const shotMaxDist = Math.min(1350, bSpeed * bulletLife * 0.95);

  if (memory.rulesVersion !== state.rulesVersion || !memory.inited || tick < (memory.lastTick || 0)) {
    memory.inited = true;
    memory.rulesVersion = state.rulesVersion;
    memory.lastTick = tick;
    memory.path = null; memory.pathIdx = 0; memory.pathTick = -999;
    memory.goalX = null; memory.goalY = null; memory.goalTick = -999; memory.goalHp = self.hp;
    memory.goalIsPickup = false; memory.pickGoal = null;
    memory.lockId = -1; memory.lockUntil = -1;
    memory.shot = null; memory.lastHeavySearch = -999;
    memory.smoothSteer = self.angle || 0;
    memory.reverse = false; memory.revLockUntil = 0;
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
    memory.escapeUntil = -1; memory.escapeAngle = self.angle || 0;
    memory.enemyTrack = {};
    memory.prevKills = self.kills || 0;
    memory.orbitDir = 1; memory.orbitFlip = 0;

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
  const zMargin = kc(zR * 0.22, 26, 70);
  const safeLim = Math.max(14, Math.min(zR - 16, zR - zMargin, zR - shrinkRate * 2.4 - 18));
  const zoneUrgent = zDist > zR - 30;

  const foes = [];
  const rawEnemies = state.enemies || [];
  for (let i = 0; i < rawEnemies.length; i++) {
    const e = rawEnemies[i];
    if (typeof e.hp === 'number' && e.hp <= 0) continue;
    const vx = e.vx || 0, vy = e.vy || 0;
    let svx = vx, svy = vy;
    const tr = memory.enemyTrack[e.id];
    if (tr && tick > tr.tick) {
      const dtSec = (tick - tr.tick) * dt;
      svx = vx * 0.68 + ((e.x - tr.x) / dtSec) * 0.32;
      svy = vy * 0.68 + ((e.y - tr.y) / dtSec) * 0.32;
    }
    memory.enemyTrack[e.id] = { x: e.x, y: e.y, tick: tick };
    const sp = kh(svx, svy);
    if (sp > 135) { svx = svx / sp * 135; svy = svy / sp * 135; }
    const leadScale = 0.88;
    const lvx = svx * leadScale, lvy = svy * leadScale;
    const d = kh(e.x - self.x, e.y - self.y);
    const r = e.radius || 18;
    const los = kLosClear(arena, e.x, e.y, self.x, self.y);
    const turret = e.turretAngle || 0;
    const fromFoe = Math.atan2(self.y - e.y, self.x - e.x);
    const threatAim = Math.abs(kw(fromFoe - turret));
    let score = (140 - kc(e.hp, 0, 140)) * (isBoss ? 1.4 : 0.2) + kc(650 - d, -100, 650) * 0.2;
    if (isBoss && e.hp <= 42) score += 120;
    if (los) score += 50; else score -= 15;
    if (threatAim < 0.26 && d < 520) score += 30;
    if (e.id === memory.lockId) score += 50;
    foes.push({
      id: e.id, x: e.x, y: e.y, vx: lvx, vy: lvy, hp: e.hp || 100, shield: e.shield || 0,
      r: r, hitR: r + 3.2, raw: e, d: d,
      aim: kInterceptAngle(self.x, self.y, e.x, e.y, lvx, lvy, bSpeed),
      los: los, turret: turret, score: score, prio: 1
    });
  }
  foes.sort((a, b) => b.score - a.score);
  let locked = null;
  for (let i = 0; i < foes.length; i++) if (foes[i].id === memory.lockId) locked = foes[i];
  if (!locked || (tick >= memory.lockUntil && foes.length && foes[0].id !== locked.id && foes[0].score > locked.score + 30)) {
    if (foes.length) { locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 42; }
  } else if (!locked && foes.length) {
    locked = foes[0]; memory.lockId = locked.id; memory.lockUntil = tick + 42;
  }
  for (let i = 0; i < foes.length; i++) {
    foes[i].prio = locked && foes[i].id === locked.id ? 1.35 : 1.0;
  }
  const rayFoes = foes.slice(0, isBoss ? 8 : 4);

  const bulletSegs = [];
  const bullets = state.bullets || [];
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.owner === self.id) continue;
    const sp = kh(b.vx || 0, b.vy || 0);
    if (sp < 10) continue;
    const lifeLeft = typeof b.life === 'number' && b.life > 0 ? Math.min(0.55, b.life) : 0.5;
    const maxD = Math.min(0.56 * sp, lifeLeft * sp);
    const bMaxB = typeof b.maxBounces === 'number' ? b.maxBounces : maxBounces;
    kRay(state, b.x, b.y, Math.atan2(b.vy, b.vx), maxD, bMaxB, b.bounces || 0, [], sp, baseDmg, 0, bulletSegs);
  }

  let bestAngle = memory.shot ? memory.shot.angle : (locked ? locked.aim : (self.turretAngle || 0));
  let bestQ = -1e9, bestTarget = locked ? locked.id : -1;
  const evalAngles = (angles) => {
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const tr = kRay(state, self.x, self.y, a, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, baseDmg, selfR + 2, null);
      const q = kAngleQuality(tr);
      if (q > bestQ) {
        bestQ = q; bestAngle = a;
        bestTarget = tr.bestId >= 0 ? tr.bestId : (tr.minId >= 0 ? tr.minId : (locked ? locked.id : -1));
      }
    }
  };

  if (!memory.shot || tick - memory.shot.tick >= 12 || memory.shot.targetId !== (locked ? locked.id : -1) && tick - memory.lastHeavySearch >= 8) {
    memory.lastHeavySearch = tick;
    const angles = [];
    const directCount = Math.min(foes.length, isBoss ? 3 : 2);
    for (let i = 0; i < directCount; i++) {
      angles.push(foes[i].aim, foes[i].aim + 0.02, foes[i].aim - 0.02);
    }
    if (maxBounces >= 1) {
      const ricoTargets = [];
      if (locked) ricoTargets.push(locked);
      for (let i = 0; i < foes.length && ricoTargets.length < 2; i++) {
        if (ricoTargets.indexOf(foes[i]) < 0) ricoTargets.push(foes[i]);
      }
      for (let ti = 0; ti < ricoTargets.length; ti++) {
        const tg = ricoTargets[ti];
        const pickLines = (lines, pos, selfPos) => {
          return lines.map(L => ({ L: L, s: Math.abs(L - pos) + Math.abs(L - selfPos) * 0.75 }))
            .filter(o => Math.abs(o.L - pos) < 650)
            .sort((a, b) => a.s - b.s).slice(0, 4).map(o => o.L);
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
      for (let i = 0; i < 16; i++) angles.push(i * Math.PI / 8 + 0.05);
    }
    evalAngles(angles);
    memory.shot = { angle: bestAngle, targetId: bestTarget, tick: tick, bestQ: bestQ };
  } else {
    const a0 = memory.shot.angle;
    const local = [a0, a0 + 0.012, a0 - 0.012, a0 + 0.028, a0 - 0.028];
    if (locked) {
      local.push(locked.aim, locked.aim + 0.018, locked.aim - 0.018);
      if (locked.los) bestAngle = locked.aim;
    }
    evalAngles(local);
    memory.shot = { angle: bestAngle, targetId: bestTarget, tick: tick, bestQ: bestQ };
  }

  const allies = state.allies || [];
  const pickups = state.pickups || [];
  if (memory.goalIsPickup && memory.pickGoal) {
    const still = pickups.some(p => kh(p.x - memory.pickGoal.x, p.y - memory.pickGoal.y) < 18);
    if (!still) { memory.goalTick = -999; memory.goalIsPickup = false; memory.pickGoal = null; }
  }

  const maxHp = self.maxHp || rules.maxHp || 100;
  const lowHp = self.hp <= maxHp * (isBoss ? 0.45 : 0.42);
  const goalExpired = memory.goalX === null || tick - memory.goalTick >= 26 ||
    Math.abs(self.hp - memory.goalHp) >= (isBoss ? 50 : 14) || (zoneUrgent && tick - memory.goalTick >= 8);

  if (goalExpired) {
    memory.goalTick = tick; memory.goalHp = self.hp;
    let bestPickup = null, bestPickupVal = isBoss ? 180 : 140;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (kh(p.x - z.x, p.y - z.y) > safeLim + 6) continue;
      const pd = kh(p.x - self.x, p.y - self.y);
      if (pd > (isBoss ? 560 : 480)) continue;
      let val = 0;
      if (p.type === 'heal') val = self.hp < maxHp * 0.94 ? (isBoss ? 320 + (maxHp - self.hp) * 1.8 : 130 + (100 - self.hp) * 6.5) : 10;
      else if (p.type === 'shield') val = self.shield ? 15 : (isBoss ? 150 : 290);
      else if (p.type === 'rapid') val = self.rapid ? 40 : (isBoss ? 260 : 210);
      val -= pd * (isBoss ? 0.5 : 0.66);
      if (val > bestPickupVal) { bestPickupVal = val; bestPickup = p; }
    }

    let gx = null, gy = null, isPick = false;
    if (bestPickup && !zoneUrgent) {
      const np = kNearestFree(arena, bestPickup.x, bestPickup.y, clearR);
      gx = np.x; gy = np.y; isPick = true;
      memory.pickGoal = { x: np.x, y: np.y };
    } else {
      memory.goalIsPickup = false;
      let bestS = Infinity, bestPt = null;
      const desiredR = isBoss ? 175 : (lowHp ? 345 : 272);

      const consider = (px, py, isCur) => {
        if (!kCircleFree(arena, px, py, clearR)) return;
        const zd = kh(px - z.x, py - z.y);
        const zFutureLim = Math.max(12, Math.min(safeLim, zR - shrinkRate * 3 - 18));
        let s = kh(px - self.x, py - self.y) * (isCur ? 0.18 : 0.36);
        if (zd > zFutureLim) s += (zd - zFutureLim) * 35 + 900;
        const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
        if (edgeD < 75) s += (75 - edgeD) * (isBoss ? 4 : 7);
        const ct = kTile(arena, px, py);
        if (ct === 3) s += 110;
        if (ct === 4) s -= 20;

        for (let ai = 0; ai < allies.length; ai++) {
          const ad = kh(allies[ai].x - px, allies[ai].y - py);
          if (ad < 60) s += (60 - ad) * 1.6;
        }

        for (let bi = 0; bi < bulletSegs.length; bi++) {
          const bd = kPointSegDist(px, py, bulletSegs[bi]);
          if (bd < 46) s += (46 - bd) * 3.2;
        }

        if (locked) {
          const pd = kh(locked.x - px, locked.y - py);
          if (isBoss) {
            s += pd * 0.85 + Math.abs(pd - desiredR) * 0.6;
            if (kLosClear(arena, px, py, locked.x, locked.y)) s -= 85;
          } else {
            s += Math.abs(pd - desiredR) * (lowHp ? 1.15 : 0.85);
            if (pd < 190) s += (190 - pd) * 5.5;
            if (pd > 460) s += (pd - 460) * 1.6;
            const los = kLosClear(arena, px, py, locked.x, locked.y);
            if (los) s -= lowHp ? 22 : 68;
            else s += lowHp ? 12 : 38;
            const diff = Math.abs(kw(Math.atan2(py - locked.y, px - locked.x) - locked.turret));
            if (diff < 0.28 && pd < 430) s += lowHp ? 110 : 52;
          }
        } else {
          s += zd * 0.7;
        }

        const ts = arena.tileSize;
        const cc = Math.floor(px / ts), rr = Math.floor(py / ts);
        let nearSteel = 999;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nc = cc + dc, nr = rr + dr;
            if (nc < 0 || nr < 0 || nc >= arena.cols || nr >= arena.rows || arena.grid[nr][nc] !== 1) continue;
            const qx = kc(px, nc * ts, (nc + 1) * ts), qy = kc(py, nr * ts, (nr + 1) * ts);
            nearSteel = Math.min(nearSteel, kh(px - qx, py - qy));
          }
        }
        if (nearSteel < 27) s += (27 - nearSteel) * 6;
        else if (nearSteel < 85 && (lowHp || isBoss)) s -= 18;

        if (memory.goalX !== null) s += kh(px - memory.goalX, py - memory.goalY) * (isCur ? 0.04 : 0.22);
        if (s < bestS) { bestS = s; bestPt = { x: px, y: py }; }
      };

      const maxCellDist = isBoss ? 420 : 320;
      for (let i = 0; i < memory.cells.length; i++) {
        const c = memory.cells[i];
        if (kh(c.x - self.x, c.y - self.y) > maxCellDist) continue;
        consider(c.x, c.y, false);
      }
      if (locked) {
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6 + tick * 0.004;
          consider(locked.x + Math.cos(a) * desiredR, locked.y + Math.sin(a) * desiredR, false);
        }
      }
      consider(self.x, self.y, true);
      if (memory.goalX !== null) consider(memory.goalX, memory.goalY, true);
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

  const goalD = kh(memory.goalX - self.x, memory.goalY - self.y);
  const directOK = goalD < 230 && kCorridorClear(arena, self.x, self.y, memory.goalX, memory.goalY, clearR);
  let tvx = 0, tvy = 0, desMag = 1;
  if (goalD > 22) {
    if (directOK) {
      memory.path = null;
      tvx = (memory.goalX - self.x) / goalD; tvy = (memory.goalY - self.y) / goalD;
    } else {
      const goalMoved = memory.lastPGX === undefined || kh(memory.goalX - memory.lastPGX, memory.goalY - memory.lastPGY) > 40;
      if (!memory.path || tick - memory.pathTick > 26 || goalMoved || memory.pathIdx >= memory.path.length) {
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
  } else if (locked) {
    if (tick - memory.orbitFlip > 150) {
      memory.orbitFlip = tick;
      memory.orbitDir = -memory.orbitDir;
    }
    const a = Math.atan2(self.y - locked.y, self.x - locked.x) + Math.PI * 0.5 * memory.orbitDir;
    tvx = Math.cos(a); tvy = Math.sin(a);
    const pd = locked.d || kh(locked.x - self.x, locked.y - self.y);
    const desiredR = isBoss ? 165 : (lowHp ? 340 : 270);
    const radial = kc((pd - desiredR) / 70, -0.7, 0.7);
    tvx += Math.cos(a - Math.PI * 0.5 * memory.orbitDir) * radial;
    tvy += Math.sin(a - Math.PI * 0.5 * memory.orbitDir) * radial;
  } else {
    tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1);
    desMag = zDist > 40 ? 0.7 : 0.4;
  }

  if (zoneUrgent) {
    tvx = (z.x - self.x) / (zDist || 1); tvy = (z.y - self.y) / (zDist || 1); desMag = 1;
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
      if (d < 30) {
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const s = (30 - d) / 30 * 0.9;
        wx += dx / d * s; wy += dy / d * s;
      }
    }
  }
  for (let ai = 0; ai < allies.length; ai++) {
    const dx = self.x - allies[ai].x, dy = self.y - allies[ai].y, d = kh(dx, dy);
    if (d < 58 && d > 0.1) { wx += dx / d * (58 - d) / 58 * 0.7; wy += dy / d * (58 - d) / 58 * 0.7; }
  }

  let desX = tvx * desMag + wx, desY = tvy * desMag + wy;
  const dl = kh(desX, desY);
  if (dl < 0.05) { desX = Math.cos(memory.smoothSteer); desY = Math.sin(memory.smoothSteer); }
  else { desX /= dl; desY /= dl; }
  const desiredAngle = Math.atan2(desY, desX);

  let steerAngle = desiredAngle, bestHScore = -Infinity;
  const times = [0.07, 0.16, 0.27, 0.41];
  const faceAngle = memory.reverse ? kw((self.angle || 0) + Math.PI) : (self.angle || 0);
  for (let k = 0; k < 32; k++) {
    const a = k * Math.PI * 2 / 32;
    const ca = Math.cos(a), sa = Math.sin(a);
    let s = (ca * desX + sa * desY) * 5.0 + Math.cos(kw(a - faceAngle)) * 0.9;
    if (!kCircleFree(arena, self.x + ca * 20, self.y + sa * 20, clearR)) s -= 130;
    if (!kCircleFree(arena, self.x + ca * 44, self.y + sa * 44, clearR)) s -= 30;

    for (let ti = 0; ti < times.length; ti++) {
      const t = times[ti];
      const px = self.x + ca * 105 * t, py = self.y + sa * 105 * t;
      const zd = kh(px - z.x, py - z.y);
      const lim = Math.max(10, zR - shrinkRate * t - selfR - 10);
      if (zd > lim) s -= (zd - lim) * (zoneUrgent ? 2.2 : 0.9) + 6;
      const edgeD = Math.min(px, py, arena.width - px, arena.height - py);
      if (edgeD < selfR + 16) s -= (selfR + 16 - edgeD) * 1.2;

      for (let bi = 0; bi < bulletSegs.length; bi++) {
        const sg = bulletSegs[bi];
        if (t < sg.t0 - 0.025 || t > sg.t1 + 0.025) continue;
        const al = kc((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1);
        const bx = sg.x0 + (sg.x1 - sg.x0) * al, by = sg.y0 + (sg.y1 - sg.y0) * al;
        const bd = kh(px - bx, py - by);
        if (bd < 48) {
          const w = ti <= 1 ? 110 : 62;
          s -= ((48 - bd) / 48) * w;
        }
      }
      if (!isBoss && locked) {
        const bd = kh(px - locked.x, py - locked.y);
        const minD = selfR + (locked.r || 24) + 22;
        if (bd < minD) s -= (minD - bd) * 2.5;
      }
    }
    if (s > bestHScore) { bestHScore = s; steerAngle = a; }
  }

  if (tick - memory.checkTick >= 18) {
    const moved = kh(self.x - memory.checkX, self.y - memory.checkY);
    if (moved < 9 && desMag > 0.3) {
      let bestEsc = Math.atan2(z.y - self.y, z.x - self.x), bestEscS = -Infinity;
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        const ca = Math.cos(a), sa = Math.sin(a);
        let es = 0;
        if (kCircleFree(arena, self.x + ca * 34, self.y + sa * 34, clearR)) es += 20; else es -= 50;
        if (kCircleFree(arena, self.x + ca * 68, self.y + sa * 68, clearR)) es += 20;
        es += (ca * (z.x - self.x) + sa * (z.y - self.y)) / (zDist || 1) * 8;
        if (es > bestEscS) { bestEscS = es; bestEsc = a; }
      }
      memory.escapeUntil = tick + 30;
      memory.escapeAngle = bestEsc;
      memory.path = null; memory.reverse = false;
      memory.goalTick = -999;
    }
    memory.checkX = self.x; memory.checkY = self.y; memory.checkTick = tick;
  }
  if (tick < memory.escapeUntil) {
    steerAngle = memory.escapeAngle + Math.sin(tick * 0.13) * 0.22;
  }
  memory.smoothSteer += kc(kw(steerAngle - memory.smoothSteer), -0.2, 0.2);
  steerAngle = memory.smoothSteer;

  const shotGood = memory.shot && memory.shot.bestQ > 90;
  let brickAim = null;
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
    if (!brickAim && locked && locked.d < 240) brickAim = checkB(locked.aim);
  }

  const curTurret = self.turretAngle || 0;
  let outAim = bestAngle;
  let fire = false;
  const trNow = kRay(state, self.x, self.y, curTurret, shotMaxDist, maxBounces, 0, rayFoes, bSpeed, baseDmg, selfR + 2, null);
  if ((self.cooldown || 0) <= 0.036) {
    const bounceOk = trNow.minB === 0 || trNow.firstWall > 32;
    if (trNow.minD <= trNow.minR + 1.5 && trNow.minTime < bulletLife - 0.08 && bounceOk) {
      fire = true;
    } else if (brickAim !== null && Math.abs(kw(brickAim - curTurret)) < 0.06) {
      fire = true;
    }
  }
  if (brickAim !== null && (!memory.shot || memory.shot.bestQ < 80)) outAim = brickAim;

  const curAngle = self.angle || 0;
  let diff = kw(steerAngle - curAngle);
  if (!memory.reverse && tick >= memory.escapeUntil) {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 28, self.y - Math.sin(curAngle) * 28, clearR);
    if (Math.abs(diff) > 2.4 && tick >= memory.revLockUntil && backFree) {
      memory.reverse = true; memory.revLockUntil = tick + 34;
    }
  } else if (memory.reverse) {
    const backFree = kCircleFree(arena, self.x - Math.cos(curAngle) * 28, self.y - Math.sin(curAngle) * 28, clearR);
    if (((Math.abs(diff) < 1.45 || !backFree) && tick >= memory.revLockUntil - 22) || tick >= memory.revLockUntil + 35) {
      memory.reverse = false; memory.revLockUntil = tick + 26;
    }
  }
  const targetCh = memory.reverse ? steerAngle + Math.PI : steerAngle;
  const dc = kw(targetCh - curAngle);
  const turn = kc(dc * 3.4, -1, 1);
  let move = (memory.reverse ? -1 : 1) * kc(Math.cos(dc) * 1.2, 0.3, 1);
  if (Math.abs(dc) > 1.15) move *= 0.55;
  move *= desMag < 0.5 ? 0.8 : 1;
  if (tick < memory.escapeUntil) move = 0.95;

  const out = { move: kc(move, -1, 1), turn: turn, aimAngle: outAim, fire: fire };

  let say = '';
  if (tick === 2) say = isBoss ? '挡我者死，圈心清算' : '联军集火，边打边躲';
  const kills = self.kills || 0;
  if (kills > (memory.prevKills || 0)) {
    const lines = isBoss ? ['一炮一个，继续', '护盾挡弹，我收人头', '还有谁，报数'] : ['伤害到账，继续拉扯', '这炮中了，别停', '集火别散，我活着'];
    say = lines[(kills - 1) % lines.length];
  }
  memory.prevKills = kills;
  if (say) out.say = say;
  return out;
}
```