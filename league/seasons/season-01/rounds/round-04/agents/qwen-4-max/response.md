## RAW COT 原始思考链

Let me analyze the situation and produce a controller for squad2 (6v6, KOTH hill).

Key changes from boss mode to squad2:
- Hill at center, radius 92, shifts every 18s, teamScores, target 100, 10 pts/sec exclusive.
- No shrinking, no zone damage.
- Friendly fire off.
- Need hill occupation as primary objective: team needs 100 points = 10 seconds of exclusive control... wait, 10 pts/sec, target 100 → 10 seconds of exclusive control total wins. That's very fast! Actually hill shifts every 18 sec (1080 frames). 5400 frames = 90 sec. So exclusive occupancy 10 seconds total wins the match. That's huge — occupying the hill is overwhelmingly the highest-value action.

Wait — teamScores accumulate 10/sec while sole team in circle. So 10 cumulative seconds of uncontested control = win. With contested (both teams in circle) scoring stops. So the strategy: get bodies into the hill fast and keep them there, kill enemies who enter.

Personal contribution: hill.scores[botId], each 25 points = +1 point, proportional. Shared among allies in circle. So if I'm alone in circle, I get all 10/sec → 25 points = 2.5 sec... Actually per 25 hill points +1 score, proportionally. So being in the circle earning hill points is very lucrative: 10 pts/sec shared. If alone, 10/sec → 0.4 raw points/sec. Over 90 sec that'd be 36 points. Compare damage: 100 damage = 1 point. So hill occupation dominates scoring massively.

So the controller must prioritize: get into hill circle, stay in it, and shoot enemies. Being inside the hill radius 92 with radius 18 tank — plenty of room for 6 tanks.

Strategy: 
1. Move to hill center-ish, stay within radius (say within 0.6*R to be safe from being pushed out).
2. When contested, kill enemies inside/near the hill to break contest.
3. Keep firing at nearest enemies with good LOS; prefer enemies inside hill (contest breakers) and low HP.
4. Heal pickups when hurt, but only if hill is not about to be lost / or if hp critical. Actually heal restores 40% — valuable. Heal at (560,360) which is arena center (1120/2=560, 720/2=360). Hill initially at center! So heal pack is inside hill at start. 

Pickups at frame 0: heal (560,360) center, shield (220,360) west, rapid (900,360) east. Our team red spawns... east or west half mirrored, swapping each match. So I should pick up whichever is on my side early, but hill priority first. Actually shield at 220,360 and rapid at 900,360 are 340px from center — a detour of ~3.2s each way. Given 10 sec of control wins, going for pickups is costly. But shield blocks one shot — valuable in the hill brawl. Hmm. Let me think: the hill wins fast. Best is to rush hill and hold. Pick up heal only if it's inside/near hill and I'm hurt. Take shield/rapid only if within ~150px of my path to hill or if hill is far/contested-stalled.

Actually, careful: if both teams pile into hill, it's contested → no scoring, and it becomes a brawl. Then killing enemies matters. With 6v6 in a 92-radius circle, everyone shoots everyone. Damage 14, cooldown 0.82 → ~17 dps per tank. 100 hp dies in ~6 sec of focused fire. Fights resolve fast.

Key: staying in the hill while fighting. If my team clears enemies out of the circle, we score. Even 1 enemy alive in circle blocks scoring. So target selection should heavily prioritize enemies inside hill radius.

Also: if my hp is low, leaving the hill removes my contribution but I still keep team control if allies inside. Retreat to heal only when hp < ~35 and heal available nearby, else stay and fight (dying is fine, no respawn though). Death removes me permanently — no respawn mentioned. So survival matters for continued hill presence. But raw points from hill are big.

Let me reason about the scoring more concretely: win gives +5 and survival +1, plus hill contribution points. A match won at 10 sec of control gives team total hill score 100 → distributed among whoever was in circle. If I'm in circle half the time alone...个人贡献 could be 30-50 → 1.2-2 raw points. Hmm, that's actually modest compared to damage (1771 damage = 17.7 points last round). Wait: 每造成 100 点有效伤害 +1 分. So 1000 damage = 10 points. Hill 25 points = 1 point. Team hill score 100 total → at most 4 points split among the team. So hill points are worth much less individually than damage!

Let me recompute: kill +3, damage 100 → +1, hill 25 → +1, win +5, survive +1.

So damage is the dominant raw-score source. Last round I had 1771 damage → 17.7 + 8 kills*3=24... wait boss mode different. Anyway.

In squad2: dealing damage is king for personal score. But winning gives +5 and requires either wiping the enemy team or reaching 100 hill points. Hill control is the reliable win condition (10 seconds cumulative exclusive). Wiping 6 enemies is hard.

So: hill control wins matches (+5, +1 survive), damage farming gives raw points. Both matter. Optimal: sit in hill (contributes to win + some hill points) and shoot enemies constantly (damage). Since vision is full map and bullets have 5 sec life at 360 px/s = 1800px range, I can shoot across the map. Enemies coming to contest the hill will come to me — great for damage farming from a defensive position.

But standing still in the hill makes me an easy target. Need to dodge bullets while staying within hill. The hill radius 92 gives a decent area to strafe within (diameter 184). Tank radius 18. So orbit within hill at radius ~50-65, dodging.

Also important: contested stops scoring, so killing/knocking enemies out is key. Enemies won't leave voluntarily though; must kill them.

Plan for controller:
- Mode-aware: if state.mode is squad2/squad4 and hill.active → hill-centric behavior.
- Goal position: inside hill, at radius ~0.55*R from center, on the side away from the biggest threat, but keep LOS to enemies for shooting.
- If no enemies near and hill uncontested and I'm not inside → move to hill immediately (path).
- Pre-shift: hill.nextShiftTick known. 5 sec before shift, we don't know new location. Captain says "换点前5秒Qwen先卡新圈口" but new hill position unknown until it shifts. Likely new hill is random location. So just be ready to path immediately when hill.x/y changes. Detect change → reset field/goal.
- Combat: prioritize enemies inside hill (contest), then low hp, then close, then LOS.
- Fire with prediction, LOS check, bounce shots when no direct LOS (bounces=1).
- Dodge: perpendicular committed dodge but constrained to stay inside hill.
- Pickups: heal when hp<60% and heal within reasonable distance; prefer pickups inside hill. Shield/rapid if close (<200) or on route.
- Anti-stuck: net displacement check.
- Radio: captain's codes 1集火 2轮换 3转点 4让包 5顶圈. Use say with these codes plus short text ≤24 chars. Also read allies' say for focus target? Allies say "1集火" — could parse but we don't have target id. Keep simple: broadcast own状态 with codes.

Let me also handle: teammate collision separation (constants separation 0.56) — avoid clumping with allies inside hill; spread within circle so we don't block each other. Add mild repulsion from allies within 45px.

Also friendly bullets pass through? Friendly fire off means bullets don't damage teammates, but do they block? Probably pass through or absorbed — unclear. Avoid firing lines blocked by allies? Not needed; likely they just don't damage. I'll not worry.

Important detail: my own bullets can't hurt me. Enemy bullets bounce once.

Now, the hill may be located in a wall region? Probably placed in open area. Need nearestOpen handling.

Let me think about positioning inside hill more carefully. Enemies approach from their half. If I sit at hill center, I'm exposed to all. Better: position at hill edge on my team's side (toward my spawn / away from enemy mass), at radius ~0.7R, so enemies entering the circle are at distance ~100-180 → good hit rate at close range. Close range = high hit rate. Last round avg engagement 255px, hit rate 26.9%. Astra hit 59% at 159px. So closer = better. Hill brawl naturally puts enemies at 100-200px. 

But standing at 100px from an enemy with 14 dmg... they also hit me. Trade-off. With 6 allies focusing, we win trades. And hill points require presence.

I'll set desired distance to nearest threat ~ 170-220 while remaining inside hill. If hill radius 92 and enemy inside hill too, distance can be < 184. Fine.

Let me define position scoring:
- Hard constraint: inside hill at radius <= R - 22 (so tank fully inside; actually 车心入圈 only needs center inside, so R-6 is enough, but keep margin for dodge/push). Use R - 14.
- Prefer distance from hill center around 0.45R–0.75R.
- Prefer positions with LOS to primary target and distance near standWant (~190).
- Penalize exposure: number of enemies with LOS weighted by their turret alignment and distance.
- Penalize bullet risk.
- Prefer cover adjacency slightly.
- Penalize mud.
- Reward being on opposite side of hill from enemy centroid (use hill as shield? no walls inside hill typically).

When contested and enemies inside hill, we want to focus them. When no enemy in hill and we're scoring, we can hold position and snipe approaching enemies (they come to us). Good.

When hill is far and I'm hurt: still go, unless heal is right there.

Retreat logic: hp <= 30 and heal pickup exists within 400 → go get it, but if team is close to winning (teamScores >= 80) stay in hill to close it out. Also if enemies inside hill == 0 and allies inside >= 1, leaving is safe for scoring.

