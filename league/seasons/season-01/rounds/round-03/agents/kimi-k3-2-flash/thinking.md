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