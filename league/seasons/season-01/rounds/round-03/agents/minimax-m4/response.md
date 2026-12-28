## RAW COT 原始思考链

Let me think about this carefully. We're MiniMax M4, rank 11 of 13 in round 3 (ricochet). Next round is boss mode: one titan vs many hunters, 4 matches. Need to write a full controller handling both roles (boss and hunter), with bounces=1, no ricochet bonus.

Key data from round 3:
- shotsFired 66, hits 17 (25.8%), blockedShotRatio 30.3%, avgSurvivalSec 15.86, deaths 4, damageDealt 298.8.
- Killed twice by gpt-6-3-astra, 0 damage dealt to it in both deaths. Actually damageDealt to astra = 0 across 2 deaths.
- Death snapshots: I had hp 6.2 or 1.3 at death with no shield pickup, no heal pickup (0 heals, 1 rapid). Pickups: heal 0, shield 0 — I never picked up heal or shield in 4 matches. That's a big lever: survival 15.86s avg.
- Blocked shot ratio 30.3%: my fire condition fired when muzzle line blocked by steel within 120px — I was firing into walls a lot. In boss mode with bounces=1 and no bonus, that wasted fire matters less for damage but cooldown is the limiter.
- zoneDamageTaken 0, good.

Let me look at what really killed me: in each death snapshot, I was at 20-34 hp with many incoming bullets, moving with turn -1 (spinning) and move ~0.4 — the dodge candidate selection keeps changing direction (wantHist spread). Note at tick 1050 speed 23.1, tick 1065 39.94 — I was losing speed turning constantly. qwen-4-max mentioned exactly this fix: full throttle while turning. My move = max(0.4, cos(diff)) — that means when turning, move drops to 0.4, and speed collapses. In snapshots speeds of 42, 23, 25, 65, 51 appear repeatedly — speed 42 is exactly 0.4*105. So I'm spending lots of time at 40% speed while turning. That's a concrete, measurable problem: avgSpeed 88.33 is actually okay-ish but the death snapshots show many at 42.

So the diagnosis: (1) turning slowdown during dodge made me a sitting target; (2) zero heal/shield pickups in 4 matches — I died with hp 6.2 / 1.3 without ever grabbing a heal; (3) 30% of shots blocked by steel right in front of the muzzle; (4) survival 15.86s.

For boss mode, what matters:
- Hunters: dealing damage to boss gives +2 per 100 damage, last hit +3, shared win +4, alive +1. So survival AND damage both matter. Boss has 900 hp, 18.9 dmg per shot (damage 14 × 1.35), radius 24, shield regen every 6s, starts with shield.
- Titan (boss) role: +1 per kill, +0.5 per 100 damage, clear win +12. Only top 4 of the standings are titan; I'm rank 11, so likely never boss. But I should write code handling boss role anyway.
- Zone: shrinks from tick 0 at 10px/s to 55px radius at ~61s, then ~29s of melee in a 110px diameter circle. So endgame is extremely cramped — everyone inside a tiny circle. Boss with 900hp, hunters 100hp each, boss damage 18.9.
- Because the zone is so small at the end, staying alive in the final circle is about dodging at close range, which is nearly impossible. Best hunter strategy: deal damage early from range while staying inside the shrinking circle, then position at the circle edge far from boss.

Important consideration: hunters are all on one team, no friendly fire. So I should only target the boss (enemies[] will presumably only include boss since allies are hunters). Actually enemies are vision-visible enemies; with friendlyFire false, enemies[] probably contains only the boss when I'm a hunter; when I'm boss, enemies = all 12 hunters.

Key design:
1. Role detection: state.self.role === 'boss' / team.
2. As hunter: target is the boss. Keep distance ~250-300 (outside boss's effective threat?), stay inside zone with margin, strafe to dodge, shoot when predicted hit. Also grab pickups (heal/shield/rapid). Avoid being nearest to boss — the boss targets... unknown. But boss likely targets nearest. So prefer to keep distance while still inside zone. In late circle (radius 55) there's no room: just keep moving around circle edge opposite the boss, and shoot continuously.

3. Boss shield: boss has shield that regenerates every 6s and blocks a shot (shieldBlocks=1 presumably for pickups; boss "开局带盾，每6秒补盾"). Firing at shield wastes damage (有效伤害 only counts actual HP damage). So don't waste shots into shield? Hard to know shield value; we can read e.shield. If boss.shield > 0, a shot will be absorbed — but the shield regen timer restarts? "每 6 秒补盾" — regen timer. Hmm. Shooting shield still pops it, which benefits the team. Actually if the boss shield blocks one hit, then pop it and the next shots do damage. Team of 12 hunters firing every 0.82s → plenty of shots. Popping the shield matters little. But for me, +2 per 100 damage means I want my shots to land on HP, not shield. Still, shooting is free-ish. Keep firing; but slightly prefer waiting? Cooldown 0.82s; a wasted shot on shield is a 14 damage loss for me but shield removal for team. I'd rather fire when a shot would hit (not require shield=0), since holding fire delays my damage. But if boss shield is up and no one else is firing, my shot pops it and then 6s later... hmm, shieldRegen countdown probably restarts on... unclear. Simple: if boss has shield and I have a clean line, still fire — the shield pop is valuable to the team and my next shot in 0.82s likely lands while boss shield regen is 6s away. That's a good argument: pop shield, then my following shots within 6s land on HP. Yes — fire at shield, because regen is 6s, meaning after pop there's a 6s window.

Actually careful: "每 6 秒补盾" - shieldRegen is a countdown; when it hits 0 and shield < max, it refills. If shield already full, maybe it stays. Popping shield gives 6s of vulnerability — 7 shots per hunter. So fire freely.

4. My own shield pickups (shield 抵挡一发且不叠加): in boss mode with boss dmg 18.9, a shield is huge. Heal 40% = 40hp.

5. Zone damage 14/s — deadly fast, ignores shield.

6. Mud slows; boosts help.

Now, engineering decisions. Must stay under 16ms/frame; previous maxMs 7.95 and avg 1.09 — fine. I can afford somewhat more.

Key improvements for round 4:
A. Speed discipline: never drop below ~0.85 throttle while turning (use reverse instead when the target is behind, keeping |move|=1). Concretely: move = 1 (or -1) always; choose forward/reverse by which requires less rotation, with hysteresis. This addresses the 42px/s deaths. That is a real fix from data.

B. Fire discipline: 30% of shots blocked by steel within 120px. In boss mode, with bounces=1 and no damage bonus, direct shots dominate. My fire check: trace from turret angle up to 1.8s and hitScan. The blockedShotRatio metric measures shots fired where muzzle line hits steel within 120px... but those shots could still be legitimate bounces. In bounces=1 with no bonus, a 1-bounce shot is fine (still 14 dmg) but a shot that hits steel and comes back to nothing is a waste. My current fire gate does hitScan with prediction, so it should already reject. But 30% blocked means my trace() may be inaccurate near walls. Hmm — maybe the issue is muzzle position: bullets spawn at the tank center + muzzleInset, but my trace starts from me.x, me.y (center). If the tank is adjacent to a wall (radius 18, tile 40), the bullet starts inside/at the wall edge. Actually blocked ratio likely counts shots where a steel tile is within 120px along the aim direction — which includes legit bounce shots. With bounces=3 previously, bounce shots were 10 of 17 hits (ricochetHits 10, ricochetDamage 218.4 of 298.8 total). So most of my damage came from bounces and hits counted 17. So 30% "blocked" is partly intentional bounce play. But my hit rate 25.8% is low and time-to-kill poor.

For boss mode: boss radius 24 (bigger target, +3 bullet radius = 27 effective), boss speed? Probably same 105 px/s? "泰坦生命900, 伤害18.9, 半径24px" — speed likely same. Big target at range = much easier. And 12 hunters shooting one target: the boss will die fast probably. So hunter's score is mostly about damage dealt share + survival (alive +1) + shared win (+4 if I dealt damage).

So hunter strategy: maximize damage dealt to boss (damage share is a race against 11 other hunters), stay alive. Damage race: 900 HP / 14 per shot = 65 hits needed total. If I land ~1 hit per 1.5s over 60s = 40 shots... everyone's shooting. The boss has shield every 6s (1 block) and maybe healing? No heal mentioned for boss.

Realistically the boss dies in maybe 20-40s given 12 hunters × ~25% hit rate at ~1 shot/0.82s... 12 hunters × 0.3 hits/s each × 14 = 50 dps → 900hp in 18s. Wow, fast. So the fight is short! Total damage race is short → every shot counts, and surviving matters. Also I need to be alive at boss death for +1.

Hmm, but boss shield blocks one hit every 6s — minor.

So for hunters: get in range early, fire constantly with accurate lead, dodge boss bullets (only boss's bullets threaten; boss damage 18.9 per hit, 6 hits to kill me... 100/18.9 = 5.3 → 6 hits). Dodging matters a lot: only one enemy shooting at me (plus possibly 12... no, only boss is enemy). So dodge is much easier than FFA: I only need to dodge one shooter's bullets! That's a huge simplification: my 17-direction dodge simulation can be much more effective, and I can also use boss's cooldown timing (boss.cooldown field visible? For enemies, cooldown field exists) — when boss just fired, I have 0.82s of safety.

Also as a hunter I should keep my distance so bullets take long to arrive, but the zone shrinks. And I must not stand between the boss and... friendly fire off, so allies' bullets pass through me (bullets don't damage allies; do they collide with allies? Probably pass through since friendlyFire false — likely they pass through or are ignored).

Important: as hunter, other hunters may be targeted by the boss, so if I'm far and others are near, boss shoots them. Late game in the 55px circle, everyone is point blank.

C. Pickups: I collected 0 heal/0 shield in 4 matches. For boss mode pickups matter hugely (40% heal). Increase pickup priority and, crucially, don't abandon heal when under fire: my current logic drops pickups only when out of zone. The issue was likely that pickups were contested ("敌人明显更近时扣分") — with 12 hunters on one team, "enemy closer" logic is wrong: enemies = only boss. So in boss mode I should compete for pickups more aggressively. Also the zone constraint.

D. Role boss: if I'm ever the titan (top 4 in standings... I'm rank 11, unlikely, but rules say top 4 of the current standings rotate; my rank is 11 so basically never boss unless others' ranks shift—my rank 11 means I'm not in the top 4). Still implement a boss behavior: target nearest/weakest hunter, keep moving, use zone pressure, stay in zone, prefer close range for hits. Score for boss: kills +1, damage +0.5/100, clear win +12. So boss wants to kill all 12 hunters: +12 plus kills. Strategy: stay in zone center, hunt nearest hunter, prefer low-hp targets, keep moving perpendicular. Also dodge? 12 hunters shooting at once—dodging is nearly futile; better to keep moving constantly (circular strafing) and use pickups (heal 40%).