Let me write clean code, mode-generic but tuned for squad2, keeping boss fallback minimal (mode won't be boss next round; but keep generic handling to avoid breaking). Actually simpler: write for hill modes and generic FFA fallback. Keep code manageable.

Performance: 16ms limit, previous avg 0.19ms max 3.84ms. Fine.

Let me now write the controller.

Structure:

```js
function think(state, memory) {
  const me = state.self; if (!me) return {move:0,turn:0,fire:false};
  ...
}
```

Key modules:
1. init/reset on rulesVersion|mapIndex|matchIndex change; also detect hill move.
2. grid helpers, LOS, nearestOpen.
3. enemy history & velocity, hit tracking.
4. threat/bullet dodge.
5. target selection with hill-contest priority.
6. goal selection: hill hold position (sampled candidates inside hill), pickup, heal retreat.
7. cost field dijkstra for pathing to goal.
8. drive with heading smoothing, anti-stuck.
9. aim: predictive direct, bounce off steel/walls, brick breaking.
10. radio.

Let me write it carefully.

Target scoring for squad2:
```
inHill = hill.active && dist(e, hill) < hill.radius + e.radius*0.3
s = 100 - d*0.05
if (inHill) s += 90            // contest breaker
if (e.hp <= dmg) s += 130 (kill)
else if (e.hp <= 2*dmg) s += 55
s += (maxHp - e.hp)*0.35
s += los ? 45 : -30
s -= shield ? 35 : 0
s += alignment bonus when ready
s -= err*20
focus bonus for continuity
// allies focus: if ally turret aimed at e or ally say '1' ... skip
```
Also prefer enemies that are shooting at me (threat) slightly, and enemies with low hp to secure kills.

Additionally, "集火" — coordinate with allies: bonus if an ally is already targeting/aiming at that enemy (turretAngle pointing at e within 0.2 rad and ally has LOS). That implements captain's focus-fire order concretely. Nice, cheap: for each enemy count allies whose turret angle points at them within 0.25 rad and distance < 500. Add s += 18*count (cap 2). This creates natural focus fire.

Standoff distance: want ~185, min ~120. If primary inside hill and I'm inside hill, distances limited anyway.

Hill hold: if hill.active:
 - if I'm outside hill: goal = point inside hill nearest to me (entry point) — actually best to path to a hold spot; use candidate sampling inside hill.
 - compute hold candidates: ring at 0.5R and 0.75R around hill center, 12 angles, plus center, plus current pos.
 - score with scorePos which includes hill constraint.

If hill not active (other modes) fallback to zone/combat logic.

Contest handling: if hill.contested and my hp low, still stay (leaving doesn't help since contested anyway... actually leaving reduces our firepower). Stay unless heal nearby & hp<35.

Score gain awareness: if hill.ownerTeam === my team and not contested, we're scoring — staying alive inside is doubly good; avoid risky pickups.

Pre-shift: hill.nextShiftTick - tick < 90 (1.5s): don't chase far pickups; stay near hill center so transit to new hill is short. Actually new hill location unknown; being at center of arena is best hedge. Hill center is fine.

Now pickups:
- heal: if hp < 0.65*maxHp and (dist < 380) → value high if hp low. If hp < 0.35 → very high, allow 500.
- shield: if no shield and dist < 230 and (path to hill passes near it or hill contested) → moderate.
- rapid: if dist < 230 and hp > 0.5 → moderate. Rapid halves cooldown 8s → double damage output, quite valuable for damage score. Allow up to 300 if hill is uncontested-owned by us... hmm, leaving hill loses scoring. Only take if within 160 of me or inside hill.

Simplify: pickups inside hill → always take if useful (heal when hp<0.85, shield if none, rapid if none). Outside hill → only if hp<0.4 for heal within 420, or dist<150 for shield/rapid.

But careful: at tick 0, heal is at center = hill center. So we grab it while entering. hp full at start so heal skipped (hp<0.85 false). Good — don't waste; heal at full hp is wasted, and pickup consumed. Right, avoid taking heal at full HP so it stays for later. Good.

Shield at 220,360 / rapid at 900,360: 340 from center. Our spawn is east or west half. If spawn near x=900 side, rapid is on the way. dist from spawn maybe ~100-200. Taking it costs ~1-2s. Given the win condition needs 10s of control and match is 90s, a 2s detour is acceptable if it doubles my fire rate for 8s. I'll allow rapid/shield if dist < 200 and tick < 600 and hill not yet owned by us... Let me just allow dist<210 with value scaled, and require that taking it doesn't leave hill empty of my team? Too complex. Keep: allow if dist < 190 and (allies inside hill >= 2 or hill distance from me > 250).

Hmm, simpler: early game (tick < 420) allow side pickups within 220 if I'm not yet in hill and they're roughly toward hill. Let me implement "detour cost" = extra path distance vs direct hill distance; take if extra < 130 and value high.

I'll compute: dToP + dPToHill - dToHill < 120 → on the way. That's clean and cheap.

Now let's handle drive/aim mostly reuse from previous version which had 0.35% stuck — good. Keep the heading low-pass and net-displacement check. The main fix this round: hill presence + focus fire + shorter engagement distance.

One thing from death snapshots: lots of move=±1 flip-flopping with turn=±1 in place (e.g., match 3 & 4 & 8: position oscillates around same point, hp drops). The heading smoothing hk=0.28 helps but sign flipping every 26 frames still causes net-zero. In hill mode I'll keep goal stable (hold spot) and strafe smoothly, with sign commit 30 frames.

Also add: when inside hill and no urgent dodge, prefer tangential orbit (continuous circling) rather than reversing. Orbit direction flips only every ~90 frames or when blocked. That keeps net displacement healthy and makes me harder to hit.

Let me implement drive: if goal is hill hold and I'm within hill and dist to goal < 40 → orbit mode: desired direction = tangent around hill center at current radius, plus radial correction to keep radius ~0.6R. This gives smooth circular motion — excellent for dodging and staying in circle. 

Radial correction: r = dist to hill center; want r ≈ 0.6R; radial error → add component. Combined with tangent → spiral to desired ring. Good.

But also want to face/approach enemies for better shots — turret is independent (aimAngle world angle, turret turns 6.5 rad/s, fast). So chassis can orbit freely while turret tracks. 

However position scoring for exposure still useful: choose orbit direction away from threats. Let's do: orbit sign chosen by evaluating both tangent directions with scorePos at +70px lookahead; pick better; commit for 45 frames.

That's simpler and cheaper than full candidate sampling every frame. But I also need candidate sampling when entering hill or when the hold ring is blocked by walls (hill may overlap walls in 砖墙迷宫). Use scorePos-based candidate selection every ~10 frames to pick hold spot; then drive toward it; when close, orbit.

Hmm, mixing orbit and goal could conflict. Let me simplify:

- Compute holdGoal via candidates inside hill (scored) every 12 frames or when invalid.
- Drive toward holdGoal via path.
- If dist to holdGoal < 35 → orbit tangent (with radial keep) instead of stopping, unless dodging.

Actually if holdGoal is a good spot, sitting near it and orbiting locally around it might drift out of hill. Better orbit around hill center constrained to ring. Let me make holdGoal always on ring 0.62R (or nearest open valid). Then when within 40 of holdGoal, orbit around hill center with radius correction toward 0.62R, direction = sign that moves along ring; re-evaluate direction every 40 frames using scorePos lookahead. This keeps me on the ring, moving, inside hill. 

If walls block the ring, orbit direction check uses blockedDir → flip.

Good.

Now let me write scorePos for hill mode:

```
function scorePos(x,y) {
  bounds, open, not squeezed
  if hillActive: hd = dist to hill; if hd > hillR - 12 → -1e9 (hard)
  mud penalty, boost bonus
  dist from me penalty *0.05
  LOS from me penalty if blocked (path handled by field anyway)
  for each watch enemy:
     d
     if d < standMin: penalty (standMin-d)*1.0
     if d < r+r+10: -120
     if primary: -abs(d-standWant)*0.09 ; canShoot bonus
     exposure if LOS: weight by turret off & closeness
  bulletRisk
  cover bonus small
  hill ring preference: -abs(hd - ringR)*0.06
  ally separation: for allies within 46 → -18 each
}
```

Note: with hard hill constraint, when enemies are inside hill too, standMin can't always be satisfied; penalties are soft so fine.

When I'm outside hill and need to enter, candidates inside hill may all be far; the cost field paths there. Good.

Also when hp critical and heal available outside hill → goal = heal (override hill constraint). Need scorePos not used then; goalValid must allow outside-hill goals for pickup kind. I'll make goalValid only check open tile & bounds.

Let me now write the final code.

Also radio: use codes. e.g. when contested and I'm in hill: say '1集火圈内' ; when hp<40 leaving for heal: '4让包，我去补' ; when hill shifts: '3转点' ; when I'm holding alone: '5顶圈，来援'. Limit 24 chars (Chinese chars count as chars presumably). Keep ≤ 12 chars to be safe.

Also final telemetry say: '弹X中Y点Z' with hill personal score. Useful for my own review. Keep.

Read allies' say: if an ally says containing '1' focus... not enough info. Skip, but implement focus-fire via turret alignment which is real signal.

Let me write code now.

Also handle me.role boss fallback: if mode boss, keep old-ish behavior? The next round is squad2 only. I'll include a light generic path: if no hill, use zone/combat logic similar to before. To keep code shorter, I'll implement combat goal fallback (ring around primary) which works for FFA too. Boss-specific tuning dropped — acceptable since mode is squad2. But rules may change mid-round? rulesVersion check handles params. I'll keep a minimal boss branch for standoff (if iAmBoss → standWant 300). Cheap.

Let me write.

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };
  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols*rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick||0, dt = state.dt||C.dt||1/60;
  const TAU = Math.PI*2;
  const nowMs = ...; const deadline = nowMs()+11;
  ...
}
```

Hill object: `const hill = state.hill || {active:false}`. hillActive = !!hill.active && hill.radius>0.

teamScores: hill.teamScores && hill.teamScores[me.team].

Detect hill relocation: memory.hillX/hillY differ by > 4 → reset goal/field, say '3转点'.

Let me write out everything concretely now, being careful with correctness.

Enemy filter: enemies list already excludes teammates presumably (enemies = 视野内存活敌人). Still filter team.

Allies: state.allies.

Focus fire count: for each enemy, count allies a with |norm(atan2(e.y-a.y,e.x-a.x) - a.turretAngle)| < 0.22 and dist < 520. O(6*6)=36 cheap.

Also add "ally nearest target" — no.

Threat foes computation with LOS: 6 enemies * los ~ fine.

watch = top 5 threats + primary.

Bullet dodge: reuse bulletClosest with bounce simulation. Keep but reduce steps to 48.

Now the hill ring orbit. Implementation in drive section:

```
let orbit = false;
if (hillActive && kind==='hill' && dGoal < 42 && !dodgeVec) {
  const hd = dist(me, hill);
  const rx=(me.x-hill.x)/hd, ry=(me.y-hill.y)/hd;
  let tx=-ry*memory.orbitSign, ty=rx*memory.orbitSign;
  const radial = (ringR - hd) * 0.02;  // positive → move outward
  dx = tx + rx*clamp(radial,-0.8,0.8); dy = ty + ry*clamp(...);
  // check ahead
  if (blockedDir(atan2(dy,dx), 34)) { memory.orbitSign *= -1; recompute }
  orbit = true;
}
```
Re-evaluate orbitSign every 50 frames by comparing scorePos at me+dir*70 for both signs.

ringR = clamp(hill.radius*0.62, 26, hill.radius-20). For R=92 → 57.

Hmm but if enemies are inside hill at distance <100, orbiting at 57 from center may bring me close to them. standMin penalty handles via sign choice. OK.

Also if primary is far (>400) and hill uncontested, sitting in hill is right; we snipe. Fine.

Edge case: hill center inside a wall cluster (砖墙迷宫). nearestOpen handles goal; ring candidates filtered by open. If no valid ring candidate (all walls), fall back to nearestOpen(hill.x,hill.y) and any open tile within hill. I'll add fallback candidates: scan tiles whose center is within hill radius, pick best scored. That's ≤ ~20 tiles. Do it when ring sampling yields nothing.

Let me include a general candidate generator for hill:
- 16 ring points at ringR
- 8 ring points at 0.3R
- 8 ring points at 0.85R
- center
- tile centers inside hill (only if few found)
- current position if inside hill

Now writing final code. I'll be thorough but keep it ~450 lines.

Let me draft the full code.

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;
  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const hill = state.hill || null;
  const hillOn = !!(hill && hill.active && hill.radius > 0);
  const hx0 = hillOn ? hill.x : W / 2, hy0 = hillOn ? hill.y : HH / 2;
  const hR = hillOn ? hill.radius : 0;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) { ...init... }
  if (hillOn && (Math.abs(memory.hx - hx0) > 3 || Math.abs(memory.hy - hy0) > 3)) {
    memory.hx = hx0; memory.hy = hy0;
    memory.goal = null; memory.goalUntil = -1; memory.field = null; memory.fieldTick = -999;
    memory.shiftSay = tick;
  }
```
careful: memory.hx init null → first frame triggers reset, fine.

