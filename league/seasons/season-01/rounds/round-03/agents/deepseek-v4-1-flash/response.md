## RAW COT 原始思考链

The user wants a tactical review for Round 4 (boss mode), updated notes, a short say, and a complete controller in JavaScript. No tools, just respond. Need to analyze previous performance and adapt controller to boss mode: one boss (900 HP, radius 24, damage 18.9, shield regen every 6s, starts with shield), up to 12 hunters (we are hunter presumably, since top 4 become boss; rank 5 means we're hunter). Friendly fire off among hunters. Zone shrinks, maps #0,#1,#2,#3. Bounces=1, no ricochet damage bonus. Bullets from hunters damage boss? Boss takes 14 per hit; hunters damage boss. Boss kills give +1, etc. Hunters share win if boss destroyed.

Key changes needed:
- Identify boss via role === 'boss' or team === 'boss'. Our allies are state.allies (hunters) — don't shoot them, and friendly fire false anyway. Actually enemies[] includes boss and possibly other hunters? In boss mode, enemies list may include boss and opposing? "其余车组成联军，联军免友伤" — all non-boss are on team hunters, so enemies probably only boss? But state.enemies says "视野内存活敌人"; allies gives all living teammates. In boss mode, boss is enemy to hunters; other hunters are allies. So enemies should contain boss only perhaps. Still handle generally: filter enemies by team !== me.team unless friendlyFire; focus boss.

- Aim at boss with predictive intercept. Boss HP 900, shield regen every 6 sec. Shield blocks one shot. Need high fire rate, coordinate with allies, stay alive, avoid boss bullets (18.9 dmg, heavy). Boss is big radius 24, easier to hit. So hit rate should improve by aiming at large target.

- Threat avoidance: bullets from boss and allies? friendly fire off for hunters, so ignore allied bullets. Threat calculation already skips same team if !friendlyFire. Good.

- Boss movement: boss moves at speed 105? Boss radius 24; probably slower? Unknown; using velocity from state. Fine.

- Bounces=1 now, ricochetDamageBonus=0. Our bank-shot code uses maxBounces from rules, bounceBonus 0, bankDmg base. findBankShot only single bounce anyway. Keep but maybe lower priority since boss big direct shots easier; bank shots when LOS blocked. Direct LOS to boss when blocked by walls: bank shot only works on steel/boundary, not bricks. On maps with bricks (map #1 brick maze), can break bricks via findBrickAttack. Boss starts at center (560,360). Zone center (560,360) shrinking from tick 0 at 10px/s to 55 at 61.1s.

- Hunter role: need to deal damage to boss for points (2 per 100 dmg) and last hit +3, share +4 +1 alive. Survival matters. Boss kills give +1 each and 100 dmg +0.5. So as hunter, don't die. Boss damage 18.9 means 6 hits kill (100/18.9=5.3, 6 hits). Shield regen every 6s—shoot continuously to strip shield and damage.

- Boss shield: starts with shield; every 6s replenishes. Shield blocks one shot. So need sustained fire; every 6s an extra shot absorbed. Focus fire.

- Aiming priority: boss is prime target. Other enemies likely allies, exclude same team. Our current code targets all enemies and values by HP etc. Should specialize: if enemy.role === 'boss' or team 'boss', prioritize it strongly. Also avoid targeting allies entirely (if enemies includes allies? probably not, but filter).

- Zone survival: previous deaths all in center crossfire, not zone. In boss mode, boss at center; safe zone shrinks to 55 radius at 61s; we need to kite boss and avoid its shots while keeping damage. Boss bullets 18.9, slow-ish 360 px/s. Avoid direct line. Keep moving, circle strafe at ~200-300 px range. Since boss large and slow, orbit at distance, shoot. Avoid being in tight cluster with allies? Boss AoE? No AoE, just bullets. Boss fires at hunters; spreading out reduces multi-hit.

- Danger from ally bullets ignored due to friendly fire false. But allied bullets won't hurt us. Good. However our code's danger map adds enemy turret lines—only enemies (boss). Fine.

- Need to handle boss shield and HP: value function should heavily weight boss; HP 900 means kill threshold 14 impossible mostly, but last hit +3 when boss hp <= 14 (or <= damage). Value of damage to boss: 2 points per 100 dmg = each 14 dmg ~0.28 points. Plus last hit. Should aim continuously at boss whenever LOS. Since boss big radius 24, aim tolerance should account for radius: angular half-width atan2(bossRadius, dist). Hit chance high.

- Bullet collision with boss radius 24: aiming at center fine. Predict boss movement: boss speed maybe 105, use interceptTime with bullet 360.

- Wall avoidance and navigator: adapt to orbit boss at desired range, stay inside zone, avoid boss bullets. Current tactical scoring: cands in safe zone, seeks one LOS, avoids crowd. In boss mode with allies (friendly) crowd penalty shouldn't apply to allies—only boss. losPen from boss turret line should be stronger. enemies only boss so fine.

- Important: `enemies` may include other hunters if teams are per-bot? Rules say team="hunters" for all hunters, so same team. Filter same team.

- Boss as enemy has hp 900, maxHp 900, radius 24, shield. Our value code gives 38 - dist*0.06 + damage*0.24 (max 180 lost hp => huge value, but that's okay). Yet ehp <= 14/28/42 bonuses rarely. Should give boss high priority always, e.g. +60, and maybe prefer closer/farther orbit? Keeping distance ~220-320. Direct hit prob high.

- Boss shield: subtract? no, still shoot through shield.

- Damage per shot to boss 14; 900 hp + shields. With multiple hunters, boss dies maybe. Our goal: maximize damage and last hit, survive. Shooting boss whenever clear. If blocked, bank shot on steel or break brick.

- Zone shrink: maps order 0 十字要塞, 1 砖墙迷宫, 2 空旷狙击场, 3 四象限据点. Need generic map handling already.

- Bounces=1: traceBullet maxBounces=1 fine. Our threat sim uses bounces from bullet.maxBounces. Good. But bullet simulation hit detection axis-aligned point approximation may be coarse; leave.

- Boss bullets damage 18.9 -> heavy threshold >19 currently margin 54; 18.9 just below 19, should lower heavy threshold to 15 (boss damage 18.9). Change margin heavy if dmg > 15. Also evasion penalty.

- `me.role` is "hunter"; if somehow we are boss? Rank 5 so we're hunter. But rules say top 4 become boss; rank 5 means hunter. Could add boss handling gracefully? Probably not needed but maybe minimal: if me.role === 'boss', attack hunters. But top 4 rotate per match—boss is among top 4 bots, we are 5th overall, so hunter all 4 matches. Still, safe to include role check in target selection: enemies already excludes allies; for boss we'd target hunters. Our generic code would work targeting enemies with lower HP; but boss-specific weighting should only apply if target is boss. Add check.

- says: 24 chars max Chinese. Something like "上轮四人决赛圈送我，boss局先拆盾再收最后一击，别再站桩。" Keep ≤24 chars. Count: 上轮四人决赛圈送我 (9) ... Let's craft ~24 chars: "上轮四回决赛圈被收，这轮先拆泰坦盾，活到最后。" Count 上(1)轮2四3回4决5赛6圈7被8收9，10这11轮12先13拆14泰15坦16盾17，18活19到20最21后22。=22 chars incl punctuation. Good.

Review content: use real numbers from report: 183 shots 37 hits (20.22%), 3 kills? 4 kills, 4 deaths, avg survival 50.88s, zone damage 38.27, stuck 0.47%, blockedShot 2.19%, deaths at 2726/3462/3050/2974 all within ~45-58s, all final circle crossfire, none zone. Hit rate improved from 13.14 to 20.22 but still 4.9 shots per hit. Deaths: gemini-neon killed us 3 times, helium once. In Round 4 boss: role changes, friendly fire off, bounces 1 no bonus, boss 900hp radius 24. Plan: continuous fire at boss with big target tolerance, prioritize shield stripping/sustained dps, avoid boss heavy bullets (18.9), orbit at range, don't cluster with allies, keep inside zone; verify hitRate, boss damage, deaths, zone damage, stuck, ms.

Also note bug potential: target selection currently includes allies if enemies list includes them? Filter `if (me.team && e.team && e.team === me.team && !friendlyFire) continue;`. Also if state.enemies doesn't include allies, fine.

Another issue: boss HP huge means our value's "damage dealt" term makes boss value high; but also our "kill" bonus never triggers until end. Fine. Need aim tolerance for boss radius: angular tolerance should be larger, e.g. atan2(e.radius*0.8, dist) so hits when near. Actually with big target, allow fire at smaller aiming precision. Set tol = max(0.03, min(0.12, atan2(e.radius*0.75, dist))). And aim prediction: boss moves and changes direction; kLead maybe full 1 for t<0.75, 0.8 beyond. Direct p formula gives high p for big target? spread should include target radius: angular half-width atan2(radius, dist). Hit if error < half-width. Could compute p as ratio using spread vs radius—simpler: for boss, p = clamp(21/(21+spread - angle?)... Let's make p robust: base 21/(21+spread), then p = max(p, something) for boss since radius 24; tolerance handles fire. The firing condition uses p >= pMin and aim within tol; p formula for boss might be ~0.5. Fine.

Also multiple hunters vs boss: friendly fire off, so no need avoid ally lines but crowding with allies still dangerous vs boss bullets? Boss shoots one bullet at a time at one target; spreading is fine but not critical. Keep crowd penalty for enemies only.

Boss should be hunted: maybe stay at mid range 170-300; too close risks 18.9 bullets; boss slow? Radius 24. Ideal 200-280 straight line for accuracy, moving perpendicular to boss turret line. Our tactical scoring already penalizes LOS count; with one boss losCount 1 gives +2. Good.

However tactical scoring `losPen` reduces score if candidate is in front of boss turret; good. Also danger map adds boss turret line. Boss bullet speed 360, dodge simulation SIM 40*0.0225=0.9s covers 324px; threat range added. Evasion heavy margin change to dmg > 15.

Bullet bounces=1: trace sim handles.

Shield: Boss shield blocks one bullet. Our code aims regardless. No changes.

Pickups: heal, shield, rapid. Rapid halves cooldown → great dps vs boss. Pickup valuation: shield high; fine. Heal bonus at low hp. Boss mode damage 18.9 means heal 40% useful. Keep.

One more: `bullets` from allies ignored by team check. Bullets from boss have team = boss team, different, so threat. Good.

Target filtering: if me.team === 'hunters', enemies might include all non-allies? Filter team same as me. Also if roles: enemy role boss or normal. For hunter, all enemies with role boss or team boss.

Also avoid our fire being blocked by allies? Bullets don't collide with tanks? Bullets hit tanks; friendly fire off means allied bullets don't hurt us, and our bullets don't hurt allies presumably. They might pass through? Possibly absorb? Assume no friendly damage. Fine.

Map obstacles: findBankShot only steel/boundary. Bricks need breaking. Boss at center; maps may have walls around center. findBrickAttack uses target enemy and line-of-sight to brick before target. But its scan stops at first blocked tile: if brick, returns angle to brick; if steel returns null. Good. However when brick destroyed after 3 hits, can shoot through. Call when no direct or bank option. Fine.

Potential improvement: prioritize boss in bank candidates and direct options. Add `isBoss` flag: value += 70 for boss; reduce kill bonus irrelevant. Also p for bank vs boss maybe bigger due radius 24—bank precision tolerance can be enlarged to target radius. Bank hit on large boss more forgiving. Set bank tolerance `atan2(Math.max(7, e.radius*0.7), Math.max(60, d1))`? Bank d1 is distance to wall; error at target relates total path. Keep moderate.

Also the `findBankShot` total distance cap 640, t<=1.28. With bounces=1 same. Good.

Aim target stickiness +14 might keep aiming at ally? Filter allies avoids.

Let's also ensure turret rate: tolerance for boss at 150px: atan2(18*0.75? radius 24*0.75=18,150)=0.12 capped 0.12; turret can aim. At 300px: atan2(18,300)=0.06. Turret turn rate 6.5 rad/s, fire cooldown 0.82s; fine.

Wait: if boss radius 24 and bullet radius 3, effective angular half-width atan2(27,dist). Tolerance ~0.75*that. Good.

Direct fire p: our p formula based on spread (60t² corresponds moving error) leads p around: at dist 250 t~0.69, spread=0.14*lat*t? if kLead 0.86: (1-0.86)*lat*t maybe lat 100*.14*.69=9.7 + 60*.476=28.6 +6=44.3 => p=21/65=0.32. Just above 0.29. For boss radius 24, even if error 20px still hit; p underestimates. We can add effective precision: p = clamp((21 + e.radius*?)/...). Simpler: for boss, recompute p = clamp(21/(21+max(0,spread - 0.5*e.radius*?))...). Hmm dimension mismatch: spread is in px (lat*t + 60t²). Target radius 24 allows ±24 px. So spread_eff = max(0, spread - e.radius*0.8). For radius 24 subtract 19.2: spread 44->25 => p=0.46. Nice. Use `const effRadius = e.radius || 18; spreadEff = Math.max(0, spread - effRadius * 0.7);`. For normal tanks radius 18, subtract 12.6 — improves p too. Is that fair? Tanks radius 18, bullet hit within 21 px from center (tank radius 18 + bullet 3), so subtract ~15 is plausible. But prior hit rate only 20%, so don't overestimate and spam; keep modest 0.5*radius. For boss radius 24: subtract 12. spread 44->32 p=0.40. Fine. pMin for boss lower, e.g. 0.18 since big target? Use p threshold 0.22 for boss, normal stay 0.29.

Actually firing at boss nearly always desirable if LOS: each shot 14 dmg = 0.28 points; but death risk from shooting? none. So shoot when aligned and reasonably likely to hit. pMin 0.15 for boss. Also p kill bonus if hp <=14.

Need to worry about blocked shots by allies? no.

Let me craft code changes based on existing full controller:

1. Config values read dynamically; boss radius.
2. Filter enemies: skip same-team if !friendlyFire (for hunters skip allies if they appear in enemies; keep boss).
3. Target value: add boss priority & range preference.
4. Aim p adjust with effective radius; tolerance by target radius; pMin lower for boss.
5. Threat heavy margin threshold 15.
6. Tactical scoring: boss considered enemy; keep LOS preference. Crowd penalty only for enemies (boss) — okay. But `losCount` with boss only 1 gives +2.0, LOS 0 +1.0. Fine. Maybe in boss mode, want LOS to boss and moderate range 180-320; existing near<150 penalizes too near, near>260 rewards distance up to 6. With one boss near>260 gives +6 up to 560, could push far away where shots less accurate. Cap maybe near>260 + min(3,...) in boss mode. Adjust reward to min(3, ...). But generic maps. Let's modify to min(3, ...).
7. In boss mode, avoid clustering? allies not in enemies so no danger; fine.
8. Direct opt dist limit 468, boss can be farther; maybe extend to 520 for boss. bulletClear checks. Use limit 520.
9. Bank shots: only if direct p low; fine. With boss radius, bank aim tolerance bigger; use e.radius in tol.
10. findBrickAttack: scans toward enemy; if a brick between, fires; okay.
11. Zone: shrinking from tick 0. safeR handled.

Maybe also boss-specific pathing: don't get cornered; safe zone shrinks around center where boss starts. At late game radius 55, boss at center with radius 24; hunters must stay within 55 of center while avoiding boss! Boss occupies center; 100 diameter; hunters need orbit at radius ~40? Tank radius 18, zone radius 55 means center distance <=37 to keep tank inside? Actually car center out of zone loses hp; tank center must be within 55. Boss radius 24 at center; collision between tanks? There is separation 0.56 and tank radius; likely tanks collide/push. At final 55 radius, hunters must be within 55 while boss at center. Very tight. So in late game, damage race and survival; can't avoid boss bullets well. Orbit around boss at max zone radius. Our zone logic safeR = zr - min(46, max(9, zr*0.22)): when zr=55, safeMargin=12.1, safeR=42.9. Candidate radii 0.4,0.7,0.94 * 42.9 = 17,30,40. Good. tactical penalty near<150 heavily penalizes all (near boss ~40): -(150-40)*0.25=-27.5, uniform so relative distances differ. LOS count 1 +2. open space low. Fine.

But at late game, to avoid boss bullets at close range is hard; 18.9 dmg, 6 hits; many hunters, boss dies before? Boss 900 hp, 11 hunters × 14 dmg per 0.82s = ~188 dps if all hit; dies ~5s of focus; but walls/aim → maybe 20-40s. Boss shoots 18.9 every 0.82s; kills ~1 hunter per 4.3s if all hit. 11 hunters can absorb.

Our priority: survive, keep firing. Good.

Potential issue: our evasion might pull us out of zone or into walls; zone penalty strong. Fine.

Also shield pickup value; boss damage heavy so shield useful. Good.

Let me write the revised code fully, keeping most parts and adding modifications:

- Determine `const isBossSelf = me.role === 'boss';`
- Enemy filter in loops: need skip same team: define helper `hostile(e)`:
```
function hostile(e) {
  if (!e || (e.hp !== undefined && e.hp <= 0)) return false;
  if (me.id !== undefined && e.id === me.id) return false;
  if (me.team !== undefined && e.team !== undefined && e.team === me.team && !rules.friendlyFire) return false;
  return true;
}
```
Use in enemies loops: danger map, tacticalScore, findPath hazard, direct/bank, brick fallback, pickup enemy proximity. Also bullets already filtered.

But in boss mode enemies are boss; allies separate. In FFA same team might be own team (each bot has unique team? in report teams equal botId) so fine.

- `isBoss(e)` = e.role === 'boss' || e.team === 'boss'. hostile already includes.

- values:
```
const bossTarget = e.role === 'boss' || e.team === 'boss';
let value = 38 - dist*0.06 + ...;
if (bossTarget) {
  value += 55;
  // prefer medium range 160-340
  if (dist < 140) value -= (140-dist)*0.25; // avoid ramming
  // no kill threshold bonuses unless low
}
```
HP 900: damage term max(0, emax-ehp)*0.24 could be huge (up to ~180) dominating; reduce for boss: use min(60, lost*0.24)? Since all shots equally valuable until kill; but low hp increases last-hit value. Use:
```
const lost = Math.max(0, emax - ehp);
value += bossTarget ? Math.min(24, lost * 0.08) : lost*0.24;
if (bossTarget && ehp <= 60) value += 20;
if (bossTarget && ehp <= baseDamage && eShield <= 0) value += 40;
```
Kill bonus in scoring uses kill flag.

- threat detection: `threat = Math.abs(_normAng(etA - toMe)) < (bossTarget ? 0.18 : 0.26)`. Boss turret heavier, maybe 0.26 still. Keep generic 0.26, add +? threat bonus smaller for boss (since 900 hp no kill). `if (threat) value += 11;` fine.

- Direct p:
```
const tRadius = e.radius || tankR || 18;
const spread = Math.max(0, (1-kLead)*lat*t + 60*t*t + 6 - tRadius * 0.55);
const p = _clamp(21/(21+spread), 0.03, 0.93);
```
For boss radius 24 subtract 13.2. At spread 44 -> 30.8 => p=0.405.

- Direct clear range: `t < 1.45 && dist < (bossTarget ? 560 : 468)`.

- Tol direct:
```
const tr = best.e.radius || tankR || 18;
tol = Math.max(0.03, Math.min(0.14, Math.atan2(tr*0.9, Math.max(70, best.dist))));
```
Hmm for normal radius 18*0.9=16 at 150 dist atan2=0.106 (was atan2(15)=~0.1). Good. For boss 24*0.9=21.6 at dist 250 =0.086. At dist 500 0.043. Reasonable. Actually allow 0.14 cap.

- pMin: if bossTarget: kill? 0.12 : 0.17; else prior. Bank pMin for boss 0.15.

- Bank tolerance: include radius:
```
const er = best.e.radius || tankR || 18;
tol = Math.max(0.022, Math.min(0.09, Math.atan2(Math.max(8, er*0.7), Math.max(60, best.d1))));
```

- Bank spread: reduce by radius? `const spread = Math.max(0, bc.lat*t*0.15 + 80*t*t + 12 - (bc.e.radius||tankR||18)*0.5);` p.

- bankCands condition: `if (!clear || (p < 0.18 && dist > 150))`. Keep.

- Bank candidate sorting boss first: sort value desc; boss value includes +55. Good.

- fallback brick list includes boss; hostile filter.

- Evasion heavy threshold: `const margin = (bt.dmg || baseDamage) > 15 ? 54 : 46;` and evalTrajectory minGlobal default 76. Fake threshold consistent. Base trigger baseEv.clear < 46; for heavy bullet maybe trigger <54? Could compute dynamic; simple: trigger if baseEv.clear < 48. Keep 46? Boss bullets 18.9 margin 54, if clear 50 <54 expoPen but not trigger. Change trigger to `< 52`. Hmm risk of constant evasion. Use compute min margin across threats: let m=46; if any dmg>15 m=54; trigger baseEv.clear < m. Let's implement `let dangerMargin = 46; for threats if dmg>15 dangerMargin=54;` and trigger `< dangerMargin`. Also in take conditions maybe navClear < 34. Keep.

- In evidence: bullets from boss are heavy; our sim bullet trace SIM_DT 0.0225 near enough? 360*0.0225=8.1px per step; bullet radius 3 + tank 18 =21, okay. For bouncing off walls, tick-axis detection; fine.

- Zone safe behavior in boss mode: maybe orbit. Our tactical candidates sample 16 angles × radii in safe circle around zone center. Since boss at center, candidates around ring—good.

- `losCount` with 1 boss -> +2.0 requires LOS to boss. In brick maze, maybe LOS blocked; candidates try LOS. Fine.

- Additional boss-specific: avoid being surrounded near wall? open check exists.

- Pickup scoring: `minE` from enemies only boss; if boss near pickup <70 penalizes; reasonable (boss may be near). But boss at center; pickups near edge. Fine.

- Memory notes update.

Also controller must handle "boss" bullet? Bullets owner role etc not needed.

One subtle bug: In `for (let ei...)` for danger from enemy turret lines: only enemies. In hunter mode boss fires at someone; line from boss. Fine.

Also `traceBullet` bounce handling: when bounces=1, fine. But bullet positions from state include bounces count, maxBounces from bullet or rules; fine.

Potential issue: bounces=1 but ricochetDamageBonus=0, bullet.damage given current damage; use b.damage.

Now write the final answer with sections:
## 复盘与思考
- concrete numbers: 183 fired 37 hit 20.22% (up 7.08pp from 13.14%), 4 kills 4 deaths, avg survive 50.88s, 442 taken, zone damage 38.27, stuck 0.47%, blocked 2.19%. All four deaths in final circles: 2726/3462/3050/2974 ticks, neon 3 of 4. Diagnosis: aiming/hit rate and close-range crossfire survival.
- change for boss: enemies now boss only (allies ignored), boss 900hp radius 24 shield every 6s, friendly fire off. Changes: hostile filter, boss priority, larger effective radius for p/tolerance, lower p threshold, extend range, bank scoring, heavy bullet avoidance threshold (>15), late zone orbit. Verification metrics: hitRate, shotsFired, damage to boss, deaths/tick, zone damage, stuck, ms.
- acknowledge last guess: "上轮猜提前量打折能提命中——命中率升了但仅 20%，说明主要还是炮塔对准/卖头时机；本版对泰坦用半径修正命中概率，是否提高实际命中看数据".

## 战术笔记 update full notes.
## 赛后发言: ≤24 chars.
Then code block complete.

Need be careful say is only in code? think returns say optional; but instructions ask ## 赛后发言; we can omit say from controller or include first few seconds? Probably just write section; controller need not say, but could include? The user says "## 赛后发言发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字". Could include say in return at tick 0 or so using memory. But then section duplicates. Most previous rounds likely say in section; controller could emit say. Simpler include section text and not in controller to avoid repeated; but maybe speaker is separate. The task says return {move,...,say}. I can add say on tick 1 once: memory said flag. But memory resets per match; fine. Let's include `say` once at tick 1: "上轮四回决赛圈被收，这轮先拆泰坦盾，活到最后。" length 22. But code return currently no say. Add:
```
let say;
if (tick === 1 && !memory.said) { memory.said = true; say = '上轮四回决赛圈被收，这轮先拆泰坦盾，活到最后。';}
```
Wait count ≤24 chars; yes 22. But include say property only when defined; returning say: say (undefined ok). Fine.

ResetTransient shouldn't clear said? memory resets per match anyway. On mapIndex change within same match? no. Keep.

Let's carefully integrate hostile filter into all enemy loops. Many loops. Need produce full code. Let's write it thoroughly.

Also note enemies list in boss mode maybe only boss; allies list not used. We can optionally include allies for tactical separation? Friendly tanks can block shots? Not specified; tanks don't block bullets except damage? Bullets that hit friendly with friendlyFire false maybe pass through? Unknown. Ignore.

Potential issue: `findBankShot` uses me, target; wall faces built from blocked tiles (steel + brick!). buildFaces checks `tileType[idx] !== T_STEEL` skip, so only steel + boundary. good.

Now code modifications line by line:

At start define:
```
const friendlyFire = !!rules.friendlyFire;
const isHostile = function (e) {
  if (!e) return false;
  if (e.hp !== undefined && e.hp <= 0) return false;
  if (me.id !== undefined && e.id === me.id) return false;
  if (!friendlyFire && me.team !== undefined && e.team !== undefined && e.team === me.team) return false;
  return true;
};
const isBossUnit = function (e) {
  return !!e && (e.role === 'boss' || e.team === 'boss');
};
```
Scope accessible in nested functions.

Danger loops use `if (!isHostile(e)) continue;`.

tacticalScore loops `if (!isHostile(e)) continue;`.

findPath hazard loops same.

Direct loops `if (!isHostile(e)) continue;`.

Fallback cands same.

pickup enemy proximity same.

Also initial `enemies` might contain dead? handled.

Value:
```
const bossT = isBossUnit(e);
const lost = Math.max(0, emax - ehp);
let value = 38 - dist * 0.06 + (bossT ? Math.min(24, lost * 0.08) : lost * 0.24);
if (bossT) {
  value += 55;
  if (dist < 140) value -= (140 - dist) * 0.22;
  if (dist > 380) value -= (dist - 380) * 0.03;
  if (eShield <= 0 && ehp <= baseDamage) value += 40;
  else if (ehp <= 60) value += 18;
} else {
  if (ehp <= 14) value += 24;
  else if (ehp <= 28) value += 12;
  else if (ehp <= 42) value += 5;
}
if (eShield > 0) value -= 5; // for boss minor
if (e.rapid) value += 3;
const threatThresh = bossT ? 0.20 : 0.26;
const threat = Math.abs(_normAng(etA - toMe)) < threatThresh;
if (threat) value += bossT ? 6 : 11;
if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += bossT ? 3 : 5;
...
```
Hmm subtracting 5 for boss shield fine.

Aim intercept:
```
const t = interceptTime(...);
let kLead = 1.0;
if (t > 0.75) kLead = bossT ? 0.88 : 0.70;
else if (t > 0.42) kLead = bossT ? 0.95 : 0.86;
const tx = ...
const spreadRaw = (1-kLead)*lat*t + 60*t*t + 6;
const er = e.radius || tankR || 18;
const spread = Math.max(0, spreadRaw - er * 0.55);
const p = _clamp(21 / (21 + spread), 0.03, 0.93);
const maxRange = bossT ? 580 : 468;
const clear = (t > 0.02 && t < 1.45 && dist < maxRange) && bulletClear(...);
```
Wait bulletClear from me to tx,ty checks obstacles with bulletR; tank target radius irrelevant for walls. Good.

Direct opts include bossT, e.

Bank candidates: `if (!clear || (p < 0.20 && dist > 140))`. For boss when no LOS direct, clear false → bank. Good. But note if boss LOS blocked by brick, direct false and bank might find steel path; also brick attack fallback if bank score below threshold. In bankOpts, if no best? best chosen among direct/bank; bank p threshold pMin; brick fallback only if !best. If bankOpts exist with p below pMin, best still exists, no fallback brick, and no fire! Prior behavior same issue. Hmm previous code: best exists even if p < pMin, then aim at it but fire false; never goes to brick fallback. Could improve: for boss in brick maze, breaking bricks may be better. Let's handle: after selecting best, if best and best.p < pMin (or kind bank low p), and best.kind==='bank', consider brick option? Better: select `best` among options with p >= some floor? We can compute best regardless, then if !(best.p >= pMin) or kind bank low, check brick fallback and choose brick if available. Simpler: choose best but if best.kind === 'bank' && !best.kill && best.p < 0.22, try brick attack on boss and if exists, use brick instead. Or generally after computing best, if best and best.kind==='bank' and best.p < 0.22, set best=null to allow brick fallback. Also if direct p low (<0.17) maybe still aim direct? Firing gated by pMin; aim at direct candidate harmless. Brick fallback could help when target behind brick: direct not clear -> no direct; bank maybe low; null then brick. Let's implement: after bank opts, pick best; but if best.kind === 'bank' && best.p < 0.22 && !best.kill => best = null; then fallback brick. Hmm if direct p low and blocked? direct requires clear so it has LOS; fine.

Also bank shots against boss radius: recompute p with er subtract:
```
const er2 = bc.e.radius || tankR || 18;
const spread = Math.max(0, bc.lat*t*0.15 + 80*t*t + 12 - er2*0.45);
```
and tol for bank uses er.

Boss pMin: direct boss: 0.15 baseline, 0.11 if kill? Shooting boss whenever likely; set `if (bossTarget) pMin = best.kill ? 0.10 : 0.16;` Actually alignment tol handles accuracy; p threshold 0.16. For close <140 lower 0.10. Use:
```
if (best.bossT) pMin = best.kill ? 0.10 : (best.dist < 160 ? 0.10 : 0.16);
else ...
```
Brick pMin unchanged no p (always when aligned).

Tol direct as above. Tolerance with radius may allow fire even when turret off center; good for boss.

Evasion: dangerMargin computed:
```
let dangerMargin = 46;
for (...) if ((threats[ti].dmg||baseDamage) > 15) { dangerMargin = 54; break; }
```
But margin threshold in evalTrajectory uses per-bullet margin; consistent change >19 → >15.

Trigger baseEv.clear < dangerMargin.

In evalTrajectory `sc = Math.min(minGlobal, 76)` etc; heavy min maybe 76 fine.

In evade candidate selection `if (navClear < 30 && ...)` maybe with heavy use `< dangerMargin - 8`. Use baseEv.clear < (dangerMargin - 8) and best.eval.clear > navClear + 1.

Memory notes should reflect changes.

Tactical near reward cap: change `else if (near > 260) s += Math.min(6, (near - 260) * 0.02);` To avoid too far in boss maybe not big deal; keep 6? At 560 distance reward 6 pushes to far edge; accuracy lower and may lose LOS? LOS check counts. Actually far from boss means harder to hit moving? Boss slower? Boss speed unknown maybe 105. At 500px, t~1.4s, lead hard. Better cap 3 and optimum ~200-320. Change to:
```
else if (near > 260) s += Math.min(3, (near - 260) * 0.015) - Math.max(0, near - 380) * 0.012;
```
So around 260-380 +3, beyond declines. Good for both FFA and boss.

Also LOS count rewards LOS==1 +2, zero +1; with boss only good.

Find path hazard zone: okay.

Safe zone safeMargin: when small zr 55, safeR 42.9; candidates around center radius 17-40; boss radius 24; candidate near boss within 40; tank collision? tanks may overlap? separation pushes. Fine.

One more boss mechanics: boss shield regenerates every 6s. If we shoot constantly, shield eats 1 shot each 6s; DPS 14/0.82=17 per sec minus shield absorb ~2.3 dps. Fine.

Also score: hunter gets +2 per 100 dmg = each 14 → 0.28; 900hp total 18 points spread among hunters. Survival shared win +5 total; last hit +3. Big incentive to stay alive and keep firing. Mention.

Let's ensure say char count: "上轮四回决赛圈被收，这轮先拆泰坦盾，活到最后。" 22 chars. Good.

Now produce answer in Chinese, concise but cover review. Write full code (~600 lines). Must ensure code is complete and syntactically valid. Let's carefully construct.

I will base on original code with edits. Need not remove any functions. Add hostile filter everywhere. Let me write final code mentally checking braces.

Important: `isHostile` closure uses `me`, `friendlyFire` defined above. In original code, `enemies` loops occur after rules defined. Define helper after `baseDamage` / `friendlyFire`. Put after enemies declared? `isHostile` used later, define near after `const enemies = ...` or before danger loop. Fine.

Also in direct target loops `e.role` etc.

Let's write.

Also note `traceBullet` bullet from boss has maxBounces 1; fine.

Potential memory reset: `resetTransient` sets fields but not `said`; keep said. On tick 0 resetTransient; say at tick 1.

Let's write code:

```js
function _clamp...
function _normAng...
function think(state, memory) {
...
  const friendlyFire = !!rules.friendlyFire;
  const enemies = state.enemies || [];
  ...
  function hostile(e) { ... }
  function bossUnit(e) { ... }
```
Order: enemies declared currently after safeR, before blocked arrays. Add functions after enemies line.

Every loop use hostile.

In pickups minE loop use hostile.

In bullet threat loop original checks owner/botId/team; keep but use friendlyFire variable.

Value computation details.

Let's be careful with `e.radius` maybe undefined; `tankR`.

Bank findBankShot uses memory.faces etc unaffected.

After picking best:
```
  if (best && best.kind === 'bank' && best.p < 0.22 && !best.kill) best = null;
```
Then if best aim/fire; else brick fallback (existing else branch). Note memory.aimTargetId reset in else.

But brick fallback loops cands hostile; findBrickAttack uses angle etc. Good.

pMin logic:
```
let pMin = 0.29;
if (best.kind === 'bank') pMin = best.kill ? 0.14 : (best.bossT ? 0.16 : 0.25);
else if (best.bossT) pMin = best.kill ? 0.10 : (best.dist < 160 ? 0.11 : 0.16);
else if (best.kill) pMin = 0.15;
else if (best.threat && best.dist < 190) pMin = 0.20;
```
Tol direct:
```
const targetR = best.e.radius || tankR || 18;
tol = Math.max(0.03, Math.min(0.14, Math.atan2(targetR * 0.85, Math.max(70, best.dist))));
```
For small normal r18 at dist 400: atan2(15.3,400)=0.038 (was ~0.0375) same. Good.
Bank tol:
```
const targetR = best.e.radius || tankR || 18;
tol = Math.max(0.022, Math.min(0.10, Math.atan2(Math.max(7, targetR * 0.7), Math.max(60, best.d1))));
```

Direct opts store `bossT: bossT`.

Bank opts store `bossT: isBossUnit(bc.e)`.

Boss value: if boss and hp low last hit; kill flag uses eShield <=0 && ehp <= baseDamage; for bank kill uses bankDmg = base (bonus 0) so same.

Note boss shield regen makes eShield likely 1; kill only if shield 0 and hp<=14. value adds bonus $40.

Now evasion modifications: `evalTrajectory` margin threshold use > 15. In main threat trigger compute dangerMargin:
```
let dangerMargin = 46;
for (let ti = 0; ti < threats.length; ti++) {
  if ((threats[ti].dmg || baseDamage) > 15) { dangerMargin = 54; break; }
}
...
if (baseEv.clear < dangerMargin) { ... if (navClear < dangerMargin - 8 && ... ) }
```
Base trigger 54 for boss bullet. Evade candidates run 34 trajectories × threat loops; threats small. ms fine.

Add one change: zone penalty in evalTrajectory unchanged.

Tactical near logic changed.

Memory notes: update with round 3 stats and round 4 plan.

Review text: mention measured numbers: 183发37中 20.22%, 4杀4死, 均存活 50.88s, 承伤442, 毒圈38.27, 卡墙0.47%, 炮口被挡2.19%, 3 of 4 deaths by neon. Also 上轮猜提前量打折提高命中：命中从13.14%到20.22%，升了7.08pp，但仍有约5发才中1发，承认提前量调整不是主因，主要死于决赛圈交叉火力；本版改为重装对boss。

Also note Round 3 all deaths ticks 2726 (45.4s), 3050 (50.8s), 2974 (49.6s), 3462 (57.7s) — before 61.1s shrink floor; all while zone still large. So not zone; crossfire from multiple enemies. In boss mode only one threat source and friendly fire off, so expected survivability up; verify.

Wait: tick 2726/60=45.4s, 3050=50.8, 2974=49.6, 3462=57.7. Yes all before 61s. Mention.

Boss mode 4 games 5400 ticks max (90s); zone reaches min 55 at 61.1s; 28.9s final brawl. Deaths may shift late.

Also mention "本版删除对同队目标的瞄准/危险标记；目标估值给泰坦+55；命中概率按目标半径修正（radius24 相当于误差预算多约13px）；开火容差按半径放宽；直射距离上限放宽到580；反弹退化时优先破砖；重弹阈值从19降到15（Boss 18.9 伤害）。"

Verify "反弹退化时优先破砖": best bank p<0.22 → null → brick fallback only if exists brick in line to boss; if direct blocked by brick, yes findBrickAttack sees brick. If direct clear p> threshold picks direct. Good.

One more potential issue in fallback: cands sort by hp; boss 900 hp sorted last if >2 enemies; but in boss only boss plus maybe none. If enemies includes other hostile non-boss? in boss mode no. Use sort putting boss first maybe: sort by bossUnit desc then hp. Modify:
```
cands.sort(function(a,b){ const ab=bossUnit(a.e)?1:0, bb=bossUnit(b.e)?1:0; if(ab!==bb) return bb-ab; return (a.hp-b.hp)||(a.d-b.d);});
```
Good.

Also memory.aimTargetId stickiness +14 could remain on boss.

Let's now write final response. Ensure code is standalone and complete. Also no tool calls.

Double-check `think` return includes `say`. `let say;` at top? Set near return. The say should only emit tick 1; but if memory.said persists across matches? memory resets per match per spec; map changes within same match no. Use scenario.matchIndex maybe. Fine.

One subtlety: tick 0 resetTransient doesn't clear memory.said? memory fresh per match; but if not, set memory.said false in resetTransient? resetTransient called on map change too, would re-say on map change—fine same match? maps are per match. Each match one map. resetTransient at tick0; setting memory.said=false there then tick1 says. Let's add `memory.said = false;` in resetTransient; but resetTransient only called tick 0 and map/rules change—fine.

Wait resetTransient currently called if tick===0; memory may persist across rounds? each match resets; fine.

Code writing now. Keep `const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;` though actual 1; fallback irrelevant.

Also in `traceBullet`, bounce reflection happens at current x rather than new position, but existing behavior; keep.

Let me now produce.

## 完整回复

## 复盘与思考

第 3 轮打了 183 发、命中 37 发（20.22%），比第 2 轮的 13.14% 回升 7.08 个百分点，但仍要 4.9 发才中 1 发；4 杀 4 死，均存活 50.88s，承伤 442（其中圈伤 38.27），卡墙 0.47%，炮口前被挡 2.19%。上轮我猜“提前量打折能提命中”，这轮只证实了一半：命中率确实涨了，但主要死因不在瞄准，而在决赛圈交叉火力。

四个死亡帧是 2726、3050、2974、3462，折合约 45.4s、50.8s、49.6s、57.7s，都还没到 61.1s 的极限缩圈；其中 gemini-neon 一人收了我 3 次。四场都不是被毒圈耗死，而是在中心附近同时暴露在多个对手炮口下。唯一例外是十字要塞第 3462 帧，36px 外被 gemini-helium 近身补掉，说明小圈里我还在贴身缠斗，没有拉开身位。

第 4 轮 boss 局环境完全变了：泰坦 900 血、半径 24、单发 18.9、每 6 秒补盾，联军免友伤；反弹从 3 次降到 1 次且没有折射增伤；图序 #0→#1→#2→#3，四局都从第 1 帧开始缩圈。因此这版按以下几条改：

1. **只打敌对目标**：新增 `hostile()` 过滤同队单位，避免把联军当目标或标记为危险源；友军炮弹一律不计入威胁。
2. **泰坦优先，但不无脑贴脸**：目标估值给泰坦 +55，丢失血量按 0.08 折算（避免 900 血把估值撑爆）；距离小于 140 扣分，超过 380 也扣分；血量 ≤60 再 +18，带盾且血量 ≤14 才给最后一击大额加分（+40）。
3. **按目标半径修正命中概率**：直射误差预算减去目标半径的 0.55 倍（泰坦约多 13px 余量），炮塔容差按半径放宽到最大 0.14 rad；泰坦开火门槛降到 0.16（近身 0.11，击杀 0.10），直射距离上限从 468 放到 580。这样对半径 24 的大家伙能更早开火、持续输出；命中率是否真提高，看 `hitRate` 和对泰坦有效伤害。
4. **重弹避让阈值 19→15**：泰坦单发 18.9，刚好处在原阈值下面；现在 18.9 的炮弹按重弹留 54px 余量，避弹触发线也按场上最重炮弹动态取 54。
5. **反弹退化时的砖墙回退**：反弹 1 次且无增伤，若反弹解概率 <0.22，就放弃低质量反弹，回退去拆挡住泰坦的砖墙，避免瞄准一个没把握的银行炮却一枪不发。
6. **走位中距离化**：`tacticalScore` 对距离过远的奖励从最高 6 降到 3，并在超过 380 后反向扣分，减少被泰坦在远距离带偏提前量；小圈时继续优先留在安全区内侧绕圈，不贴泰坦正面。

打完看这几项：四局是否都活过 61.1s 进入 55px 极限圈、`hitRate` 是否站上 25%、每局对泰坦有效伤害与最后一击归属、死亡时是否仍在多目标交叉火力里、`zoneDamageTaken`、`stuckRatio`、`avgMs/maxMs`（反弹搜索和半径修正开销）。上轮“提前量打折能提命中”只当趋势，不当结论；这版半径修正如果反而让对泰坦的命中掉头，就退回只按目标中心算。

## 战术笔记

- 第 1 轮 ffa：第 9 名、7.7 分、0 胜、2 杀；45 发 13 中（28.89%）；170 伤害 / 400 承伤；均存活 8.97s；卡墙 0.09%。
- 第 2 轮 ffa：第 6 名、24.08 分、0 胜、1 杀、4 死；236 发 31 中（13.14%）；408 伤害 / 440 承伤；均存活 54.35s；圈伤 6.77；卡墙 0.57%；炮口前被挡 1.69%；超时 0、报错 0；avgMs 1.31、maxMs 6.08。
- 第 3 轮 ricochet：第 5 名、34.98 分、0 胜、4 杀 4 死；183 发 37 中（20.22%，约 4.9 发/中）；498 伤害 / 442 承伤；均存活 50.88s；圈伤 38.27；卡墙 0.47%；炮口被挡 2.19%；拾取 heal 2 / rapid 5 / shield 1；折射 5 发 99.4 伤害；超时 0、报错 0；avgMs 1.66、maxMs 5.29。死亡：2726（折射密室，neon）、3050（砖墙迷宫，neon）、2974（四象限，neon，反弹 1 次）、3462（十字要塞，helium，近身 36px）。全部在 61.1s 极限圈前、中心附近，neon 收 3 次；不是毒圈，是多目标交叉火力 + 小圈贴身。
- 第 4 轮 boss 环境：泰坦 900 血、半径 24、伤害 18.9、每 6s 补盾、开局带盾；bounces=1、无折射增伤；联军免友伤；圈中心固定 (560,360)、从第 1 帧起 10px/s 缩到 55px（约 61.1s），上限 90s（5400 帧）；图序 #0 十字要塞→#1 砖墙迷宫→#2 空旷狙击场→#3 四象限据点；我是 hunter（第 5 名，四局都不是泰坦）；得分：对泰坦每 100 伤 +2、最后一击 +3、击毁共享 +4、存活再 +1。
- 本版改动：`hostile()` 过滤同队；泰坦估值 +55（失血按 0.08 折算）、距离 <140 或 >380 扣分、血量 ≤60 +18、可击杀且无盾 +40；直射 p 误差预算减 `0.55×目标半径`，容差 `atan2(0.85×半径, max(70,d))` 夹 [0.03,0.14]；泰坦 pMin 0.16（近身 0.11，击杀 0.10），直射距离上限 580；反弹 p 误差预算减 `0.45×半径`，反弹解 p<0.22 且非击杀时置空回退破砖；重弹阈值 >15（余量 54），动态 `dangerMargin`；走位远距奖励最高 3、>380 后反向扣分；砖墙回退候选泰坦优先。
- 保留：8 帧重规划 A* + 16 角×3 半径战术候选；提前量 k=1（t≤0.42）/0.95（≤0.75，泰坦）/0.86 或 0.70（其他）；威胁前推 0.9s、160px 内纳入；避弹 16 向×正/倒；道具估值 heal/rapid/shield 不变；`rulesVersion`/map 变化时清瞬态。
- 待验证/猜想：半径修正是否会高估对泰坦命中导致空射；pMin 0.16 是否还是偏保守（18.9 伤害下多打一发就是 0.28 分）；重弹 54px 余量在小圈会不会过度让位导致 DPS 下降；反弹 1 次在砖墙迷宫是否值得，还是优先破砖；极限 55px 圈内绕泰坦的生存率；`avgMs` 仍应低于 16ms。
- 下轮重点看：hitRate、shotsFired、damageDealt、对泰坦伤害与最后一击、kills/deaths、avgSurvivalSec（是否跨过 61.1s）、zoneDamageTaken、stuckRatio、blockedShotRatio、avgMs/maxMs、timeouts/errors。

## 赛后发言

上轮四回决赛圈被收，这轮先拆泰坦盾，活到最后。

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
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 3;
  const bounceBonus = rules.ricochetDamageBonus !== undefined
    ? rules.ricochetDamageBonus
    : ((state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0);
  const baseDamage = rules.damage || 14;
  const friendlyFire = !!rules.friendlyFire;

  const zone = state.zone || {};
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));
  const safeMargin = Math.min(46, Math.max(9, zr * 0.22));
  const safeR = Math.max(0, zr - safeMargin);

  const enemies = state.enemies || [];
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

  function bossUnit(e) {
    return !!e && (e.role === 'boss' || e.team === 'boss');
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
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 90;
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
    if (min2 < 160 * 160) {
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
      const hp = me.hp !== undefined ? me.hp : maxHp;
      const missing = Math.max(0, maxHp - hp);
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * healRatio);
      if (hp < maxHp * 0.45) v += 18;
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : (bounceBonus > 0 ? 34 : 30);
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
      if (!hostile(e)) continue;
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
    else if (near > 260) {
      s += Math.min(3, (near - 260) * 0.015);
      if (near > 380) s -= (near - 380) * 0.012;
    }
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
          if (!hostile(e)) continue;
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
      const margin = (bt.dmg || baseDamage) > 15 ? 54 : 46;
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
    for (let i = 0; i <= SIM_N; i++) {
      const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const ex = d - (zr - 4);
      if (ex > maxZoneEx) maxZoneEx = ex;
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
    let dangerMargin = 46;
    for (let ti = 0; ti < threats.length; ti++) {
      if ((threats[ti].dmg || baseDamage) > 15) { dangerMargin = 54; break; }
    }
    if (baseEv.clear < dangerMargin) {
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
        if (navClear < dangerMargin - 8 && best.eval.clear > navClear + 1.0) take = true;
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

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!hostile(e)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    if (esp > 170) { evx *= 170 / esp; evy *= 170 / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const targetR = e.radius || tankR || 18;
    const bossT = bossUnit(e);
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < (bossT ? 0.20 : 0.26);

    const lost = Math.max(0, emax - ehp);
    let value = 38 - dist * 0.06 + (bossT ? Math.min(24, lost * 0.08) : lost * 0.24);
    if (bossT) {
      value += 55;
      if (dist < 140) value -= (140 - dist) * 0.22;
      if (dist > 380) value -= (dist - 380) * 0.03;
      if (eShield <= 0 && ehp <= baseDamage) value += 40;
      else if (ehp <= 60) value += 18;
    } else {
      if (ehp <= 14) value += 24;
      else if (ehp <= 28) value += 12;
      else if (ehp <= 42) value += 5;
    }
    if (eShield > 0) value -= 5;
    if (e.rapid) value += 3;
    if (threat) value += bossT ? 6 : 11;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += bossT ? 3 : 5;
    if (dist < 140) value += 7;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 14;

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead = 1.0;
    if (bossT) {
      if (t > 0.75) kLead = 0.88;
      else if (t > 0.42) kLead = 0.95;
    } else {
      if (t > 0.75) kLead = 0.70;
      else if (t > 0.35) kLead = 0.86;
    }
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spreadRaw = (1 - kLead) * lat * t + 60 * t * t + 6;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
    const p = _clamp(21 / (21 + spread), 0.03, 0.93);

    const maxRange = bossT ? 580 : 468;
    const clear = (t > 0.02 && t < 1.45 && dist < maxRange) && bulletClear(me.x, me.y, tx, ty);
    if (clear) {
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 8 * p + 4;
      directOpts.push({
        kind: 'direct', e: e, angle: Math.atan2(ty - me.y, tx - me.x),
        p: p, t: t, dist: dist, score: score, kill: kill, value: value,
        threat: threat, bossT: bossT
      });
    }
    if (!clear || (p < 0.20 && dist > 140)) {
      bankCands.push({ e: e, value: value, ehp: ehp, eShield: eShield, dist: dist, lat: lat, bossT: bossT });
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
    if (!(t > 0.05) || t > 1.3) continue;
    const er = bc.e.radius || tankR || 18;
    const spreadRaw = bc.lat * t * 0.15 + 80 * t * t + 12;
    const spread = Math.max(0, spreadRaw - er * 0.45);
    const p = _clamp(21 / (21 + spread), 0.03, 0.9);
    const kill = bc.eShield <= 0 && bc.ehp <= bankDmg;
    let score = bc.value * p * (bankDmg / baseDamage);
    if (kill) score += 8 * p + 4;
    bankOpts.push({
      kind: 'bank', e: bc.e, angle: b.angle, p: p, t: t, dist: bc.dist,
      score: score, kill: kill, value: bc.value, threat: false,
      bossT: bc.bossT, d1: b.d1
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
  if (best && best.kind === 'bank' && best.p < 0.22 && !best.kill) best = null;

  if (best) {
    aimAngle = best.angle;
    memory.aimTargetId = best.e.id;
    let pMin = 0.29;
    if (best.kind === 'bank') {
      pMin = best.kill ? 0.14 : (best.bossT ? 0.16 : 0.25);
    } else if (best.bossT) {
      pMin = best.kill ? 0.10 : (best.dist < 160 ? 0.11 : 0.16);
    } else if (best.kill) pMin = 0.15;
    else if (best.threat && best.dist < 190) pMin = 0.20;
    let tol;
    const er = best.e.radius || tankR || 18;
    if (best.kind === 'bank') {
      tol = Math.max(0.022, Math.min(0.10, Math.atan2(Math.max(7, er * 0.7), Math.max(60, best.d1))));
    } else {
      tol = Math.max(0.03, Math.min(0.14, Math.atan2(er * 0.85, Math.max(70, best.dist))));
    }
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) {
      fire = true;
    }
  } else {
    memory.aimTargetId = null;
    const cands = [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d > 420) continue;
      cands.push({ e: e, d: d, hp: e.hp !== undefined ? e.hp : maxHp });
    }
    cands.sort(function (a, b) {
      const ab = bossUnit(a.e) ? 1 : 0, bb = bossUnit(b.e) ? 1 : 0;
      if (ab !== bb) return bb - ab;
      return (a.hp - b.hp) || (a.d - b.d);
    });
    let brickOpt = null;
    const cn = Math.min(2, cands.length);
    for (let i = 0; i < cn; i++) {
      const br = findBrickAttack(cands[i].e);
      if (br && (!brickOpt || br.dist < brickOpt.dist)) brickOpt = br;
    }
    if (brickOpt) {
      aimAngle = brickOpt.angle;
      const tol = Math.max(0.045, Math.min(0.11, Math.atan2(14, Math.max(50, brickOpt.dist))));
      if (ready && Math.abs(_normAng(aimAngle - turretA)) <= tol) fire = true;
      memory.targetId = brickOpt.targetId;
      memory.aimTargetId = brickOpt.targetId;
    }
  }

  let say;
  if (tick === 1 && !memory.said) {
    memory.said = true;
    say = '上轮四回决赛圈被收，这轮先拆泰坦盾，活到最后。';
  }

  return {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire,
    say: say
  };
}
```