Now let me write the controller. It should be a single think() with shared infrastructure (grid helpers, trace, dodge) and two behavior branches.

Key components to keep from previous version (they work): A* pathing, circleFree, trace/hitScan, dodge simulation, unstuck, hysteresis.

Changes:
1. Full-throttle drive (no 0.4 throttle), with forward/reverse choice + hysteresis; keep turn = clamp(diff*3.5).
   Actually reverse driving means aiming chassis opposite. Fine.
   But careful: if I always drive at full speed, in the tiny 55px final circle I'd bounce around. Use a "arrive" scaling: if goal is very close (<40px) reduce speed to 0.6. And in the final circle, movement is wall/circle bounded anyway.

2. Fire gate: direct shot preferred; allow 1 bounce. Require predicted hit with lead using enemy velocity; allow firing only if predicted hit within time and slack. Keep the current-turret-angle recheck (it worked, hit rate 25.8% which was okay). Also handle boss shield: fire anyway.

3. Hunter positioning: prefRange ~260 while zone allows (boss dmg 18.9, bullet speed 360 → at 260px, bullet flight 0.72s, dodgeable). Late circle: stay at the zone edge opposite the boss. Score candidate positions: distance to boss near pref, penalty if within 150 of boss, bonus for being far from boss direction of fire... Simple: prefer positions at distance ≈ prefRange from boss, inside safeR, with LOS (no LOS → -).

Also important: because the zone shrinks to 55px radius while boss radius is 24, at the end everyone crowds in. Being outside the circle costs 14/s. At the end, I should hug the circle edge on the far side from the boss and strafe.

4. Dodge: only consider enemy bullets (team != mine). In hunter mode only boss's bullets matter. Use better simulation: for each candidate direction (24 dirs + stay), simulate my path for 0.9s in steps, check bullet traces. Prefer directions aligned with goal. Add penalty for leaving zone (heavy), and for walls.