Continue with grid helpers etc.

I'll write it all out now in the answer. Let me make sure variables used are defined.

Also stats: fired/hits/hillSec tracking for say.

Let me handle `memory.pending` hit detection same as before.

Time to write the response: 复盘与思考, 战术笔记, 赛后发言, code.

复盘要点（用实测数）：
- 上轮 417 发 112 中，26.86%；平均交战 255px；Astra 159px 命中 59.36%，我 255px 26.86% → 距离是命中率的主因。
- 10 次阵亡中 8 次是炮弹，1 次毒圈（174.2 血），致命快照里 move 在 ±1 间反复、位置在 20px 内来回（第 4 局 3000–3124 帧 x 486→508，净位移 22px，吃了 3 发）。
- 占点 0 秒 0 分。本轮 squad2 hill 独占 10 分/秒、100 分即胜 → 累计独占 10 秒就赢；contested 停分。
- 个人分主要靠伤害（100 伤害 1 分）+ 击杀 3 分；据点 25 分 1 分。所以站圈里打，既拿胜场 +5 又刷伤害。
- 改动：目标函数硬约束在圈内（车心 ≤ R-12），环半径 0.62R≈57 绕圈机动，不再前后抵消；目标选择给圈内敌人 +90 权重（破争夺），队友炮口指向的敌人 +18/人（集火）；交战距离压到 185；血包只在 hp<65% 且顺路/圈内才拿。
- 验证指标：hillSec>0、hill 个人分、命中率能否从 26.86% 提到 35%+、卡墙保持 <1%、平均存活。

Notes.md 全文要写。

赛后发言一两句，24 字内 say。

Now write code fully and carefully.

Let me write the aiming section: same as before but allow direct fire range 620 (bullet life 5s*360=1800, so range not an issue; but accuracy drops). Fire when residual < allow. Also don't fire if a teammate is in the line? friendly fire off, bullets likely pass through teammates (no damage). Might still be blocked? Unknown; ignore.

One more: don't waste shots at shielded enemies (shield blocks 1 shot) — actually shooting removes their shield, which is useful for team. Reduce priority but still fire if nothing better. Keep s -= 25.

Brick breaking: useful in 砖墙迷宫 to open lanes toward hill. Keep the brick logic when no LOS and target important, fire at brick with dur<=1... Actually breaking bricks (3 hp) opens lanes; worth a few shots when blocked and no bounce solution and target inside hill. I'll allow firing at brick if durability <= 2 and no other option and ready and cooldown idle > some. Keep simple: existing logic dur<=1 plus allow dur<=3 when target in hill and no direct/bounce. Fine — but that wastes damage score. Only when idle (no shootable target) — it's a lane investment. I'll allow when primary is in hill and blocked, limited to when memory.brickShots < 12 per match. Eh, keep it modest: allow when dur<=1 as before, plus when no primary at all and a brick adjacent to hill blocks entry... skip. Keep dur<=1.

Actually for entering hill in maze, path field treats brick as impassable — could make hill unreachable if surrounded by bricks. Add: if goal unreachable (field[myI] not finite) → target nearest brick on the line to goal and shoot it. Let me add a simple fallback: if !isFinite(field[myI]) or path fails, aim at nearest brick along straight line to hill and fire to break it. Implement `brickBreakAim()` scanning along ray to goal for first brick, fire when aligned. This prevents permanent stuck-in-maze. Good, cheap.

Also cost field: make brick passable with high cost (e.g., 6) instead of Infinity when hill unreachable? Simpler: build base with brick cost = 8 (passable in planning) but drive blocked by brick → we'd ram it. Better keep Infinity and use brick-break fallback. I'll do: if field[myI] is Infinity → set memory.needBreak = true and aim/fire at first brick toward goal; drive toward it slowly.

Let me implement: in pathWaypoint, if myI invalid/unreachable, return direction toward goal straight; drive will hit brick and stuck detector triggers; aiming module handles breaking. Add explicit: if unreachable, find first brick on ray me→goal within 400, set breakTarget; move toward it until within 60, then stop and shoot.

I'll add a `breakPt` computed when `!isFinite(field[myI])` or when goal is hill and no path. Then in aim section, if breakPt and no direct shot available → aim at breakPt, fire when aligned & ready.

OK. Writing now.

For drive when breakPt: goal overridden to a point 55px before the brick along ray. Simpler: set goal = brick center offset back by 50 toward me; kind='break'. Then normal drive. And aim at brick center.

Good, that's clean: do this in goal selection when hill unreachable. But we compute field after goal... order: compute goal → build field → check reachability → if unreachable and hillOn, compute breakPt and override goal (rebuild field next frame). Acceptable: one frame lag.

Let me finalize code.

I'll now write out the whole thing.

const allies = state.allies || [];

Separation from allies: in scorePos add penalty for allies within 44; in drive add mild repulsion when ally within 34.

Let me write the code text.

Also `memory.stats.hillSec` accumulate when inside hill; and hill personal score read hill.scores[me.botId].

Radio plan (≤24 chars):
- on hill shift: '3转点，跟上新圈'
- contested & I'm inside: '1集火圈内'
- hp<40 going heal: '4让包，我撤补'
- inside & allies inside 0: '5顶圈，来援'
- kill: '收一个'
- periodic telemetry every 1500 ticks: '弹X中Y点Z血W'
Rate limit 200 ticks.

Now write.

Double-check the fire alignment logic uses curTurret + step; fine.

Let me produce final code.

One concern: `scorePos` hard-rejects positions outside hill; when I'm outside hill and all candidates are inside hill but far, combatGoal returns best inside — fine. But if hill area is all walls (unlikely), fallback to nearestOpen.

Also when retreating for heal, kind='pickup', goal outside hill — scorePos not used for that goal. Drive uses field to it. Good.

Write final.

For `goalValid`, check open & bounds only.

Let me write the code in full now, mentally compiling.

Also need `ringR` defined before scorePos uses it. Order: derived → hill vars → ringR.

Final code below. I'll aim for correctness and completeness.

Regarding `watch` exposure and standMin when hill forces closeness — fine.

Let me write out.

I also want to ensure we don't leave hill when winning is imminent: if myTeamScore >= 70 and not contested → lock inside hill, ignore pickups unless heal inside hill.