5. Pickups: prioritize heal when hp<70, shield when no shield; compete regardless of who is closer (allies may take it but no penalty for being "enemy closer" since allies aren't enemies). But do consider: if boss is closer to pickup... boss won't pick up? Probably anyone can pick up. Keep a mild penalty.

6. Boss branch: target selection = nearest hunter with low hp bonus; prefRange ~170 (closer = easier hits, 18.9 dmg); movement: circle-strafe around target while staying inside zone; fire on predicted hit; grab heal pickups when hp<60 (boss hp 900, heal = 40% of max = 360! huge). Actually healRatio 0.4 of maxHp → boss heal = 360 HP. That's a massive lever for the boss: grabbing heals. And pickups spawn inside the zone. So boss should go for pickups when hp low-ish, else chase. Note boss shield regen every 6s.

Boss damage output: 18.9 per hit, cooldown 0.82s. To clear 12 hunters × 100hp = 1200 hp → 64 hits; in 90s boss can fire 110 shots. So clearing requires high hit rate — boss wants to be close to hunters. Fine.

Also boss should avoid mud and stay in zone.

7. rulesVersion change: reset memory. Already handled.

8. Say: brief line at start.

Also handle `state.hill` irrelevant (mode boss, hill inactive).

Let me also keep time budget: 96-angle sweep + refinements was fine (maxMs 7.95). For boss mode I can reduce: hunters only have 1 enemy → I can afford finer search: 180 angles sweep + refinement, plus analytic direct-lead angles. And for boss role, 12 enemies: cap candidates at 6.

Let me now write the code carefully.

Structure:

```js
const D8 = [...];

function think(state, memory) {
  // setup, helpers (same as before mostly)
  // role detection
  const isBoss = me.role === 'boss' || me.team === 'boss';
  // target selection
  // plan search (angle sweep) -> aim + fire gate
  // positioning goal
  // dodge
  // drive
  // unstuck
  // fire
}
```

Details:

Helpers: clamp, wrap, solid(r,c) using grid (steel=1, brick=2 solid; also treat out of bounds solid), circleFree, walkable, losClear, trace with MB bounces and brick absorb, hitScan.

Note trace uses grid values: v===2 brick → break (absorbed); v===1 steel → reflect. Boundary reflect.

For boss mode bounces=1.

Lead computation: iterative intercept.

Plan search for hunter (1 target): 
- direct lead angle with refinement ±k*0.006
- sweep 120 angles with maxT 1.5 and slack 6 (boss radius 24 → hr = 24+3+slack)
- refine best ±8*0.008
Score: -t*40 + (hr-m)*1.0 + bonus for bounce? With no bonus, prefer direct (shorter t). Also small penalty for bounce (risk of geometry mismatch with brick changes).

Fire gate: re-trace from current turretAngle; if hitScan finds the target within time, fire. Additionally, if plan exists and turret is within 0.03 rad of plan.a and plan's predicted hit is still valid (re-check using trace at plan.a), fire. My previous gate used turret angle only, which means I need turret to physically reach the angle — good, it prevents firing into walls. Keep that but add: also allow firing when the turret-aimed shot hits any enemy (in boss mode, any hunter for boss role; boss for hunter).

Hmm, the previous blockedShotRatio 30% suggests the gate fires shots where a steel wall is within 120px in front of the muzzle — those might be legit 1-bounce shots. To reduce waste in boss mode, I'll require: either direct hit predicted on the current turret line, or a bounce shot whose traced path passes within hit radius. That's what hitScan does over the full traced path including after bounce. So it's already covered. The 30% "blocked" metric likely counts any steel within 120px along the aim ray regardless of whether it then bounces to hit — those are bounce shots (10 of my 17 hits were ricochets, consistent). In boss mode with bounces=1 and no bonus, I'll add a mild preference for direct shots and require bounce shots to have a comfortable miss margin (slack smaller: require m < hr - 4).

Let me implement scoring: s = -h.t*40 + (h.hr - h.m)*1.0 - (h.b>0 ? 6 : 0).

Also for the fire gate: for boss-role, enemies are many; use same.

Also should I avoid shooting when an ally is in the line? Friendly fire off, so no.

Dodge: threats = bullets with team !== me.team (or owner !== me.id and team differs). In hunter mode, team "hunters"; boss team "boss". Use: skip if b.owner === me.id; skip if b.team === me.team.

Simulation: for each of 24 directions + stay, 9 steps of 0.1s up to 0.9s. For each step, compute my position (with wall blocking), compare to each threat trace point at that time index. Penalty weighted by proximity and earliness. Also penalty for out-of-zone (heavy 80 + growing), penalty for blocking wall, and goal alignment bonus (25 * dot).

Improve over previous: previous used 6 steps 0.1s and required circleFree for each step; if blocked → break with +25. Keep similar but with 24 dirs.

Also add: for hunter mode, weight dodge more (boss dmg 18.9): use lim = R + 3 + 10.

Additionally: if hp low and boss bullet incoming, prefer perpendicular to bullet direction — the general simulation handles it.

Zone handling: safeR = zone.radius - 40 (but zone min radius 55 → safeR 15). Hmm, at radius 55 with boss radius 24 and me 18, safeR = max(15, 55-40)=15 → I must be within 15px of center?? That's inside the boss potentially. Better: use safeR = max(zone.radius - 18, zone.radius*0.6)? The zone damage triggers when "车心出圈" — center out of circle. So being at center-distance up to radius is safe. Use margin: safeR = max(zone.radius - 22, zone.radius * 0.7) → at 55: max(33, 38.5)=38.5. So I keep within 38.5px of center. With boss also in there... crowded but OK. Let me use safeR = max(8, min(zone.radius - 30, zone.radius * 0.75))? At large radius 665: min(635, 499) = 499 — too restrictive early; I want to use the whole arena early. Hmm: early, no need to hug center; being at radius-45 is fine (already 0 zone damage). Late, the margin matters. Use safeR = max(zone.radius - 40, zone.radius * 0.68). At 55 → max(15, 37.4)=37.4. At 300 → max(260, 204)=260. At 665 → 625. Good.

Goal computation:
- If out of safe zone (dZ > safeR + 8): goal = point at safeR*0.7 along my direction from zone center... Actually better: head toward zone center but stop at safeR*0.8. Use k = min(0.8, (safeR*0.8)/dZ) as before-ish.
- Else: pickups / positioning.

Positioning for hunter: candidate grid points (step 2 tiles = 80px) inside safeR, free; score:
 - |dist to boss - pref| * 0.8 penalty
 - if dist to boss < 140: penalty (140-d)*2
 - crowd: allies near? Allies don't hurt me (no friendly fire) — but they draw boss fire away from me. Being near allies is actually GOOD for a hunter (boss can only shoot one target; and boss bullets aimed at ally... they still travel and might hit me? bullets hit any enemy tank? With friendlyFire false, boss bullet hitting any hunter damages it presumably). Slight preference to be spread out? Actually clustering near allies means the boss's shots aimed at a nearby ally might hit me. Keep mild: prefer not too close to allies (separation), small weight.
 - Prefer LOS to boss (since we want to shoot): +30 if los else -10 (shooting is the score).
 - Wall adjacency penalty, openness bonus, edge penalty, mud penalty.
 - Prefer positions on the far side of the zone from the boss (uses the zone diameter): with small zones, this matters: -|dBoss - pref| handles it if pref ~ zone diameter. Let me set pref = clamp(260, ..., safeR*1.6)? For a small circle, max achievable separation ~2*safeR. So pref = min(260, safeR*1.7 + 20).

For boss role positioning: prefer near target (pref 160) but inside zone, avoid crowd of hunters? Boss has 900hp and 12 shooters; the best is to keep moving and pick off isolated/low-hp hunters. Keep: pref 150, prefer LOS, penalty for being surrounded (count hunters within 150: -15 each), bonus for heal pickups when hp < 70%.

Pickup priority (both roles):
- heal: value = healAmount (0.4*maxHp) scaled: v = (0.4*maxHp) / (14) * ... let me use simple: heal: hp<maxHp*0.75 ? (maxHp - hp) * 1.2 + 60 : 20. For boss maxHp 900: heal = 360*1.2+60 huge → always go. Good, boss should prioritize heals.
- shield: no shield ? 200 : 20
- rapid: 120 (doubles fire rate → doubles damage output → in hunter mode very valuable). Actually rapid = cooldown ×0.5 for 8s → +~10 shots. Very valuable for damage score. Value 160.
- distance penalty 0.3/px, cap 700.
- Must be inside zone (dist to zone center < zone.radius - 25) unless I'm boss and... same.
- For hunters, don't need "enemy closer" penalty; instead a small penalty if an ally is much closer (they'll take it): -40 if ally closer by 60px. Keep mild.

Fire only when it counts: for hunter, target boss. For boss role, enemies = hunters.

Special hunter consideration: don't waste shots? No — firing at shield pops it. Fire whenever a hit is predicted.

Also: avoid friendly-fire-free allies blocking? ignore.

Unstuck: keep as-is (0% stuck).

Now throttle: move = ±1 normally; if goal distance < 45 → 0.6. And when dodging, always full throttle in chosen direction.

Forward/reverse selection: diff = wrap(want - angle). If |diff| < 1.35 → forward; if |diff| > 1.85 → reverse; hysteresis in between keeps previous. When reversing, turn toward wrap(want + PI - angle).

But careful: reversing means the tank moves backward; turret independent — fine.

One risk: with full throttle always, the tank slams into walls more; dodge sim penalizes blocked directions (circleFree along path), and unstuck handles. Stuck ratio was 0 before; I'll keep the unstuck logic and also add a "wall ahead → slow" check: if circleFree fails within 20px ahead at full throttle and we're not dodging, allow move 0.5. Hmm, that reintroduces the speed loss. Instead, when the direct path to goal is blocked and we don't need dodge, use the A* waypoint direction which already avoids walls. Keep full throttle. The unstuck detector handles the rest.

Actually one important subtlety: previously move = max(0.4, cos(diff)) throttled while turning — this reduces wall-crash frequency. With full throttle + turn, we may scrape. The candidate direction from dodge sim is checked with circleFree at each step so it won't crash during dodge. For goal-following, A* handles it. I'll add a mild safety: if !circleFree(me + fwd*24) then reduce throttle to 0.5 (we're about to hit a wall) — this only triggers near walls, not during turns. Good compromise.

Let me write final code. Keep it reasonably compact but complete, no external deps.

I need to be careful with the trace() function and memory buffers.

Also handle `state.rulesVersion` and `memory.mid` reset.

Let me write.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const W = A.width, H = A.height;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const BONUS = (state.modeConfig && state.modeConfig.ricochetDamageBonus) || 0;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const isBoss = me.role === 'boss' || me.team === 'boss';
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const zone = state.zone && state.zone.active ? state.zone : { x: W/2, y: H/2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  ...
```

Init memory with buffers.

Lead/intercept function:

```js
  function intercept(e, ang0) { ... }
```

Plan search:

```js
  function searchPlan() {
    const buf = memory.T[0];
    let best = null;
    const cands = enemies.slice().sort((p,q)=>tgtValue(q)-tgtValue(p)).slice(0, isBoss ? 6 : 3);
    const evalAngle = (ang, slack, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      for (const e of cands) {
        const h = hitScan(buf, e, slack, maxT);
        if (!h) continue;
        const s2 = tgtValue(e) - h.t * 40 + (h.hr - h.m) * 1.0 - (h.b > 0 ? 6 : 0);
        if (!best || s2 > best.s) best = { a: wrap(ang), e, t: h.t, b: h.b, m: h.m, s: s2 };
      }
    };
    for (const e of cands) {
      // iterative lead
      ...
      for (let k=-4;k<=4;k++) evalAngle(base + k*0.006, 3, 1.3);
    }
    const N = isBoss ? 120 : 180;
    for (let i=0;i<N;i++) evalAngle((i/N)*Math.PI*2 - Math.PI, 6, 1.6);
    if (best) for (let k=-8;k<=8;k++) evalAngle(best.a + k*0.008, 4, 1.6);
    memory.plan = best;
  }
```

Wait — careful: `best` in evalAngle uses `best.a` for refinement; fine.

Note hitScan for boss target uses e.radius (24). Good.

tgtValue for hunter mode: target is boss: value = 100 - d*0.05; shield penalty -10 (don't care much). For boss role: nearest + low hp bonus + kill potential: v = 100 - d*0.15 + (e.hp<=40?60: e.hp<=70?25:0) - (e.shield>0?20:0) + outside-zone penalty.

Position eval: as described.

Now the drive/dodge.

Dodge threats: iterate bullets; skip owner===me.id or team===me.team; skip if team undefined? Use: if (b.team && me.team && b.team === me.team) continue.

For each threat trace from bullet pos with its direction, 1.1s.

Candidates: 24 dirs + stay. Steps k=1..9 (0.1s each). Compute nx,ny = me + u*TS*t; if !circleFree → blocked (pen += 20, break). Then for each threat, idx = round(t/DTS)-1; if idx < n: d = dist; lim = R + 3 + pad (pad 9); if d < lim → pen += (lim-d)*32/(0.4+t).

Zone: if hypot(nx-zone) > zone.radius - 12 → pen += 70 (per step accumulate? use once with weight based on steps: pen += 70 * (k/9)) — better: count steps outside, pen += 40 each.

Also add: don't stand still preference: stay penalty 5 when threats exist (encourages movement).

Goal alignment: s = -pen + dot(u, dir)*24.

Then wantX/wantY from best. If no threats and dir is ~0 → strafe around target (as before).

Boss-role special: dodge still useful.

Then drive.

Fire gate:
```js
  let aimAngle = me.turretAngle, fire = false;
  if (plan) aimAngle = plan.a;
  else if (lead) aimAngle = atan2(...)
  if (cd <= 0.02 && enemies.length) {
    const fb = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.6, fb);
    let bv = -1e9;
    for (const e of enemies) {
      const sp = Math.hypot(e.vx||0, e.vy||0);
      const h = hitScan(fb, e, sp < 30 ? 5 : 2, sp < 30 ? 1.6 : 1.1);
      if (!h) continue;
      const v = tgtValue(e) - h.t*40 - (h.b>0?6:0);
      if (v > bv) { bv = v; fire = true; }
    }
  }
```

Hmm: one issue — hitScan predicts with constant velocity extrapolation; boss moving at 105px/s perpendicular: at t=0.7s the boss moves 73px; if it changes direction, miss. With radius 24+3+2 = 29 slack 2, need angular accuracy. To improve hit rate in boss mode: prefer shorter shots (closer range) — hence pref range 240 rather than 300. Also, the boss is a big target and there are 12 hunters; hit rate maybe 40-50%. Let me set hunter pref ~230, and also require for the fire gate that the miss margin is decent (slack 2 default).

Another consideration for hunter: it's better to fire from positions where the boss is moving predictably (e.g., boss chasing an ally in a straight line). Can't easily detect. Keep simple.

Also: hunters should avoid firing when a shot would hit nothing — the gate handles.

Let me also consider: in boss mode, is `enemies` for a hunter only the boss? Presumably enemies excludes allies (allies listed separately). Yes.

Potential trap: if boss is dead and I'm alive → match ends. Fine.

Now say lines: at tick<5: '泰坦血厚，贴着圈打输出' (hunter) / boss: '泰坦下场，一个都别想跑'. Also on kill.

Let me now write the full code, being careful about performance: evalPos over grid step 2 within zone bounds — at start zone radius 665 covers whole map: 28x18 tiles /2 = ~14x9=126 candidates, each with loops over enemies (1 for hunter, 12 for boss) + wallAdj + openness (8 circleFree) — fine. Only recompute every 8 ticks.

A* every 18 ticks or on goal change: fine.

Dodge: 25 candidates × 9 steps × threats (few) — fine. Trace per threat: up to 1.1s → 1.1/0.0111 = 99 steps. Fine.

Plan search: hunter 180 sweep + 4*9 + 17 = ~233 traces of up to 1.6s = 144 steps each → 33k steps + hitScan per candidate. Fine (previous 96+ did 7.95ms max). 180 might double it; but hunter mode has 1 enemy for hitScan. Boss role: 120 sweep with 6 candidates hitScan — hitScan loops n=144 × 6 = 864 per evalAngle × ~200 evals = 172k ops. Fine.

Let me write the final code.

One more thing: memory buffers T need capacity: maxT 1.8s → 1.8/0.0111 = 162 steps; buffer 200 fine. For dodge traces 1.1s.

Also unstuck uses wantHist.

Also need `memory.rev` hysteresis init.

Write the response now.

Regarding the review content:
- What to change and why:
  1. Full-throttle drive. Evidence: death snapshots show speed 42 (=0.4×105) at ticks 525, 585, 600, 1125, 1215 and 23.1 at 1050, 25.66 at 1005 — I spent the last seconds before each death at 40% throttle because move= max(0.4, cos(diff)) while turning. 4 deaths, avg survival 15.86s.
  2. Fire into steel: 30.3% of shots blocked by steel within 120px; hit rate 25.76%; in boss mode bounces=1 and no damage bonus, so bounce shots lose value (ricochetDamage 218.4 of 298.8 last round was bonus-inflated and vanishes now). So direct-shot-first with bounce only as a fallback.
  3. Zero heal/shield pickups across 4 matches (pickups heal 0 shield 0 rapid 1) while dying at 6.2/1.3 hp — in boss mode heal is 40% of maxHp and shield blocks one 18.9 shot. Also the old "enemy closer → drop pickup" rule was aimed at FFA; in boss mode the only enemy is the boss, so it shouldn't gate my pickups.
  4. Role branch: never played boss (bossMatches 0). Need both.
- Hypothesis to verify: whether boss dies fast (12 hunters × 14 dmg vs 900 hp + shield every 6s) → then damage share race decides my score; measure my damage share and survival.
- Validation list for next round: hunter damage dealt to boss, my share of boss HP, survival ticks, pickups heal/shield count, hit rate, shots blocked ratio, avg speed during last 3s before death (want >90), zone damage.

Statement about being wrong last round: I bet bounce-heavy play would pay (ricochetHits 10, ricochetDamage 218.4) — next round bounces=1, bonus=0, that whole income line is gone. Admit: "上轮把身家压在多跳增伤上，这轮规则把这行收入砍了" — honest admission.

Also: last round notes said "旧结论'不做反弹射击'作废" — now with bounces=1/bonus 0 it flips back to direct-first.

Now the say: 24 chars max. Something like "泰坦血厚，我先抢血包再开炮" (14 chars) or mention astra: "astra，两次收我，这轮泰坦局算账". The instruction: name someone if you want revenge. Astra killed me twice, 0 damage dealt back. I'd say: "astra 收我两次，输出 0；这轮泰坦局还账" — count chars: must be ≤24 字. "astra收我两次，这轮泰坦局还账" ~ 16 chars. Good. Use that.

Now write the full JS. Let me be careful and complete.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const W = A.width, H = A.height;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const isBoss = me.role === 'boss' || me.team === 'boss';
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const zone = state.zone && state.zone.active ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
```

init:
```js
  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion || memory.role !== me.role) {
    ... reset
    memory.role = me.role;
  }
```

Helpers same as before.

Then target value:

```js
  function tgtValue(e) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    if (isBoss) {
      let v = 100 - d * 0.18;
      if (e.hp <= 40) v += 60; else if (e.hp <= 70) v += 25;
      if ((e.shield || 0) > 0) v -= 20;
      if (Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) v -= 20;
      return v;
    }
    let v = 120 - d * 0.06;
    if (Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) v -= 10;
    return v;
  }
```
For hunter, only 1 enemy anyway.

Lead selection:
```js
  let lead = null, lv = -1e9;
  for (const e of enemies) {
    let v = tgtValue(e);
    if (e.id === memory.tgtId) v += 25;
    if (v > lv) { lv = v; lead = e; }
  }
  memory.tgtId = lead ? lead.id : null;
```

Position eval:

```js
  function prefRange() {
    if (isBoss) {
      let p = 150;
      if (me.hp < maxHp * 0.3) p = 220;
      return p;
    }
    let p = 230;
    if (me.hp < 40) p = 280;
    p = Math.min(p, safeR * 1.7 + 20);
    return Math.max(60, p);
  }
```

evalPos:
```js
  function evalPos() {
    const pref = prefRange();
    const cands = [];
    const c0 = Math.max(0, Math.floor((zone.x - safeR) / ts));
    ...
    for (let r = r0; r <= r1; r += 2) for (let c = c0; c <= c1; c += 2) {
      if (solid(r,c)) continue;
      const x = c*ts + ts/2, y = r*ts + ts/2;
      const dz = Math.hypot(x-zone.x, y-zone.y);
      if (dz > safeR) continue;
      if (!circleFree(x,y,R)) continue;
      let de = 1e9;
      for (const e of enemies) { const d = Math.hypot(e.x-x, e.y-y); if (d<de) de=d; }
      let s = 0;
      if (enemies.length) s -= Math.abs(de - pref) * 0.8;
      else s -= dz * 0.2;
      if (de < 130) s -= (130 - de) * 2.0;
      if (isBoss) {
        let near = 0;
        for (const e of enemies) if (Math.hypot(e.x-x, e.y-y) < 150) near++;
        s -= near * 14;
      } else {
        // 联军同伴：别扎堆，分散泰坦火力
        let crowd = 0;
        for (const a of allies) { const d = Math.hypot(a.x-x, a.y-y); if (d < 90) crowd += (90-d)*0.25; }
        s -= crowd;
      }
      if (grid[r][c] === 3) s -= 40;
      if (dz < safeR * 0.4) s += 8;
      s -= wallAdj(x,y)*14;
      s += openness(x,y)*14;
      if (x<50||x>W-50||y<50||y>H-50) s -= 30;
      if (memory.cgoal && Math.hypot(x-memory.cgoal.x,y-memory.cgoal.y) < 32) s += 30;
      cands.push({x,y,s});
    }
```
Then LOS bonus: ready ? (los ? 35 : -12) : (los ? -6 : 15).

For hunter we want LOS always (we always want to shoot) — for boss role too. Since both roles want to shoot, simplify: bonus = los ? 30 : -15. But keeping cover matters when cooldown... For hunter mode, only one enemy, dodge by movement; keeping LOS is best for score. So: bonus = los ? 30 : -15. Drop the ready logic. That simplifies.

Then goal: zone / pickup / cgoal.

Pickup valuation:

```js
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 20) continue;
      if (dp > 700) continue;
      let val;
      if (p.type === 'heal') {
        const miss = maxHp - me.hp;
        val = miss > maxHp * 0.2 ? miss * 1.2 + 60 : 15;
      } else if (p.type === 'shield') val = (me.shield||0) > 0 ? 15 : 200;
      else val = (me.rapid||0) > 0 ? 15 : 160;
      val -= dp * 0.3;
      // 同队先到就让给他们
      for (const a of allies) if (Math.hypot(a.x-p.x, a.y-p.y) < dp - 60) { val -= 40; break; }
      if (val > bps) { bps = val; bp = p; }
    }
```
For boss role, allies = other bosses? No—boss has no allies (allies would be empty). Fine.

For hunter heal: miss*1.2+60: if hp=20, miss=80 → 156. distance penalty 0.3/px → within ~500px worth it. Good. And we should allow pickup goal even when the boss is close. But: should pickups override positioning? Yes if val > 0 threshold. Use bps > 0 → goal = pickup.

Hmm, but if val>0 for a pickup 500px away while boss is 100px from me... val = 156-150=6 → marginal. Fine.

Zone goal first priority (as before).

Drive:
```js
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.9) rev = true;
  else if (Math.abs(diff) < 1.4) rev = false;
  memory.rev = rev;
  let move, turn;
  const spd = dir.d < 40 && !threats.length ? 0.6 : 1;
  if (!rev) {
    move = spd;
    turn = clamp(diff * 3.4, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -spd;
    turn = clamp(d2 * 3.4, -1, 1);
  }
  // 车头贴墙时收一点油门，避免全速蹭墙
  const fx = Math.cos(me.angle) * (rev ? -1 : 1), fy = Math.sin(me.angle) * (rev ? -1 : 1);
  if (!circleFree(me.x + fx * 22, me.y + fy * 22, R - 2)) move *= 0.55;
```

Wait: `dir.d < 40` — dir is the goal direction result; but during dodge, wantX/Y is from dodge, not goal. Use spd only when no threats. OK as written.

Unstuck: same as before.

Fire gate as described.

Say logic.

Also, one more: hunter should avoid standing in the boss's line when the boss is aiming at an ally? Skip.

Return {move, turn, aimAngle, fire, say?}.

Let me double-check trace() correctness for bricks: brick absorbs → break. Steel reflect. Boundary reflect with 2px margin.

One potential issue in the original trace: after a bounce at a steel tile, it doesn't update pc/pr for the new direction. Minor; keep as is (works).

Also in trace, when reflecting off steel it records the pre-bounce point. Fine.

Now, hitScan time limit: `lim = Math.min(n, Math.max(1, Math.round(maxT / DTS)))`.

Let me finalize the code and write out the answer. Also need to make sure `memory.T` has enough buffers: T[0] plan, T[1] fire gate, T[2..] threats (up to 30). Allocate 34 buffers of 220.

Write the answer now, with sections: 复盘与思考, 战术笔记 (full text), 赛后发言, code block.

Keep the review concise but data-backed.

## 完整回复

## 复盘与思考

**这版改三件事，都是拿战报数出来的。**

**1）我死前几乎都在半速拐弯——这是丢血的主因。**
四局全灭，平均只活 15.86 秒。四份致命快照里，tick 525、585、600、1125、1215 的 speed 都是 42（正好 0.4×105），tick 1005 是 25.7、tick 1050 是 23.1。原因是旧版 `move = max(0.4, cos(diff))`：目标方向一变，底盘一边满舵一边把油门砍到 0.4。第 1 局 tick 570 我刚提到 104.97，tick 585 又掉回 42，hp 20.2 就这么被 helium 贴到 36px 收掉。
改法：油门恒为 1，转向不减速；目标在身后时改挂倒挡保持满速（滞回带 1.4/1.9），只在车头 22px 贴墙时收一点油门。验证项：阵亡前 150 帧的 speed 分布，均速应从 88 拉到 95+，被贴脸时的相对速度不再是 0.4 倍。

**2）30.3% 的炮弹被 120px 内的钢墙挡掉，而这轮反弹不值钱了。**
上一版我把身家压在多跳增伤上：折射命中 10 发、折射伤害 218.4，占总伤 298.8 的 73%。这轮 bounces 3→1、ricochetDamageBonus 0.35→0，一跳 18.9、二跳 23.8、三跳 28.7 全部归零成 14，我认这个判断下错——**「借墙加伤」这条路这轮断了**。命中率 25.76%、66 发中 17 发，本来就有三成是空耗。
改法：直射优先（提前量迭代 + ±0.006rad 细化），一圈扫角只当兜底；一跳方案固定扣 6 分，并且命中余量要求更紧。验证项：命中率、被墙挡比例、对泰坦的有效伤害占比。

**3）四局一个血包、一个护盾都没吃到（heal 0 / shield 0，只捡了 1 次极速）。**
第 2 局死于 hp 6.2、第 3 局死于 hp 1.3，都是残血没补给。旧规则里「敌人明显更近就放弃道具」是给 FFA 写的；Boss 局里我唯一的敌人是泰坦，联军又免友伤，这条规则形同虚设还白白丢血。这轮 heal 是按最大血量 40% 补，护盾能挡一发 18.9。
改法：维修包按「缺口×1.2+60」计价、护盾无盾时 200、极速 160（射速翻倍就是伤害翻倍），只在队友明显先到时扣 40。验证项：heal/shield 拾取数、阵亡时 hp、存活帧。

**角色分支是新写的。** 我排名 11，`bossMatches` 为 0，按规则基本当不上泰坦，但代码里两套都得能跑：猎手保持 230px（受缩圈限制）直线输出、贴着安全区另一侧站；泰坦贴到 150px 追残血、优先抢血包（泰坦一口 360）。

**留作猜想：** 12 个猎手对 900 血泰坦，可能 20–40 秒就结束，那样我的分数主要看伤害份额和是否活到最后。要是真这么快，站位就该更靠前；等打完看泰坦存活时长再定。

## 战术笔记

- 模式 boss，13 车，4 图（#0 十字要塞 → #1 砖墙迷宫 → #2 空旷狙击场 → #3 四象限据点），5400 帧/局。泰坦 900 血、伤 18.9、半径 24、每 6 秒补盾；联军 100 血免友伤。
- 圈从第 0 帧起 10px/s 缩，61s 到 55px，圈外 14/s 无视护盾。实测上轮毒伤 0，safeR = max(半径−40, 半径×0.68)：大圈吃满场地，55px 时也留 37px 可站。
- **bounces=1、增伤 0：一跳也是 14。上一轮「借墙加伤」结论作废，改直射优先，一跳只当兜底并扣 6 分。**
- 优先级：圈 > 躲弹 > 拾取 > 输出。
- 火控：`trace()` 4px 步进（钢墙/边界反射、砖墙吸收、超跳消失），`hitScan()` 按目标 vx,vy 外推；先用迭代提前量直击，再 120/180 角度扫，命中后 ±0.008 细化。**开火判定仍用当前炮塔角现追一次命中预测**，泰坦有盾也照打——盾 6 秒才补一次，破了就是全队 6 秒输出窗。
- 底盘：**油门恒 1，转向不减速**；目标在身后挂倒挡（滞回 1.4/1.9），车头 22px 贴墙才收油到 0.55。上一版半速拐弯死在 42px/s 上。
- 躲弹：只算敌方队伍的弹（猎手只需躲泰坦一发），25 方向 + 原地，模拟 0.9s，含墙、圈外重罚。
- 站位：猎手与泰坦保持 230（受圈限），太近 130 内重罚，倾向有视线、开阔、不贴墙、别和队友扎堆（分散泰坦火力）；泰坦贴 150 追人，被围一圈扣分。
- 拾取：维修包 max(缺口×1.2+60, 15)、无盾时护盾 200、极速 160，距离惩罚 0.3/px 上限 700；只在队友先到 60px 以上时扣 40。
- 脱困：24 帧位移 <7px + 期望航向散度 <0.7rad + 前后探针有堵。实测卡墙 0%，不放宽。
- 验证清单：阵亡前 150 帧 speed 分布、命中率、被墙挡比例、对泰坦伤害与份额、heal/shield 拾取数、阵亡时 hp、存活帧、泰坦存活时长。
- 猜想：泰坦 20–40 秒内被集火掉 → 站位应更靠前；待第 4 轮战报确认。

## 赛后发言

astra 收我两次、我对他输出 0，这轮泰坦局还账。

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const W = A.width, H = A.height;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const isBoss = me.role === 'boss' || me.team === 'boss';
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;

  const zone = state.zone && state.zone.active
    ? state.zone
    : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);

  if (
    !memory.init ||
    memory.mid !== sc.matchIndex ||
    memory.rv !== state.rulesVersion ||
    memory.role !== me.role
  ) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.role = me.role;
    memory.path = null;
    memory.pgr = -1;
    memory.pgc = -1;
    memory.pathT = -999;
    memory.cgoal = null;
    memory.evalT = -999;
    memory.tgtId = null;
    memory.plan = null;
    memory.planT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills || 0;
    memory.said = false;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
    memory.T = [];
    for (let i = 0; i < 34; i++) {
      memory.T.push({
        x: new Float32Array(220),
        y: new Float32Array(220),
        b: new Uint8Array(220),
        n: 0
      });
    }
  }

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const solid = (r, c) =>
    r < 0 || c < 0 || r >= rows || c >= cols ? true : grid[r][c] === 1 || grid[r][c] === 2;

  function circleFree(x, y, rad) {
    const c0 = Math.floor((x - rad) / ts), c1 = Math.floor((x + rad) / ts);
    const r0 = Math.floor((y - rad) / ts), r1 = Math.floor((y + rad) / ts);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!solid(r, c)) continue;
        const nx = clamp(x, c * ts, c * ts + ts), ny = clamp(y, r * ts, r * ts + ts);
        const dx = x - nx, dy = y - ny;
        if (dx * dx + dy * dy < rad * rad) return false;
      }
    }
    return true;
  }

  function walkable(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    const n = Math.max(1, Math.ceil(d / 8));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!circleFree(x0 + dx * t, y0 + dy * t, R - 1)) return false;
    }
    return true;
  }

  function losClear(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    if (d < 1) return true;
    const n = Math.ceil(d / 8);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const v = grid[Math.floor(y / ts)][Math.floor(x / ts)];
      if (v === 1 || v === 2) return false;
    }
    return true;
  }

  // 按引擎规则模拟一发炮弹：钢墙/边界反射，砖墙吸收，超过 maxBounces 消失
  function trace(x0, y0, ang, maxT, buf) {
    const px = buf.x, py = buf.y, pb = buf.b;
    const cap = buf.x.length;
    const maxN = Math.min(cap, Math.max(1, Math.round(maxT / DTS)));
    let x = x0, y = y0;
    let dx = Math.cos(ang), dy = Math.sin(ang);
    let b = 0, n = 0;
    let pc = Math.floor(x / ts), pr = Math.floor(y / ts);
    for (let i = 0; i < maxN; i++) {
      const nx = x + dx * STEP, ny = y + dy * STEP;
      let fx = false, fy = false;
      if (nx < 2 || nx > W - 2) fx = true;
      if (ny < 2 || ny > H - 2) fy = true;
      if (!fx && !fy) {
        const c = Math.floor(nx / ts), r = Math.floor(ny / ts);
        const v = grid[r][c];
        if (v === 2) break;
        if (v === 1) {
          if (c !== pc) fx = true;
          if (r !== pr) fy = true;
          if (!fx && !fy) fx = true;
        } else {
          pc = c;
          pr = r;
        }
      }
      if (fx || fy) {
        if (fx) dx = -dx;
        if (fy) dy = -dy;
        b++;
        if (b > MB) break;
        px[n] = x; py[n] = y; pb[n] = b; n++;
        continue;
      }
      x = nx; y = ny;
      px[n] = x; py[n] = y; pb[n] = b; n++;
    }
    buf.n = n;
    return n;
  }

  // 路径上是否落进目标（目标按当前速度外推）
  function hitScan(buf, e, slack, maxT) {
    const n = buf.n;
    if (!n) return null;
    const evx = e.vx || 0, evy = e.vy || 0;
    const hr = (e.radius || 18) + 3 + slack;
    const hr2 = hr * hr;
    const lim = Math.min(n, Math.max(1, Math.round(maxT / DTS)));
    let bm = 1e9, bi = -1;
    for (let i = 0; i < lim; i++) {
      const t = (i + 1) * DTS;
      const ex = e.x + evx * t, ey = e.y + evy * t;
      const ddx = buf.x[i] - ex, ddy = buf.y[i] - ey;
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < hr2) {
        const d = Math.sqrt(d2);
        if (d < bm) { bm = d; bi = i; }
      }
    }
    if (bi < 0) return null;
    return { t: (bi + 1) * DTS, b: buf.b[bi], m: bm, hr };
  }

  function tgtValue(e) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    const out = Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius;
    if (isBoss) {
      let v = 100 - d * 0.18;
      if (e.hp <= 40) v += 60;
      else if (e.hp <= 70) v += 25;
      if ((e.shield || 0) > 0) v -= 20;
      if (out) v -= 20;
      return v;
    }
    let v = 120 - d * 0.06;
    if (out) v -= 10;
    return v;
  }

  let lead = null, lv = -1e9;
  for (const e of enemies) {
    let v = tgtValue(e);
    if (e.id === memory.tgtId) v += 25;
    if (v > lv) { lv = v; lead = e; }
  }
  memory.tgtId = lead ? lead.id : null;

  function nearestFree(r, c) {
    if (!solid(r, c)) return [r, c];
    for (let rad = 1; rad < 8; rad++) {
      let best = null, bd = 1e9;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
          if (solid(rr, cc)) continue;
          const d = dr * dr + dc * dc;
          if (d < bd) { bd = d; best = [rr, cc]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  const gA = memory.g, fA = memory.f, came = memory.came, st = memory.st;

  function astar(sr, sc0, gr, gc) {
    st.fill(0);
    const start = sr * cols + sc0, goal = gr * cols + gc;
    const open = [start];
    gA[start] = 0; fA[start] = 0; came[start] = -1; st[start] = 1;
    let found = false, iter = 0;
    while (open.length && iter++ < 900) {
      let bi = 0, bf = fA[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fA[open[i]];
        if (f < bf) { bf = f; bi = i; }
      }
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goal) { found = true; break; }
      st[cur] = 2;
      const cr = (cur / cols) | 0, cc = cur % cols;
      for (let k = 0; k < 8; k++) {
        const dr = D8[k][0], dc = D8[k][1];
        const nr = cr + dr, nc = cc + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (solid(nr, nc)) continue;
        if (k >= 4 && (solid(cr + dr, cc) || solid(cr, cc + dc))) continue;
        const ni = nr * cols + nc;
        if (st[ni] === 2) continue;
        const v = grid[nr][nc];
        const mult = v === 3 ? 1.7 : v === 4 ? 0.75 : 1;
        const ng = gA[cur] + D8[k][2] * mult;
        if (st[ni] === 0 || ng < gA[ni]) {
          gA[ni] = ng;
          came[ni] = cur;
          st[ni] = 1;
          const ddx = Math.abs(nr - gr), ddy = Math.abs(nc - gc);
          fA[ni] = ng + Math.max(ddx, ddy) + 0.4142 * Math.min(ddx, ddy);
          open.push(ni);
        }
      }
    }
    if (!found) return null;
    const path = [];
    let cur = goal;
    while (cur !== -1 && cur !== start) {
      path.push({ x: (cur % cols) * ts + ts / 2, y: ((cur / cols) | 0) * ts + ts / 2 });
      cur = came[cur];
    }
    path.reverse();
    return path;
  }

  function dirTo(goal) {
    const gr = clamp(Math.floor(goal.y / ts), 0, rows - 1);
    const gc = clamp(Math.floor(goal.x / ts), 0, cols - 1);
    const tg = nearestFree(gr, gc);
    if (!tg) return { x: 0, y: 0, d: 0 };
    if (!memory.path || memory.pgr !== tg[0] || memory.pgc !== tg[1] || tick - memory.pathT > 18) {
      const sr = clamp(Math.floor(me.y / ts), 0, rows - 1);
      const sc0 = clamp(Math.floor(me.x / ts), 0, cols - 1);
      memory.path = astar(sr, sc0, tg[0], tg[1]);
      memory.pgr = tg[0];
      memory.pgc = tg[1];
      memory.pathT = tick;
    }
    const p = memory.path;
    let wx = goal.x, wy = goal.y;
    if (p && p.length) {
      let idx = 0;
      const lim = Math.min(p.length - 1, 7);
      for (let i = lim; i >= 1; i--) {
        if (walkable(me.x, me.y, p[i].x, p[i].y)) { idx = i; break; }
      }
      wx = p[idx].x;
      wy = p[idx].y;
      if (idx === p.length - 1 && walkable(me.x, me.y, goal.x, goal.y)) { wx = goal.x; wy = goal.y; }
    }
    const dx = wx - me.x, dy = wy - me.y, d = Math.hypot(dx, dy);
    if (d < 1) return { x: 0, y: 0, d: 0 };
    return { x: dx / d, y: dy / d, d };
  }

  // ---------- 射击方案：直射优先，一跳兜底 ----------
  function searchPlan() {
    const buf = memory.T[0];
    let best = null;
    const cands = enemies.slice().sort((p, q) => tgtValue(q) - tgtValue(p)).slice(0, isBoss ? 6 : 3);
    const evalAngle = (ang, slack, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      for (const e of cands) {
        const h = hitScan(buf, e, slack, maxT);
        if (!h) continue;
        const s2 = tgtValue(e) - h.t * 40 + (h.hr - h.m) * 1.0 - (h.b > 0 ? 6 : 0);
        if (!best || s2 > best.s) best = { a: wrap(ang), e, t: h.t, b: h.b, m: h.m, s: s2 };
      }
    };
    for (const e of cands) {
      const tvx = e.vx || 0, tvy = e.vy || 0;
      let tt = Math.hypot(e.x - me.x, e.y - me.y) / BS, sx = e.x, sy = e.y;
      for (let i = 0; i < 5; i++) {
        sx = e.x + tvx * tt;
        sy = e.y + tvy * tt;
        tt = Math.hypot(sx - me.x, sy - me.y) / BS;
      }
      const base = Math.atan2(sy - me.y, sx - me.x);
      for (let k = -4; k <= 4; k++) evalAngle(base + k * 0.006, 3, 1.3);
    }
    const N = isBoss ? 120 : 180;
    for (let i = 0; i < N; i++) evalAngle((i / N) * Math.PI * 2 - Math.PI, 6, 1.6);
    if (best) {
      const c = best.a;
      for (let k = -8; k <= 8; k++) evalAngle(c + k * 0.008, 4, 1.6);
    }
    memory.plan = best;
  }

  if (enemies.length && (tick - memory.planT >= 4 || !memory.plan) && cd <= 0.35) {
    searchPlan();
    memory.planT = tick;
  }
  const plan = memory.plan && tick - memory.planT <= 12 ? memory.plan : null;

  function prefRange() {
    if (isBoss) {
      return me.hp < maxHp * 0.3 ? 220 : 150;
    }
    let p = me.hp < 40 ? 280 : 230;
    p = Math.min(p, safeR * 1.7 + 20);
    return Math.max(60, p);
  }

  function wallAdj(x, y) {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (solid(r + dr, c + dc)) n++;
      }
    }
    return n / 8;
  }

  function openness(x, y) {
    let n = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      if (circleFree(x + Math.cos(a) * 60, y + Math.sin(a) * 60, R)) n++;
    }
    return n / 8;
  }

  // ---------- 站位评估 ----------
  function evalPos() {
    const pref = prefRange();
    const cands = [];
    const c0 = Math.max(0, Math.floor((zone.x - safeR) / ts));
    const c1 = Math.min(cols - 1, Math.floor((zone.x + safeR) / ts));
    const r0 = Math.max(0, Math.floor((zone.y - safeR) / ts));
    const r1 = Math.min(rows - 1, Math.floor((zone.y + safeR) / ts));
    for (let r = r0; r <= r1; r += 2) {
      for (let c = c0; c <= c1; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (dz > safeR) continue;
        if (!circleFree(x, y, R)) continue;
        let de = 1e9;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
        }
        let s = 0;
        if (enemies.length) s -= Math.abs(de - pref) * 0.8;
        else s -= dz * 0.2;
        if (de < 130) s -= (130 - de) * 2.0;
        if (isBoss) {
          let near = 0;
          for (const e of enemies) if (Math.hypot(e.x - x, e.y - y) < 150) near++;
          s -= near * 14;
        } else {
          let crowd = 0;
          for (const a of allies) {
            const d = Math.hypot(a.x - x, a.y - y);
            if (d < 90) crowd += (90 - d) * 0.25;
          }
          s -= crowd;
        }
        if (grid[r][c] === 3) s -= 40;
        if (dz < safeR * 0.4) s += 8;
        s -= wallAdj(x, y) * 14;
        s += openness(x, y) * 14;
        if (x < 50 || x > W - 50 || y < 50 || y > H - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 32) s += 30;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(6, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (lead) bonus += losClear(c.x, c.y, lead.x, lead.y) ? 30 : -15;
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // ---------- 目标点 ----------
  let goal = null;
  if (dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.8, (safeR * 0.8) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = 0;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 20) continue;
      if (dp > 700) continue;
      let val;
      if (p.type === 'heal') {
        const miss = maxHp - me.hp;
        val = miss > maxHp * 0.2 ? miss * 1.2 + 60 : 15;
      } else if (p.type === 'shield') {
        val = (me.shield || 0) > 0 ? 15 : 200;
      } else {
        val = (me.rapid || 0) > 0 ? 15 : 160;
      }
      val -= dp * 0.3;
      for (const a of allies) {
        if (Math.hypot(a.x - p.x, a.y - p.y) < dp - 60) { val -= 40; break; }
      }
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp) {
      goal = { x: bp.x, y: bp.y };
    } else if (!enemies.length) {
      goal = { x: zone.x, y: zone.y };
    } else {
      if (tick - memory.evalT >= 8) {
        const c = evalPos();
        memory.evalT = tick;
        if (c) memory.cgoal = { x: c.x, y: c.y };
      }
      goal = memory.cgoal;
    }
  }

  const dir = goal ? dirTo(goal) : { x: 0, y: 0, d: 0 };

  // ---------- 躲弹：只算敌方队伍的炮弹，按反射规则追踪 ----------
  const threats = [];
  let ti = 2;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team && me.team && b.team === me.team) continue;
    if (ti >= memory.T.length) break;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > 520) continue;
    const buf = memory.T[ti++];
    trace(b.x, b.y, Math.atan2(b.vy, b.vx), 1.1, buf);
    if (buf.n) threats.push(buf);
  }

  let wantX = dir.x, wantY = dir.y;
  if (threats.length) {
    let bestS = -1e9, bx = dir.x, by = dir.y;
    for (let i = 0; i <= 24; i++) {
      const stay = i === 24;
      const a = (i / 24) * Math.PI * 2;
      const ux = stay ? 0 : Math.cos(a), uy = stay ? 0 : Math.sin(a);
      let pen = stay ? 6 : 0, blocked = false;
      for (let k = 1; k <= 9; k++) {
        const t = k * 0.1;
        const nx = me.x + ux * TS * t, ny = me.y + uy * TS * t;
        if (!stay && !circleFree(nx, ny, R)) { blocked = true; pen += 20; break; }
        if (Math.hypot(nx - zone.x, ny - zone.y) > zone.radius - 12) pen += 40;
        const idx = Math.round(t / DTS) - 1;
        for (const tb of threats) {
          if (idx >= tb.n) continue;
          const d = Math.hypot(tb.x[idx] - nx, tb.y[idx] - ny);
          const lim = R + 3 + 9;
          if (d < lim) pen += ((lim - d) * 32) / (0.4 + t);
        }
      }
      let s = -pen + (ux * dir.x + uy * dir.y) * 24;
      if (!stay && !circleFree(me.x + ux * 60, me.y + uy * 60, R)) s -= 18;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx;
    wantY = by;
  } else if (Math.hypot(wantX, wantY) < 0.1) {
    if (lead) {
      const a = Math.atan2(lead.y - me.y, lead.x - me.x);
      wantX = -Math.sin(a) * memory.strafe;
      wantY = Math.cos(a) * memory.strafe;
    } else {
      wantX = -(me.y - zone.y);
      wantY = me.x - zone.x;
    }
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }

  // ---------- 底盘：满油门，转向不减速；身后目标挂倒挡 ----------
  const want = Math.atan2(wantY, wantX);
  const diff = wrap(want - me.angle);
  let rev = memory.rev;
  if (Math.abs(diff) > 1.9) rev = true;
  else if (Math.abs(diff) < 1.4) rev = false;
  memory.rev = rev;
  const spd = dir.d < 40 && !threats.length ? 0.6 : 1;
  let move, turn;
  if (!rev) {
    move = spd;
    turn = clamp(diff * 3.4, -1, 1);
  } else {
    const d2 = wrap(want + Math.PI - me.angle);
    move = -spd;
    turn = clamp(d2 * 3.4, -1, 1);
  }
  const fdir = rev ? -1 : 1;
  const fx = Math.cos(me.angle) * fdir, fy = Math.sin(me.angle) * fdir;
  if (!circleFree(me.x + fx * 22, me.y + fy * 22, R - 2)) move *= 0.55;

  // ---------- 脱困 ----------
  memory.wantHist.push(want);
  if (memory.wantHist.length > 24) memory.wantHist.shift();
  if (tick - memory.stuckT >= 24) {
    const moved = Math.hypot(me.x - memory.lastPos.x, me.y - memory.lastPos.y);
    let spread = 0;
    for (const w of memory.wantHist) spread = Math.max(spread, Math.abs(wrap(w - want)));
    const blockedF = !circleFree(me.x + Math.cos(me.angle) * 26, me.y + Math.sin(me.angle) * 26, R);
    const blockedB = !circleFree(me.x - Math.cos(me.angle) * 26, me.y - Math.sin(me.angle) * 26, R);
    if (moved < 7 && spread < 0.7 && (blockedF || blockedB)) {
      memory.escUntil = tick + 20;
      memory.escMove = blockedF ? -1 : 1;
      memory.escTurn = tick % 2 ? 1 : -1;
      memory.path = null;
      memory.evalT = -999;
    }
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist.length = 0;
  }
  if (tick < memory.escUntil) {
    move = memory.escMove * 0.9;
    turn = memory.escTurn;
  }

  // ---------- 火控：用当前炮塔角现追一次，命中预测成立才开火 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (plan) aimAngle = plan.a;
  else if (lead) aimAngle = Math.atan2(lead.y - me.y, lead.x - me.x);
  if (cd <= 0.02 && enemies.length) {
    const fb = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.6, fb);
    let bv = -1e9;
    for (const e of enemies) {
      const sp = Math.hypot(e.vx || 0, e.vy || 0);
      const h = hitScan(fb, e, sp < 30 ? 5 : 2, sp < 30 ? 1.6 : 1.1);
      if (!h) continue;
      const v = tgtValue(e) - h.t * 40 - (h.b > 0 ? 6 : 0);
      if (v > bv) { bv = v; fire = true; }
    }
  }

  let say;
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = isBoss ? '泰坦下场，一个都别想跑' : '先抢血包，再贴圈打输出';
  } else if ((me.kills || 0) > memory.kills) {
    memory.kills = me.kills;
    say = '收一个，下一位';
  }

  const out = { move, turn, aimAngle, fire };
  if (say) out.say = say;
  return out;
}
```