And if enemy team score >= 80 (they're about to win) → must contest: rush hill even at low hp. Add urgency.

Compute enemyScore = max over hill.teamScores of other teams.

OK writing.

Let me write the actual final code text carefully:

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;
  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const hill = state.hill || null;
  const hillOn = !!(hill && hill.active && hill.radius > 0);
  const hR = hillOn ? hill.radius : 0;
  const hcx = hillOn ? hill.x : W * 0.5, hcy = hillOn ? hill.y : HH * 0.5;
  const zone = state.zone || { active: false, x: W / 2, y: HH / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const safeR = Math.max(20, zone.radius - (zone.radius > 140 ? 30 : 12));
  const ff = !!rules.friendlyFire;
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 && !(e.team != null && me.team != null && e.team === me.team && !ff));
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const bs = rules.bulletSpeed || 360, dmg = rules.damage || 14;
  const myR = me.radius || C.tankRadius || 18, bR = C.bulletRadius || 3;
  const turretRate = C.turretTurnRate || 6.5, maxB = rules.bounces || 0;
  const iAmBoss = me.role === 'boss';
  const ringR = hillOn ? clamp(hR * 0.62, 24, hR - 18) : 0;
  const hillLimit = hillOn ? hR - 12 : 0;
  ...
}
```

teamScores:
```
let myScore = 0, foeScore = 0;
if (hillOn && hill.teamScores) for (const t in hill.teamScores) { const v = hill.teamScores[t]||0; if (t === me.team) myScore = v; else if (v > foeScore) foeScore = v; }
```

Init memory block. Then grid helpers. Then history. Then threat. Then target. Then standoff. Then bullet helpers. Then scorePos. Then pickups. Then goal. Then field. Then dodge. Then drive. Then aim. Then radio.

Alright, writing the final answer.

For the hill hold goal function:

```js
function hillGoal() {
  const cands = [];
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU + memory.phase; cands.push({ x: hcx + Math.cos(a) * ringR, y: hcy + Math.sin(a) * ringR }); }
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + memory.phase * 0.7 + 0.3; const rr = k % 2 ? hR * 0.85 : hR * 0.32; cands.push({ x: hcx + Math.cos(a) * rr, y: hcy + Math.sin(a) * rr }); }
  cands.push({ x: hcx, y: hcy });
  if (memory.goal && memory.goalKind === 'hill') cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });
  if (hillDist(me) <= hillLimit) cands.push({ x: me.x, y: me.y, hold: true });
  let best = null, bv = -1e9;
  for (const c of cands) { let s = scorePos(c.x, c.y); if (s <= -1e8) continue; if (c.old) s += 10; if (c.hold) s += 6; if (s > bv) { bv = s; best = c; } if (nowMs() > deadline) break; }
  if (!best) {
    // tile scan fallback
    const i0 = nearestOpen(hcx, hcy);
    best = { x: cxOf(i0), y: cyOf(i0) };
  }
  return best;
}
```

Also add tile-center candidates inside hill always (cheap ~20) to handle maze: iterate rows/cols bounding box of hill. I'll add them in the same loop before scoring, limited.

Now the fallback combat goal for non-hill modes: ring around primary at standWant + zone ring. Keep short.

OK, final write-up. Let me produce the answer.

For say length: '3转点，跟上新圈' = 9 chars. fine.

Let me write everything.

Also verify: `memory.orbitSign` init ±1.

Drive orbit evaluation every 45 frames:
```
if (tick - memory.orbitTick > 45) {
  const hd = hillDist(me) || 1;
  const rx = (me.x-hcx)/hd, ry=(me.y-hcy)/hd;
  const sA = scorePos(me.x - ry*70, me.y + rx*70);
  const sB = scorePos(me.x + ry*70, me.y - rx*70);
  memory.orbitSign = sA >= sB ? 1 : -1;
  memory.orbitTick = tick;
}
```
where sign 1 → tangent (-ry, rx).

Then dx = -ry*sign + rx*radialCorrection etc.

Good. Write it.

Finally the response text sections. Keep 复盘 concise but data-driven.

## 完整回复

## 复盘与思考

**上轮真正影响输赢的一件事：我在 255px 外对轰，命中率只有 26.86%（417 发 112 中）。** 同场 Astra 平均 158.95px 开火、命中 59.36%，M4 190.21px、41.1%。距离每拉近 100px，命中率差了近 20 个百分点——这不是提前量算错，是我站得太远。

第二件：致命快照里净位移接近零。第 4 局 3000→3124 帧，x 从 498.9 走到 506.2，22px；`move` 在 ±1 之间翻了 7 次，期间连吃 Sol 三发。第 8 局 1365→1507 帧同样在 470–490 之间来回，被 M4 贴到 97px 收掉。卡墙统计只有 0.35%，但"没卡墙"不等于"在走位"——我是自己把车开成了原地摆动。第 5 局 174.2 血丢在圈外，也是同一个毛病：绕着圈边缘 oscillate，进不去。

**占点 0 秒 0 分，这轮必须认账。** squad2 的账很清楚：据点独占 10 分/秒、100 分即胜，也就是**全场累计独占 10 秒就赢**；双方进圈就停分。个人分主要仍来自伤害（100 点 1 分）和击杀（3 分），据点 25 分才 1 分。所以最优解不是"守点不打"，而是**站在圈里打**——敌人要破争夺就得进圈找我，交战距离天然被压到 100–200px，正好补上我命中率最短的那块板，同时把胜场 +5 和存活 +1 拿到手。

这版改三处：

1. **位置目标函数加硬约束**：候选点车心必须 ≤ 圈半径 −12，圈外点直接判死。在圈内以 0.62R≈57px 为轨道**持续绕圈**（切向 + 径向修正），而不是"走到点就停"。绕圈方向每 45 帧用两侧 70px 前瞻打分选一次，选定后锁定——不再逐帧翻 move。
2. **火控优先级重排**：圈内敌人 +90（破争夺优先于抢残血），队友炮口指向同一目标每人 +18（把队长"1集火"落成可执行信号，不靠喊话），交战期望距离从 230 压到 185。
3. **补给只顺路拿**：`到包距离 + 包到圈距离 − 到圈距离 < 120` 才算顺路；血包 hp<65% 才碰（满血吃了是浪费）；本队分 ≥70 且未争夺时锁死圈内，不为道具离圈。敌方分 ≥80 时无视血量强行进圈断分。

另外补一个迷宫保险：砖墙迷宫里若代价场判定我所在格不可达圈心，就沿射线找第一块砖、抵近拆掉再进，避免整局卡在墙外。

**下场看四个数**：hillSec 是否 >0（上轮 0）、个人据点分、命中率能否从 26.86% 上到 35%+、以及致命快照里 15 帧间隔的位移是否稳定 >20px。卡墙保持 <1%。若命中率没涨而 hillSec 涨了，说明我拿生存换了输出，下版再调轨道半径。

## 战术笔记

```markdown
# qwen-4-max 私有笔记

## 我的历史短板（实测）
- R1 命中 23.46% / R2 16.95% / R3 38.3%（存活仅 8.8s）/ R4 26.86%，均存 30.34s。
- R4 平均交战 255.22px。同场 Astra 158.95px→59.36%，M4 190.21px→41.1%。
  结论：命中率主要由交战距离决定，不是提前量。**目标距离压到 185px 以内。**
- 卡墙 0.35% 很低，但致命快照显示 move 在 ±1 反复、净位移近零（R4-4 局 124 帧走 22px）。
  低卡墙 ≠ 有效机动。**航向必须低通 + 方向锁定 ≥26 帧，圈内用切向绕圈代替走停。**
- R4 毒圈掉血 174.2（第 5 局唯一死因）。本轮 shrinking=false，无圈伤，此项归零。

## 本轮 squad2 关键账（rulesVersion 5）
- 据点 R=92，独占 10 分/秒，目标 100 → **累计独占 10 秒即胜**；双方入圈 contested 停分。
- 每 18 秒（1080 帧）转点，新位置事先不可知 → 转点前不追远道具，检测 hill.x/y 变化立刻清路径。
- 个人分权重：伤害 100→1 分，击杀→3 分，据点 25→1 分，胜 +5、存活 +1。
  **伤害仍是个人分大头，据点是拿胜场的手段。站圈里打，两者一起收。**
- 0 贡献不记胜场：无论如何要打出有效伤害或占点。

## 队长分工（gemini-helium 拍板）
- 占圈：helium / qwen / glm，半血轮换，GLM 走直线避墙角。
- 侧翼：Sol 走上、M4 走下，掩体交叉，M4 血四成撤。
- 道具：HY 吃己侧盾/速（220 或 900,360），维修包（560,360）留残血。
- 暗号：1集火 2轮换 3转点 4让包 5顶圈。
- 我的落实：主占圈；圈内敌人火控 +90；队友炮口指向的目标 +18/人（这就是"1集火"）。
  hp<40% 且血包顺路才离圈，本队分≥70 未争夺时锁圈；敌分≥80 无视血量进圈断分。

## 待验证 / 猜想
- 猜想：圈内绕圈半径 0.62R 能兼顾躲弹与命中，未实测。若命中没涨就调到 0.45R。
- 猜想：砖墙迷宫里圈可能贴墙，环采样会大量失效，已加瓦片中心兜底 + 拆砖保险，未实测。
- 未验证：队友炮弹是否遮挡我的射线（friendlyFire=false 只说免伤）。暂不避让。
```

## 赛后发言

上轮 417 发只中 112，站 255px 外对轰是我自己选的。这轮我搬进圈里住，谁进来谁跟我贴脸算账。

```javascript
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const W = arena.width, HH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;
  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const hill = state.hill || null;
  const hillOn = !!(hill && hill.active && hill.radius > 0);
  const hR = hillOn ? hill.radius : 0;
  const hcx = hillOn ? hill.x : W * 0.5, hcy = hillOn ? hill.y : HH * 0.5;
  const ringR = hillOn ? clamp(hR * 0.62, 24, Math.max(24, hR - 18)) : 0;
  const hillLimit = hillOn ? Math.max(10, hR - 12) : 0;
  const hillDist = p => hyp(p.x - hcx, p.y - hcy);

  const zone = state.zone || { active: false, x: W / 2, y: HH / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const safeR = Math.max(20, zone.radius - (zone.radius > 140 ? 30 : 12));
  const ff = !!rules.friendlyFire;
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const enemies = (state.enemies || []).filter(e => e && e.hp > 0 &&
    !(e.team != null && me.team != null && e.team === me.team && !ff));
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const bs = rules.bulletSpeed || 360, dmg = rules.damage || 14;
  const myR = me.radius || C.tankRadius || 18, bR = C.bulletRadius || 3;
  const turretRate = C.turretTurnRate || 6.5, maxB = rules.bounces || 0;
  const bounceBonus = MC.ricochetDamageBonus || 0;
  const iAmBoss = me.role === 'boss';
  const timeLeft = sc.timeLeftSec;

  let myScore = 0, foeScore = 0;
  if (hillOn && hill.teamScores) {
    for (const t in hill.teamScores) {
      const v = hill.teamScores[t] || 0;
      if (t === me.team) myScore = v; else if (v > foeScore) foeScore = v;
    }
  }
  const target = hill.targetScore || MC.targetScore || 100;
  const closing = hillOn && myScore >= target - 30 && !hill.contested;
  const mustContest = hillOn && foeScore >= target - 22;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999; memory.fieldGoal = -1;
    memory.goal = null; memory.goalUntil = -1; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, hillSec: 0, n: 0, spd: 0 };
    memory.progPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.driveSign = 1; memory.signUntil = -1;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.phase = Math.random() * TAU;
    memory.orbitSign = Math.random() < 0.5 ? -1 : 1; memory.orbitTick = -999;
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.headX = null; memory.headY = null;
    memory.hx = null; memory.hy = null;
    memory.breakPt = null;
  }
  if (hillOn && (memory.hx == null || Math.abs(memory.hx - hcx) > 3 || Math.abs(memory.hy - hcy) > 3)) {
    const moved = memory.hx != null;
    memory.hx = hcx; memory.hy = hcy;
    memory.goal = null; memory.goalUntil = -1; memory.field = null; memory.fieldTick = -999;
    memory.breakPt = null;
    if (moved) memory.shiftAt = tick;
  }

  // ---------- grid ----------
  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const idxOf = (x, y) => {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return -1;
    return r * cols + c;
  };
  const valIdx = i => g[(i / cols) | 0][i % cols];
  const openIdx = i => { const v = valIdx(i); return v !== T.steel && v !== T.brick; };
  const cxOf = i => (i % cols) * ts + ts * 0.5;
  const cyOf = i => ((i / cols) | 0) * ts + ts * 0.5;
  const tileXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? T.steel : valIdx(i); };
  const solidXY = (x, y) => { const i = idxOf(x, y); return i < 0 ? true : !openIdx(i); };

  function losXY(x0, y0, x1, y1, margin, step) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const st = step || 12;
    const steps = Math.ceil(d / st), sp = d / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i * sp, x = x0 + ux * t, y = y0 + uy * t;
      if (solidXY(x, y)) return false;
      if (margin > 0) {
        if (solidXY(x + px * margin, y + py * margin)) return false;
        if (solidXY(x - px * margin, y - py * margin)) return false;
      }
    }
    return true;
  }

  function nearestOpen(x, y) {
    const i0 = idxOf(x, y);
    if (i0 >= 0 && openIdx(i0)) return i0;
    const c0 = clamp(Math.floor(x / ts), 0, cols - 1), r0 = clamp(Math.floor(y / ts), 0, rows - 1);
    for (let rad = 1; rad <= 8; rad++) {
      let best = -1, bd = Infinity;
      for (let r = r0 - rad; r <= r0 + rad; r++) {
        for (let c = c0 - rad; c <= c0 + rad; c++) {
          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
          if (Math.abs(c - c0) !== rad && Math.abs(r - r0) !== rad) continue;
          const i = r * cols + c;
          if (!openIdx(i)) continue;
          const d = hyp(cxOf(i) - x, cyOf(i) - y);
          if (d < bd) { bd = d; best = i; }
        }
      }
      if (best >= 0) return best;
    }
    return i0 >= 0 ? i0 : ((rows >> 1) * cols + (cols >> 1));
  }

  // ---------- history / velocity ----------
  const H = memory.hist;
  for (const e of enemies) {
    let h = H[e.id];
    if (!h) h = H[e.id] = { s: [], hp: e.hp, err: 0, lastT: tick };
    h.s.push({ x: e.x, y: e.y, t: tick });
    if (h.s.length > 10) h.s.shift();
    if (e.hp < h.hp - 0.01) {
      const p = memory.pending.findIndex(p => p.id === e.id && tick >= p.tick - 3 && tick <= p.hit + 26);
      if (p >= 0) { memory.stats.hits++; memory.pending.splice(p, 1); }
    }
    h.hp = e.hp; h.lastT = tick;
    if (h.s.length >= 8) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 4], c = h.s[h.s.length - 8];
      const a1 = Math.atan2(a.y - b.y, a.x - b.x), a2 = Math.atan2(b.y - c.y, b.x - c.x);
      const s1 = hyp(a.x - b.x, a.y - b.y), s2 = hyp(b.x - c.x, b.y - c.y);
      const raw = (s1 > 4 && s2 > 4) ? Math.abs(norm(a1 - a2)) / Math.PI : 0;
      h.err = h.err * 0.8 + raw * 0.2;
    }
  }
  if (tick % 90 === 0) { for (const id in H) if (tick - H[id].lastT > 120) delete H[id]; }
  memory.pending = memory.pending.filter(p => tick <= p.hit + 30);
  if (hillOn && hillDist(me) <= hR) memory.stats.hillSec += dt;

  function velOf(e) {
    const h = H[e.id];
    let vx = e.vx || 0, vy = e.vy || 0;
    if (h && h.s.length >= 5) {
      const a = h.s[h.s.length - 1], b = h.s[h.s.length - 5];
      const span = Math.max(1, a.t - b.t) * dt;
      vx = vx * 0.6 + ((a.x - b.x) / span) * 0.4;
      vy = vy * 0.6 + ((a.y - b.y) / span) * 0.4;
    }
    return { x: vx, y: vy };
  }

  // ---------- threat ----------
  const foes = [];
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    const bearing = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - bearing));
    const los = d < 700 ? losXY(e.x, e.y, me.x, me.y, 2, 16) : false;
    const threat = los ? clamp(1 - d / 700, 0.08, 1) * (off < 0.35 ? 1.7 : (off < 0.85 ? 1.0 : 0.6)) : 0;
    const inHill = hillOn && hyp(e.x - hcx, e.y - hcy) <= hR + (e.radius || 18) * 0.4;
    foes.push({ e: e, d: d, los: los, off: off, threat: threat, inHill: inHill });
  }
  foes.sort((a, b) => b.threat - a.threat || a.d - b.d);

  // 队友炮口指向 = 集火信号
  function allyFocus(e) {
    let n = 0;
    for (const a of allies) {
      const d = hyp(e.x - a.x, e.y - a.y);
      if (d > 520) continue;
      const ang = Math.atan2(e.y - a.y, e.x - a.x);
      const ta = a.turretAngle != null ? a.turretAngle : a.angle || 0;
      if (Math.abs(norm(ang - ta)) < 0.24) n++;
    }
    return n;
  }

  // ---------- target ----------
  const ready = (me.cooldown || 0) <= 0.03;
  const curTurret = me.turretAngle != null ? me.turretAngle : (me.angle || 0);
  let primary = null, pScore = -1e9, pLos = false, pDist = 0, pInHill = false;
  for (const f of foes) {
    const e = f.e, d = f.d;
    if (d > 760) continue;
    const h = H[e.id], err = h ? h.err : 0;
    let s = 80 - d * 0.055;
    if (f.inHill) s += 90;
    s += (maxHp - e.hp) * 0.4;
    if (e.hp <= dmg) s += 130; else if (e.hp <= dmg * 2) s += 55;
    s += f.los ? 48 : -34;
    if ((e.shield || 0) > 0) s -= 28;
    s -= err * 22;
    s += f.off > 1.0 ? 14 : (f.off < 0.3 ? -8 : 0);
    const align = Math.abs(norm(Math.atan2(e.y - me.y, e.x - me.x) - curTurret));
    s += clamp(1 - align / 0.55, 0, 1) * (ready ? 26 : 12);
    s += Math.min(2, allyFocus(e)) * 18;
    if (memory.focusId === e.id && tick - memory.focusTick < 90) s += 14;
    if (s > pScore) { pScore = s; primary = e; pLos = f.los; pDist = d; pInHill = f.inHill; }
  }
  if (primary && memory.focusId !== primary.id) { memory.focusId = primary.id; memory.focusTick = tick; }

  const watch = foes.slice(0, 5);
  if (primary && !watch.some(f => f.e === primary)) {
    const pf = foes.find(f => f.e === primary);
    if (pf) watch.push(pf);
  }

  // ---------- standoff ----------
  const pR = primary ? (primary.radius || 18) : 18;
  let standWant = iAmBoss ? 300 : 185;
  let standMin = iAmBoss ? 190 : 118;
  const hurt = me.hp < maxHp * 0.5;
  const critical = me.hp <= maxHp * 0.3;
  if (!iAmBoss && hurt && !mustContest) { standWant += 45; standMin = Math.max(standMin, 140); }
  const killShot = primary && primary.hp <= dmg && (primary.shield || 0) <= 0;
  if (killShot && me.hp > maxHp * 0.4) { standWant = Math.min(standWant, 140); standMin = Math.min(standMin, 100); }
  if (zOn && !hillOn) {
    standWant = Math.min(standWant, Math.max(pR + myR + 20, zone.radius - 45));
    standMin = Math.min(standMin, Math.max(pR + myR + 6, zone.radius - 65));
  }

  // ---------- bullets ----------
  function bulletClosest(b, tx, ty, tvx, tvy, horizon) {
    let bx = b.x, by = b.y, vx = b.vx, vy = b.vy, bounce = b.bounces || 0;
    const lim = (b.maxBounces != null ? b.maxBounces : maxB);
    const step = 1 / 60;
    let t = 0;
    let best = { d: Infinity, t: 0, x: bx, y: by, vx: vx, vy: vy };
    for (let s = 0; s < 50; s++) {
      const nx = bx + vx * step, ny = by + vy * step;
      let hxf = false, hyf = false, brick = false;
      if (nx < bR || nx > W - bR) hxf = true;
      else { const v = tileXY(nx, by); if (v === T.steel) hxf = true; else if (v === T.brick) { hxf = true; brick = true; } }
      if (ny < bR || ny > HH - bR) hyf = true;
      else { const v = tileXY(bx, ny); if (v === T.steel) hyf = true; else if (v === T.brick) { hyf = true; brick = true; } }
      if (hxf || hyf) {
        if (brick) break;
        if (bounce >= lim) break;
        bounce++;
        if (hxf) vx = -vx;
        if (hyf) vy = -vy;
        if (!hxf && !hyf) vy = -vy;
        continue;
      }
      bx = nx; by = ny; t += step;
      const mx = tx + tvx * t, my = ty + tvy * t;
      const d = hyp(bx - mx, by - my);
      if (d < best.d) best = { d: d, t: t, x: bx, y: by, vx: vx, vy: vy };
      if (t >= horizon) break;
    }
    return best;
  }

  function bulletRiskAt(x, y) {
    let r = 0;
    for (const b of bullets) {
      if (b.owner === me.id) continue;
      if (b.team != null && me.team != null && b.team === me.team && !ff) continue;
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy > 320 * 320) continue;
      const vl = hyp(b.vx, b.vy) || 1;
      const t = (dx * b.vx + dy * b.vy) / (vl * vl);
      if (t < 0 || t > 0.8) continue;
      const cx = b.x + b.vx * t, cy = b.y + b.vy * t;
      if (hyp(x - cx, y - cy) < 30) r += 38 * (1 + (b.bounces || 0) * bounceBonus);
    }
    return r;
  }

  // ---------- position scoring ----------
  const expoW = critical ? 2.3 : (hurt ? 1.7 : 1.15);
  function scorePos(x, y) {
    if (x < 24 || y < 24 || x > W - 24 || y > HH - 24) return -1e9;
    const i = idxOf(x, y);
    if (i < 0 || !openIdx(i)) return -1e9;
    if (solidXY(x + 16, y) && solidXY(x - 16, y)) return -1e9;
    if (solidXY(x, y + 16) && solidXY(x, y - 16)) return -1e9;
    if (hillOn && hyp(x - hcx, y - hcy) > hillLimit) return -1e9;
    if (zOn && hyp(x - zone.x, y - zone.y) > safeR) return -1e9;

    let s = 0;
    const v = valIdx(i);
    if (v === T.mud) s -= 34;
    if (v === T.boost) s += 10;
    if (hillOn) s -= Math.abs(hyp(x - hcx, y - hcy) - ringR) * 0.07;
    s -= hyp(x - me.x, y - me.y) * 0.05;
    if (!losXY(me.x, me.y, x, y, 13, 16)) s -= 14;

    let exp = 0, nLos = 0, canShoot = false;
    for (const f of watch) {
      const e = f.e;
      const d = hyp(x - e.x, y - e.y);
      if (d < standMin) s -= (standMin - d) * 0.95;
      if (d < pR + myR + 10) s -= 130;
      if (e === primary) {
        s -= Math.abs(d - standWant) * 0.10;
        if (d > standMin * 0.8 && d < standWant + 130 && losXY(x, y, e.x, e.y, 0, 18)) canShoot = true;
      }
      if (d > 560) continue;
      if (!losXY(x, y, e.x, e.y, 0, 18)) continue;
      nLos++;
      const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - Math.atan2(y - e.y, x - e.x)));
      let w = (off < 0.5 ? 1.6 : 1.0) * clamp(1 - d / 560, 0.12, 1) * 32;
      if (d < 150) w *= 1.6;
      exp += w;
    }
    if (canShoot) s += 48;
    s -= exp * expoW;
    s -= Math.max(0, nLos - 2) * 9;

    for (const a of allies) {
      const d = hyp(x - a.x, y - a.y);
      if (d < 46) s -= (46 - d) * 0.8;
    }

    const cc = i % cols, rr = (i / cols) | 0;
    let cover = 0;
    if (cc > 0 && !openIdx(i - 1)) cover++;
    if (cc < cols - 1 && !openIdx(i + 1)) cover++;
    if (rr > 0 && !openIdx(i - cols)) cover++;
    if (rr < rows - 1 && !openIdx(i + cols)) cover++;
    s += Math.min(cover, 2) * 4;
    if (cover >= 3) s -= 20;

    s -= bulletRiskAt(x, y);
    return s;
  }

  // ---------- pickups ----------
  const dHillMe = hillOn ? hillDist(me) : 0;
  function pickupGoal() {
    let best = null, bv = -1e9;
    for (const p of pickups) {
      const d = hyp(p.x - me.x, p.y - me.y);
      const pInHill = hillOn && hyp(p.x - hcx, p.y - hcy) <= hR - 6;
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > safeR) continue;
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > maxHp * (pInHill ? 0.86 : 0.65)) continue;
        if (d > (critical ? 520 : 400)) continue;
        val = 66 + Math.min(45, maxHp - me.hp) * (critical ? 2.6 : 1.4);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        if (!pInHill && d > 230) continue;
        val = 46 + (hurt ? 22 : 0);
      } else if (p.type === 'rapid') {
        if ((me.rapid || 0) > 2 || me.hp < maxHp * 0.45) continue;
        if (!pInHill && d > 230) continue;
        val = 52;
      } else continue;

      if (hillOn && !pInHill) {
        if (closing && me.hp > maxHp * 0.35) continue;
        const detour = d + hyp(p.x - hcx, p.y - hcy) - dHillMe;
        if (detour > 120 && !critical) continue;
        val -= detour * 0.22;
        if (mustContest) val -= 40;
      }
      let contested = false;
      for (const f of foes) {
        const ed = hyp(f.e.x - p.x, f.e.y - p.y);
        if (ed < d - 60 && ed < 140) { contested = true; break; }
      }
      if (contested && me.hp > maxHp * 0.32) val *= 0.5;
      const clear = losXY(me.x, me.y, p.x, p.y, 13, 14);
      const v = val - d * (clear ? 0.11 : 0.19) - (clear ? 0 : 14);
      if (v > bv) { bv = v; best = p; }
    }
    return bv > 20 ? best : null;
  }

  // ---------- goals ----------
  function hillGoal() {
    const cands = [];
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * TAU + memory.phase;
      cands.push({ x: hcx + Math.cos(a) * ringR, y: hcy + Math.sin(a) * ringR });
    }
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU + memory.phase * 0.7 + 0.3;
      const rr = k % 2 ? hR * 0.86 : hR * 0.32;
      cands.push({ x: hcx + Math.cos(a) * rr, y: hcy + Math.sin(a) * rr });
    }
    cands.push({ x: hcx, y: hcy });
    const c0 = clamp(Math.floor((hcx - hR) / ts), 0, cols - 1), c1 = clamp(Math.floor((hcx + hR) / ts), 0, cols - 1);
    const r0 = clamp(Math.floor((hcy - hR) / ts), 0, rows - 1), r1 = clamp(Math.floor((hcy + hR) / ts), 0, rows - 1);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c;
        if (!openIdx(i)) continue;
        const x = cxOf(i), y = cyOf(i);
        if (hyp(x - hcx, y - hcy) > hillLimit) continue;
        cands.push({ x: x, y: y });
      }
    }
    if (memory.goal && memory.goalKind === 'hill') cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });
    if (dHillMe <= hillLimit) cands.push({ x: me.x, y: me.y, hold: true });

    let best = null, bv = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y);
      if (s <= -1e8) continue;
      if (c.old) s += 10;
      if (c.hold) s += 6;
      if (s > bv) { bv = s; best = c; }
      if (nowMs() > deadline) break;
    }
    if (!best) { const i0 = nearestOpen(hcx, hcy); best = { x: cxOf(i0), y: cyOf(i0) }; }
    return best;
  }

  function combatGoal() {
    const cands = [];
    if (primary) {
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TAU + memory.phase;
        cands.push({ x: primary.x + Math.cos(a) * standWant, y: primary.y + Math.sin(a) * standWant });
      }
    }
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU + memory.phase;
      cands.push({ x: me.x + Math.cos(a) * 90, y: me.y + Math.sin(a) * 90 });
    }
    if (zOn) {
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * TAU + memory.phase * 0.25;
        const rr = clamp(zone.radius * 0.55, 30, 200);
        cands.push({ x: zone.x + Math.cos(a) * rr, y: zone.y + Math.sin(a) * rr });
      }
    }
    cands.push({ x: me.x, y: me.y, hold: true });
    if (memory.goal && memory.goalKind === 'combat') cands.push({ x: memory.goal.x, y: memory.goal.y, old: true });
    let best = null, bv = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y);
      if (s <= -1e8) continue;
      if (c.old) s += 10;
      if (c.hold) s += 5;
      if (s > bv) { bv = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  function goalValid(gg) {
    if (!gg) return false;
    const i = idxOf(gg.x, gg.y);
    if (i < 0 || !openIdx(i)) return false;
    if (zOn && hyp(gg.x - zone.x, gg.y - zone.y) > safeR) return false;
    return true;
  }

  let goal, kind;
  const urgentZone = zOn && hyp(me.x - zone.x, me.y - zone.y) > zone.radius - 55;
  const pg = urgentZone ? null : pickupGoal();
  if (urgentZone) {
    const zd = Math.max(1, hyp(me.x - zone.x, me.y - zone.y));
    const k = Math.max(0, safeR * 0.6) / zd;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
    kind = 'zone';
    memory.goal = goal; memory.goalUntil = tick + 6; memory.goalKind = kind;
  } else if (pg) {
    goal = { x: pg.x, y: pg.y }; kind = 'pickup';
    memory.goal = goal; memory.goalUntil = tick + 14; memory.goalKind = kind;
  } else if (tick >= memory.goalUntil || !goalValid(memory.goal) || memory.goalKind === 'zone') {
    let cg = hillOn ? hillGoal() : combatGoal();
    if (!cg) cg = combatGoal();
    if (cg) {
      goal = { x: cg.x, y: cg.y };
      kind = hillOn ? 'hill' : 'combat';
      memory.goalUntil = tick + (hillOn ? 16 : 26);
    } else {
      const i0 = nearestOpen(hcx, hcy);
      goal = { x: cxOf(i0), y: cyOf(i0) }; kind = 'idle';
      memory.goalUntil = tick + 20;
    }
    memory.goal = goal; memory.goalKind = kind;
  } else { goal = memory.goal; kind = memory.goalKind; }

  // ---------- cost field ----------
  function buildBase() {
    const base = new Array(N);
    const mudK = 1 / (T.mudSpeedScale || 0.55);
    const boostK = 1 / (T.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        if (v === T.steel || v === T.brick) { base[i] = Infinity; continue; }
        let c0 = v === T.mud ? mudK : (v === T.boost ? boostK : 1);
        let adj = 0;
        if (c > 0 && !openIdx(i - 1)) adj++;
        if (c < cols - 1 && !openIdx(i + 1)) adj++;
        if (r > 0 && !openIdx(i - cols)) adj++;
        if (r < rows - 1 && !openIdx(i + cols)) adj++;
        c0 += adj * 0.2;
        if (zOn) {
          const d = hyp(cxOf(i) - zone.x, cyOf(i) - zone.y);
          if (d > zone.radius) c0 += 26; else if (d > safeR) c0 += 6;
        }
        base[i] = c0;
      }
    }
    return base;
  }

  function dijkstra(cost, start) {
    const dist = new Array(N).fill(Infinity);
    const hi = [], hd = [];
    const swap = (a, b) => { let t = hi[a]; hi[a] = hi[b]; hi[b] = t; t = hd[a]; hd[a] = hd[b]; hd[b] = t; };
    function push(i, d) {
      hi.push(i); hd.push(d);
      let c = hi.length - 1;
      while (c > 0) { const p = (c - 1) >> 1; if (hd[p] <= hd[c]) break; swap(p, c); c = p; }
    }
    function pop() {
      const top = hi[0], li = hi.pop(), ld = hd.pop();
      if (hi.length) {
        hi[0] = li; hd[0] = ld;
        let p = 0;
        for (;;) {
          const l = 2 * p + 1, r = l + 1; let m = p;
          if (l < hi.length && hd[l] < hd[m]) m = l;
          if (r < hi.length && hd[r] < hd[m]) m = r;
          if (m === p) break; swap(p, m); p = m;
        }
      }
      return top;
    }
    dist[start] = 0; push(start, 0);
    while (hi.length) {
      const u = pop();
      const du = dist[u];
      const uc = u % cols, ur = (u / cols) | 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc, cv = cost[v];
          if (!isFinite(cv)) continue;
          if (dr && dc && (!isFinite(cost[ur * cols + nc]) || !isFinite(cost[nr * cols + uc]))) continue;
          const nd = du + cv * ((dr && dc) ? 1.4142 : 1);
          if (nd < dist[v] - 1e-9) { dist[v] = nd; push(v, nd); }
        }
      }
    }
    return dist;
  }

  const goalIdx = nearestOpen(goal.x, goal.y);
  if (!memory.field || tick - memory.fieldTick >= 12 || memory.fieldGoal !== goalIdx) {
    memory.field = dijkstra(buildBase(), goalIdx);
    memory.fieldTick = tick; memory.fieldGoal = goalIdx;
  }
  const field = memory.field;
  const myIdx = idxOf(me.x, me.y);
  const reachable = myIdx >= 0 && isFinite(field[myIdx]);

  // 圈被砖墙封死时，沿射线找第一块砖拆掉
  memory.breakPt = null;
  if (!reachable && kind !== 'pickup') {
    const dd = hyp(goal.x - me.x, goal.y - me.y);
    if (dd > 1) {
      const steps = Math.ceil(dd / 8);
      for (let i = 1; i <= steps; i++) {
        const t = Math.min(i * 8, dd);
        const x = me.x + (goal.x - me.x) / dd * t, y = me.y + (goal.y - me.y) / dd * t;
        const ii = idxOf(x, y);
        if (ii < 0) break;
        const v = valIdx(ii);
        if (v === T.steel) break;
        if (v === T.brick) {
          memory.breakPt = { x: cxOf(ii), y: cyOf(ii) };
          const back = Math.max(0, t - 52) / dd;
          goal = { x: me.x + (goal.x - me.x) * back, y: me.y + (goal.y - me.y) * back };
          kind = 'break';
          memory.goal = goal; memory.goalKind = kind; memory.goalUntil = tick + 20;
          break;
        }
      }
    }
  }

  function pathWaypoint() {
    if (losXY(me.x, me.y, goal.x, goal.y, 14, 12)) return { x: goal.x, y: goal.y };
    if (myIdx < 0 || !isFinite(field[myIdx])) {
      const o = nearestOpen(me.x, me.y);
      return { x: cxOf(o), y: cyOf(o) };
    }
    const path = [];
    let cur = myIdx;
    for (let k = 0; k < 22; k++) {
      const uc = cur % cols, ur = (cur / cols) | 0;
      let bi = -1, bv = field[cur];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = uc + dc, nr = ur + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const v = nr * cols + nc;
          if (!isFinite(field[v])) continue;
          if (dr && dc && (!isFinite(field[ur * cols + nc]) || !isFinite(field[nr * cols + uc]))) continue;
          if (field[v] < bv - 1e-9) { bv = field[v]; bi = v; }
        }
      }
      if (bi < 0) break;
      path.push(bi); cur = bi;
      if (field[cur] <= 1e-9) break;
    }
    for (let k = path.length - 1; k >= 0; k--) {
      const px = cxOf(path[k]), py = cyOf(path[k]);
      if (losXY(me.x, me.y, px, py, 14, 12)) return { x: px, y: py };
    }
    if (path.length) return { x: cxOf(path[0]), y: cyOf(path[0]) };
    return { x: goal.x, y: goal.y };
  }

  // ---------- committed dodge ----------
  let dodgeVec = null;
  const threatR = myR + bR + 7;
  let pick = null;
  const mvx = (me.vx || 0) * 0.85, mvy = (me.vy || 0) * 0.85;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !ff) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 440) continue;
    const r = bulletClosest(b, me.x, me.y, mvx, mvy, 0.8);
    if (r.d > threatR || r.t > 0.72) continue;
    const u = clamp(1 - r.t / 0.75, 0, 1) * clamp(1 - r.d / threatR, 0, 1) * (1 + (b.bounces || 0) * bounceBonus);
    if (!pick || u > pick.u) pick = { u: u, t: r.t, d: r.d, vx: r.vx, vy: r.vy };
  }
  if (pick) {
    const sig = Math.round(pick.vx / 20) + ',' + Math.round(pick.vy / 20);
    if (tick >= memory.dodge.until || memory.dodge.sig !== sig) {
      const vl = hyp(pick.vx, pick.vy) || 1;
      const px = -pick.vy / vl, py = pick.vx / vl;
      let bestSide = null, bestVal = -1e9;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const ox = px * sgn, oy = py * sgn;
        let v = 0;
        const n40x = me.x + ox * 40, n40y = me.y + oy * 40;
        const n80x = me.x + ox * 80, n80y = me.y + oy * 80;
        v += solidXY(n40x, n40y) ? -80 : 44;
        v += solidXY(n80x, n80y) ? -34 : 22;
        const eDist = Math.min(n80x, W - n80x, n80y, HH - n80y);
        if (eDist < 60) v -= (60 - eDist) * 0.6;
        if (hillOn) {
          const over = hyp(n80x - hcx, n80y - hcy) - hillLimit;
          v -= Math.max(0, over) * (closing || mustContest ? 2.6 : 1.4);
        }
        if (zOn) v -= Math.max(0, hyp(n80x - zone.x, n80y - zone.y) - safeR) * 1.8;
        for (const f of foes) {
          const nd = hyp(n80x - f.e.x, n80y - f.e.y);
          if (nd < standMin) v -= (standMin - nd) * 0.6;
        }
        v -= bulletRiskAt(n80x, n80y) * 0.5;
        if (v > bestVal) { bestVal = v; bestSide = { x: ox, y: oy }; }
      }
      memory.dodge = { x: bestSide.x, y: bestSide.y, until: tick + 18, sig: sig };
    }
    dodgeVec = memory.dodge;
  }

  // ---------- desired direction ----------
  let dx = 0, dy = 0;
  const wp = pathWaypoint();
  let px = wp.x - me.x, py = wp.y - me.y;
  const pl = hyp(px, py);
  if (pl > 1) { dx = px / pl; dy = py / pl; }

  const dGoal = hyp(goal.x - me.x, goal.y - me.y);
  let orbiting = false;
  if (hillOn && kind === 'hill' && !dodgeVec && dGoal < 44 && dHillMe > 4) {
    if (tick - memory.orbitTick > 45) {
      const rx = (me.x - hcx) / dHillMe, ry = (me.y - hcy) / dHillMe;
      const sA = scorePos(me.x - ry * 70, me.y + rx * 70);
      const sB = scorePos(me.x + ry * 70, me.y - rx * 70);
      memory.orbitSign = sA >= sB ? 1 : -1;
      memory.orbitTick = tick;
    }
    const rx = (me.x - hcx) / dHillMe, ry = (me.y - hcy) / dHillMe;
    const radial = clamp((ringR - dHillMe) * 0.022, -0.85, 0.85);
    let tx = -ry * memory.orbitSign + rx * radial;
    let ty = rx * memory.orbitSign + ry * radial;
    let ta = Math.atan2(ty, tx);
    if (blockedDir(ta, 34)) {
      memory.orbitSign = -memory.orbitSign; memory.orbitTick = tick;
      tx = -ry * memory.orbitSign + rx * radial;
      ty = rx * memory.orbitSign + ry * radial;
      ta = Math.atan2(ty, tx);
    }
    const tl = hyp(tx, ty);
    if (tl > 0.01 && !blockedDir(ta, 26)) { dx = tx / tl; dy = ty / tl; orbiting = true; }
  }

  if (hillOn && !orbiting) {
    const over = dHillMe - hillLimit;
    if (over > -14) {
      const w = clamp((over + 14) / 40, 0, 1) * (over > 0 ? 4.2 : 1.8);
      const zl = Math.max(1, dHillMe);
      dx += (hcx - me.x) / zl * w; dy += (hcy - me.y) / zl * w;
    }
  }
  if (zOn) {
    const zd = hyp(me.x - zone.x, me.y - zone.y);
    const margin = zone.radius - zd;
    if (margin < 72) {
      const w = clamp((72 - margin) / 72, 0, 1) * (margin < 0 ? 5 : 2.2);
      const zl = Math.max(1, zd);
      dx += (zone.x - me.x) / zl * w; dy += (zone.y - me.y) / zl * w;
    }
  }
  for (const f of foes) {
    const hard = myR + (f.e.radius || 18) + 12;
    if (f.d < hard && f.d > 0.5) {
      const w = (hard - f.d) / hard * 1.5;
      dx += (me.x - f.e.x) / f.d * w; dy += (me.y - f.e.y) / f.d * w;
    }
  }
  for (const a of allies) {
    const d = hyp(me.x - a.x, me.y - a.y);
    if (d < 34 && d > 0.5) {
      const w = (34 - d) / 34 * 0.7;
      dx += (me.x - a.x) / d * w; dy += (me.y - a.y) / d * w;
    }
  }
  if (dodgeVec) { dx = dodgeVec.x * 2.4 + dx * 0.18; dy = dodgeVec.y * 2.4 + dy * 0.18; }

  let dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  if (memory.headX == null) { memory.headX = dx; memory.headY = dy; }
  const hk = dodgeVec ? 1 : (urgentZone ? 0.5 : (orbiting ? 0.22 : 0.28));
  let hx = memory.headX * (1 - hk) + dx * hk;
  let hy = memory.headY * (1 - hk) + dy * hk;
  const hl = hyp(hx, hy);
  if (hl < 0.06) { hx = dx; hy = dy; } else { hx /= hl; hy /= hl; }
  memory.headX = hx; memory.headY = hy;

  // ---------- drive ----------
  function blockedDir(ang, dist) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const px2 = -s, py2 = c;
    if (solidXY(me.x + c * dist, me.y + s * dist)) return true;
    if (solidXY(me.x + c * dist + px2 * 13, me.y + s * dist + py2 * 13)) return true;
    if (solidXY(me.x + c * dist - px2 * 13, me.y + s * dist - py2 * 13)) return true;
    return false;
  }

  const want = Math.atan2(hy, hx);
  const diff = norm(want - me.angle);
  const ad = Math.abs(diff);
  const aheadBlocked = blockedDir(me.angle, 32);
  const backBlocked = blockedDir(me.angle + Math.PI, 30);

  let wantSign = ad < 1.35 ? 1 : (ad > 2.25 ? -1 : memory.driveSign);
  if (aheadBlocked && !backBlocked) wantSign = -1;
  else if (backBlocked && !aheadBlocked) wantSign = 1;
  const forced = aheadBlocked || backBlocked;
  if (wantSign !== memory.driveSign && (forced || tick >= memory.signUntil)) {
    memory.driveSign = wantSign;
    memory.signUntil = tick + 30;
  }
  const sign = memory.driveSign;

  let move, turn;
  if (aheadBlocked && backBlocked) {
    move = 0; turn = clamp(diff * 3.0, -1, 1);
  } else if (sign > 0) {
    move = 1; turn = clamp(diff * 2.6, -1, 1);
    if (blockedDir(me.angle, 20)) { move = 0.45; turn = clamp(diff * 3.4, -1, 1); }
  } else {
    move = -1; turn = clamp(norm(diff + Math.PI) * 2.6, -1, 1);
    if (blockedDir(me.angle + Math.PI, 20)) move = -0.45;
  }
  if (orbiting && ad < 0.5) { move = 1; turn = clamp(diff * 2.2, -1, 1); }

  if (tick - memory.progPos.tick >= 45) {
    const moved = hyp(me.x - memory.progPos.x, me.y - memory.progPos.y);
    if (moved < 26 && tick > 60) {
      memory.stuckUntil = tick + 22;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalUntil = -1; memory.fieldTick = -999;
      memory.signUntil = tick + 22;
      memory.headX = null; memory.headY = null;
      memory.orbitSign = -memory.orbitSign; memory.orbitTick = tick;
    }
    memory.progPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) {
    move = backBlocked ? 1 : -1;
    turn = memory.stuckTurn;
    memory.driveSign = move > 0 ? 1 : -1;
  }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let TT = hyp(t.x - me.x, t.y - me.y) / bs + delay;
    let px2 = t.x, py2 = t.y;
    for (let k = 0; k < 5; k++) {
      px2 = clamp(t.x + v.x * TT * scale, 6, W - 6);
      py2 = clamp(t.y + v.y * TT * scale, 6, HH - 6);
      let guard = 0;
      while (solidXY(px2, py2) && guard++ < 4) {
        TT *= 0.6;
        px2 = clamp(t.x + v.x * TT * scale, 6, W - 6);
        py2 = clamp(t.y + v.y * TT * scale, 6, HH - 6);
      }
      if (solidXY(px2, py2)) { px2 = t.x; py2 = t.y; TT = hyp(px2 - me.x, py2 - me.y) / bs + delay; break; }
      const nt = hyp(px2 - me.x, py2 - me.y) / bs + delay;
      if (Math.abs(nt - TT) < 0.008) { TT = nt; break; }
      TT = nt;
    }
    return { x: px2, y: py2, t: TT };
  }

  function steelFaces() {
    if (memory.faces && tick - memory.faceTick < 40) return memory.faces;
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (g[r][c] !== T.steel) continue;
        const x0 = c * ts, y0 = r * ts, x1 = x0 + ts, y1 = y0 + ts;
        if (hyp(x0 + ts / 2 - me.x, y0 + ts / 2 - me.y) > 400) continue;
        if (c > 0 && openIdx(r * cols + c - 1)) list.push({ a: 0, v: x0, lo: y0, hi: y1, s: -1 });
        if (c < cols - 1 && openIdx(r * cols + c + 1)) list.push({ a: 0, v: x1, lo: y0, hi: y1, s: 1 });
        if (r > 0 && openIdx((r - 1) * cols + c)) list.push({ a: 1, v: y0, lo: x0, hi: x1, s: -1 });
        if (r < rows - 1 && openIdx((r + 1) * cols + c)) list.push({ a: 1, v: y1, lo: x0, hi: x1, s: 1 });
      }
    }
    memory.faces = list; memory.faceTick = tick;
    return list;
  }

  function bounceAim(px2, py2) {
    let best = null;
    const tryFace = (a, v, lo, hi, side) => {
      const mx = a === 0 ? 2 * v - px2 : px2;
      const my = a === 1 ? 2 * v - py2 : py2;
      const ddx = mx - me.x, ddy = my - me.y;
      if (side !== 0) {
        const ms = a === 0 ? me.x - v : me.y - v;
        const ps = a === 0 ? px2 - v : py2 - v;
        if (ms * ps <= 0) return;
        if ((ms > 0 ? 1 : -1) !== side) return;
      }
      let t;
      if (a === 0) { if (Math.abs(ddx) < 1e-6) return; t = (v - me.x) / ddx; }
      else { if (Math.abs(ddy) < 1e-6) return; t = (v - me.y) / ddy; }
      if (t <= 0.06 || t >= 0.94) return;
      const ix = me.x + ddx * t, iy = me.y + ddy * t;
      if (a === 0) { if (iy < lo + 2 || iy > hi - 2) return; }
      else { if (ix < lo + 2 || ix > hi - 2) return; }
      const total = hyp(ix - me.x, iy - me.y) + hyp(px2 - ix, py2 - iy);
      if (total > 780) return;
      if (best && total >= best.total) return;
      const off = side === 0 ? 0 : side * 3;
      const jx = a === 0 ? ix + off : ix, jy = a === 1 ? iy + off : iy;
      if (!losXY(me.x, me.y, jx, jy, 3, 10)) return;
      if (!losXY(jx, jy, px2, py2, 3, 10)) return;
      best = { ang: Math.atan2(jy - me.y, jx - me.x), total: total };
    };
    tryFace(0, bR, 0, HH, 0);
    tryFace(0, W - bR, 0, HH, 0);
    tryFace(1, bR, 0, W, 0);
    tryFace(1, HH - bR, 0, W, 0);
    const faces = steelFaces();
    for (const f of faces) {
      tryFace(f.a, f.v, f.lo, f.hi, f.s);
      if (nowMs() > deadline) break;
    }
    return best;
  }

  let aimAngle = curTurret, fire = false, shotEta = 0, shotTarget = null;
  if (primary) {
    const h = H[primary.id];
    const scale = clamp(1 - (h ? h.err : 0) * 1.2, 0.4, 1);
    let delay = 0, sol = null, ang = 0;
    for (let it = 0; it < 3; it++) {
      sol = predictPoint(primary, delay, scale);
      ang = Math.atan2(sol.y - me.y, sol.x - me.x);
      const need = Math.abs(norm(ang - curTurret)) / turretRate;
      if (Math.abs(need - delay) < 0.015) { delay = need; break; }
      delay = need;
    }
    sol = predictPoint(primary, delay, scale);
    ang = Math.atan2(sol.y - me.y, sol.x - me.x);
    const ox = me.x + Math.cos(ang) * (myR + bR), oy = me.y + Math.sin(ang) * (myR + bR);
    const direct = pDist < 620 && losXY(ox, oy, sol.x, sol.y, 3, 9);
    let mode = direct ? 'direct' : null;
    let flight = hyp(sol.x - me.x, sol.y - me.y) / bs;

    if (!direct && maxB >= 1 && pDist < 500 && ready) {
      const b = bounceAim(sol.x, sol.y);
      if (b) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 380 && (primary.hp <= dmg * 2 || pInHill)) {
      const d0 = Math.max(1, pDist);
      const steps = Math.ceil(d0 / 8);
      for (let i = 1; i <= steps; i++) {
        const t = Math.min(i * 8, d0);
        const x = me.x + (primary.x - me.x) / d0 * t, y = me.y + (primary.y - me.y) / d0 * t;
        const ii = idxOf(x, y);
        if (ii < 0) break;
        const v = valIdx(ii);
        if (v === T.steel) break;
        if (v === T.brick) {
          const dr = arena.durability && arena.durability[(ii / cols) | 0];
          const dur = (dr && dr[ii % cols]) || 0;
          if (dur <= 1) { ang = Math.atan2(y - me.y, x - me.x); mode = 'brick'; flight = t / bs; }
          break;
        }
      }
    }

    aimAngle = ang;
    if (mode && ready) {
      const dd = Math.max(40, pDist);
      let allow = Math.atan2(((primary.radius || 18) + bR) * 0.9, dd);
      if (killShot) allow *= 1.7;
      const stepMax = turretRate * dt;
      const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
      if (Math.abs(norm(ang - after)) < allow) { fire = true; shotEta = flight; shotTarget = primary; }
    }
  }

  if (!fire && memory.breakPt && ready) {
    const bp = memory.breakPt;
    const ang = Math.atan2(bp.y - me.y, bp.x - me.x);
    aimAngle = ang;
    const stepMax = turretRate * dt;
    const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
    if (Math.abs(norm(ang - after)) < 0.09 && hyp(bp.x - me.x, bp.y - me.y) < 300) fire = true;
  } else if (!primary && !fire) {
    aimAngle = Math.atan2(hcy - me.y, hcx - me.x);
  }

  if (fire && shotTarget) {
    memory.stats.fired++;
    memory.pending.push({ id: shotTarget.id, tick: tick, hit: tick + Math.round(shotEta / dt) });
    if (memory.pending.length > 24) memory.pending.shift();
  } else if (fire) {
    memory.stats.fired++;
  }

  // ---------- radio ----------
  let say;
  const st = memory.stats;
  const myHillPts = hillOn && hill.scores ? Math.round(hill.scores[me.botId] || 0) : 0;
  const alliesInHill = hillOn ? allies.filter(a => hyp(a.x - hcx, a.y - hcy) <= hR).length : 0;
  const iInHill = hillOn && dHillMe <= hR;
  if (tick - memory.lastSay > 200) {
    if ((me.kills || 0) > memory.lastKills) {
      say = '收一个，下一位';
      memory.lastKills = me.kills || 0; memory.lastSay = tick;
    } else if (memory.shiftAt && tick - memory.shiftAt < 30) {
      say = '3转点，跟上新圈';
      memory.shiftAt = 0; memory.lastSay = tick;
    } else if (mustContest && !iInHill) {
      say = '敌快满分，我进圈断';
      memory.lastSay = tick;
    } else if (iInHill && hill.contested) {
      say = '1集火圈内';
      memory.lastSay = tick;
    } else if (kind === 'pickup' && critical) {
      say = '4让包，我撤补';
      memory.lastSay = tick;
    } else if (iInHill && alliesInHill === 0 && tick > 300) {
      say = '5顶圈，来援';
      memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 1.2) {
      say = '弹' + st.fired + '中' + st.hits + '点' + myHillPts;
      memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 1200) {
      say = '弹' + st.fired + '中' + st.hits + '点' + myHillPts + '血' + Math.round(me.hp);
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```