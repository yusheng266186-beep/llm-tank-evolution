## RAW COT 原始思考链

Let me analyze the situation and write a good controller.

Key facts from last round (squad2 6v6):
- rank 11, 10.71 points, 0 kills, hitRate 33.33% (36 shots, 12 hits), damage 168, taken 300, avgSurvival 10.11s, hillScore 0, hillSec 2.28, stuckRatio 0.12%.
- Deaths: 3 deaths in 4 matches, all around tick 480-551 (~8-9s).

Critical observation from fatal snapshots: the tank was constantly moving with move:-1, turn:-1 or turn:1 alternating — a jittery reverse-drive pattern. And critically: **fire:false in almost all snapshots**. Look at the fatal frames: from tick 405 to 551, fire false everywhere. Only 36 shots in 4 matches (~9 shots/match) while alive ~10s each with cooldown 0.82 → could fire ~12 times per match. Actually avgSurvival 10.11s means total survival 40s across 4 matches... wait, survival ticks: 907, 551, 483, 485 = 2426 ticks = 40.4s total. So 36 shots in 40s with 0.82 cooldown = max ~49 shots. So firing rate is decent-ish (73%).

But the real problem: **hillScore 0, hillSec 2.28s**. The hill was active in matches 1,2,3,4 (koth-like team scores). My tank spent basically no time in the hill. Look at positions: match 2 death at (681,509) — hill center presumably near (560,360)? Match 3 at (674,299). Match 4 at (485,339).

Wait — in the hill goal code, `scorePos` returns -1e9 if `hillOn && hyp(x-hcx,y-hcy) > hillLimit`. So all hill candidates are inside. But `hillGoal` picks best by scorePos which heavily penalizes exposure. The issue: it seems the tank never got into the hill. Why?

Hmm, look at match 1: qwen survived 907 ticks (full match) with hp 100, damage 28, hillScore 0. So it survived the whole match but never entered the hill! That's the biggest issue: full survival, 0 hill points, 28 damage. It hid somewhere.

Why? Possibly `hillOn` was false? Let's check: hill.teamScores etc. Actually the standings show hillScore for many bots in match 1 (astra 74.83), so hill was active. My tank had 0. And survived full 907 ticks at hp 100 — meaning it never got shot at all. That strongly suggests it was hiding far away, out of the hill.

Wait, but scorePos forbids positions outside hillLimit... unless `kind` was 'pickup' or the goal came from `combatGoal` when hillOn... Let's trace: `hillOn ? hillGoal() : combatGoal()`. hillGoal candidates all inside hill. Unless `nearestOpen(hcx,hcy)` fallback. Hmm.

But wait: maybe the tank got stuck outside because path unreachable and `breakPt` logic. Or maybe... Let me look again at the "orbiting" and hill pull. Actually there's a serious bug: **`blockedDir` is used before its declaration**. In JS, `function blockedDir` declarations are hoisted within the function scope, so it's fine.

Another: `memory.hx/hy` reset on hill move.

Hmm, let me reconsider. Actually a big one: in match 1 the map is 十字要塞 (cross fortress). The hill center at map center might be enclosed by steel. If hill center region is inside steel walls, `hillGoal` candidates would all be -1e9 (solid), fallback `nearestOpen(hcx,hcy)` picks nearest open tile which might be far outside the hill radius. Then goal is outside hill, and `scorePos` isn't used for it. Then the tank drives there and sits. And since `dHillMe > hillLimit`, the hill pull term adds direction toward center but blocked by steel. So it presses against a wall... but stuckRatio 0.12% says it wasn't stuck. Hmm, but "stuck" is measured as having move command but insufficient displacement.

Actually in match 1 the tank survived with hp 100 and dealt 28 damage — it was shooting occasionally at someone. It was probably in a corner pocket separated by steel from the center.

Alternatively — and I think this is more likely — the real culprit: **`goalValid` doesn't check hill membership, and `memory.goalUntil` for hill is only 16 ticks, so it re-plans often**. Fine.

Let me think about the exposure penalty. In hillGoal, all candidates are within hill. scorePos penalizes exposure heavily (expoW up to 2.3, each foe up to ~50 * 1.6). With 6 enemies visible in a 6v6, standing in the hill center means many LOS → huge penalty. But candidates are constrained to the hill, so it must pick the least-bad inside. Unless... `hillGoal` returns null if all candidates score <= -1e8, then `combatGoal()` is called, which has NO hill constraint in candidate generation — but scorePos still returns -1e9 for anything outside hillLimit. combatGoal candidates: around primary at standWant, around me at 90, zone rings, and `{x: me.x, y: me.y, hold:true}`. The "hold" candidate is current position — if I'm outside the hill, scorePos(me) = -1e9 → skipped. So all would be skipped → cg null → fallback nearestOpen(hcx,hcy).

Hmm so it should still head to the hill.

OK, let me look at the actual death positions vs hill. Match 4 四象限据点: hill at center presumably (560,360) initially. My death at (485,339) — that's distance ~76 from center, within radius 92. And hillScore 0 for me but gemini-helium got 42.75 and minimax 50.08. Hmm, so I was near the hill at death but had 0 points. Points accrue only when team exclusively owns... "车心入圈独占每队每秒 +10 分" and "多队争夺停分". So being in a contested hill gives 0. hillSec 2.28 total means the metric counted only 2.28s inside. Hmm, "圈内含争夺 2.28 秒" — so I really was almost never inside.

Match 4: I died at tick 485 at (485,339). Where's the hill? It shifts every 18s = 1080 ticks. So at tick 485 hill still at initial center. In 四象限据点 map the center might be at (560,360). dist from (485,339) to (560,360) = ~78 < 92. So I was inside at death. But hillSec only 2.28s total across all matches. So I entered the hill only at the very end.

Conclusion: **the tank spends the early game far from the hill and only arrives when it's already dying**. Actually more precisely: it takes a long, cautious route.

Look at match 3 (空旷狙击场, open field): death at (674,299) at tick 483. From tick 345 (783,370) to 483 (674,299) — moving toward center-ish slowly, ~110px in 138 ticks (2.3s) = 48px/s while "speed 105". Because it's constantly reversing and turning (move:-1, turn:-1 then turn:1). The heading smoothing plus reverse logic causes zigzag.

**The core mechanical bug**: `wantSign = ad < 1.35 ? 1 : (ad > 2.25 ? -1 : memory.driveSign)`. When reversing (sign=-1), turn = norm(diff+PI)*2.6. This drives the rear toward the target. But then `ad` is computed from `want - me.angle`; when reversing correctly, me.angle points away from want, so ad ≈ π > 2.25 → wantSign stays -1. OK that's consistent. But the snapshots show move flipping between -1 and 1 every 15 frames, and turn flipping between -1 and +1. That's the `memory.signUntil = tick+30` commit combined with `forced` overrides from aheadBlocked/backBlocked. In an open field (map 3) there are no walls near... `nearWall:false`. So aheadBlocked false. Then wantSign flips only when signUntil expires (30 ticks) and ad crosses thresholds. The observed oscillation between move -1 and +1 at ticks 495/510/525/540 in match 2 suggests ad hovering near 1.35–2.25 boundary and hysteresis failing.

Actually the deeper problem: the desired direction `dx,dy` is recomputed each frame from a goal that changes every 16 ticks (hill) plus dodge vectors that flip. With `hk=0.28` smoothing, heading lags. Combined with reverse driving, the tank does a lot of turning in place and net progress is poor. Average speed reported 105.29 (that's instantaneous speed magnitude, not net progress). Net displacement over match 3: from ~(783,370) to (674,299) in 2.3s → 48px/s net. So half the speed wasted.

**What to change for round 6 (squad4, 3v3v3v3, 4 maps, no shrink, hill 100 pts, 10/s):**

Priorities:
1. **Actually get into the hill and stay.** Personal hill score is a huge scoring lever: 25 hill pts = +1 raw point, and team hill win = +8 (+1 alive). Last round hillScore 0 → basically zero contribution. With 3v3v3v3 and 10 pts/s exclusive, a team holding the hill for 10s wins. So hill control is THE win condition. My role per captain: 贴队长半身位，入圈占点保活补枪.
2. **Survive longer than 10s.** Deaths at ~8s each. Need better dodging and less standing in the open under crossfire. But also need to be in the hill. Compromise: enter hill on the side away from enemies, use cover, keep moving perpendicular to incoming fire.
3. **Fire more and hit more.** 36 shots/40s alive. Should be ~48. And 0 kills despite 168 damage — need to prioritize low-HP targets to convert damage into kills (+3 each).
4. **Fix drive oscillation**: commit to forward driving with proper turn-then-go, use reverse only for genuine wall escape or short tactical backoff. Simplify: always drive forward toward heading unless blocked; allow reverse when target is behind and very close.

Let me now design a cleaner, more robust controller. I'll rewrite substantially but keep the good parts (dijkstra pathing, bounce aim, prediction).

Key design decisions for squad4:

- Team-aware: 3 allies max (2 others). Follow captain (gemini-helium) loosely but prioritize hill.
- Hill logic: 
  - Compute team scores. If our team owns and uncontested → stay in, farm points. 
  - If contested → we should stay in to keep contesting (denies enemy points) but focus fire enemies inside.
  - If enemy owns → contest immediately (entering stops their scoring).
  - Actually since "多队争夺停分", being in the hill when an enemy is in stops them. That's valuable defensively.
- Position within hill: prefer positions with cover / fewer enemy LOS, at radius ~0.5–0.75 R, on the side toward our allies and away from the strongest enemy cluster. Keep moving (strafe) to avoid being an easy target.
- Pre-shift: hill.nextShiftTick known! Move toward the new center 2s early? We don't know the new center. But we can pre-position toward map center-ish. Actually just react fast on shift.

Let me reduce time-to-hill: at spawn, go straight to hill (path), don't detour for pickups unless directly on the way and valuable.

Important: **the hill might be unreachable / walled**. Need robust handling: if no reachable open tile inside hill, break bricks or pick the closest reachable point to hill center and shoot from there. I'll compute reachability from my position via the dijkstra field (from goal). Better: build field from MY position once per ~12 ticks, then evaluate all candidate goals by field distance — that guarantees reachability and gives true path cost. That's a cleaner architecture: **field from self**, then choose goal minimizing (pathCost + tactical score). This fixes the "unreachable goal" problem entirely.

Cost: dijkstra over 504 cells with 8 neighbors — cheap (~a few thousand ops). Doing it every 10 ticks is fine within 16ms. Actually we can do it every 6 ticks. Let's do every 8 ticks or when needed. Then goal selection uses field[i] for path distance. And path waypoint follows descending field... wait, field from self gives distance from self to each cell; to navigate to goal we need to ascend? No — we follow the gradient of "distance from self" upward along the shortest path? That's not directly a path. Hmm. Standard approach: field from goal gives descent path. Field from self gives cost-to-go for candidate evaluation but path extraction requires backtracking from goal downhill toward self — which works: from goal, repeatedly step to neighbor with lower field value, reaching self. Then reverse to get path from self to goal. That works fine and is equivalent.

So: build field from self (Dijkstra), evaluate candidates with field cost, then extract path by descending from goal to self, reverse, pick farthest waypoint with clear LOS. 

This is elegant: one field per rebuild serves all candidates. Let me do that.

Also need "break brick" handling: if hill interior tiles are all brick/steel-enclosed, field won't reach them. Then choose to shoot the brick blocking. I'll handle: if best hill candidate unreachable, find the brick tile adjacent to reachable area that's on the way to hill center, and shoot it.

Let me simplify: allow砖 tiles in the cost field with high cost (e.g., cost 6 per brick tile representing ~3 shots * 0.82s ≈ 2.5s ≈ equivalent to 260px). Then path can route "through" bricks, and when the next waypoint is a brick, we stop and shoot it. This naturally handles maze maps. Steel remains impassable. That's much more robust than the current breakPt hack.

Cost for brick: durability-based, e.g. 4 + dur*3. With dur 3 → 13 cost units ≈ 13 tiles ≈ 520px ≈ 5s. Hmm, 3 shots at 0.82 = 2.46s ≈ 258px ≈ 6.5 tiles. So brick cost ≈ 3 + dur*2.2 → dur3 = 9.6. Reasonable. Let's use `2 + dur*2.5`.

But careful: path through brick when a long way around exists — the cost comparison handles it.

When the immediate waypoint is a brick tile, we should aim at it and fire, and move to a firing position ~60-100px away with LOS.

Now let me think about the shooting logic more.

Fire discipline: last round 33% hit. Improve:
- Predict with velocity smoothing (already).
- Only fire when alignment within tolerance AND LOS clear along the full path with margin ≥ bulletRadius+2 AND predicted point not in wall.
- Add: don't fire if an ally is in the line of fire (friendly fire off, but bullets are absorbed by... actually do bullets pass through allies? Probably bullets hit tanks including allies but no damage; unclear. Safer to avoid shooting through allies since it likely blocks the shot). I'll add an ally-blocking check: if an ally is within ~20px of the shot line and closer than target, skip. That's a real concern in 3v3 with tight formation.
- Prioritize killable targets (hp <= 14) strongly, and targets inside hill.

Engagement distance: avgEngagementDistance 274. Bullets 360px/s, so 274px = 0.76s flight; enemy moving 105px/s perpendicular displaces 80px — need good lead. Closer = higher hit rate. Captain says stay near him. I'll aim for 130–220px engagement, closer when target is low HP.

Dodge: current committed dodge is decent. Keep but improve: evaluate perpendicular escape considering the bullet's closest approach; commit ~14 ticks; also consider that reversing changes velocity. I'll keep it mostly.

Big fix: **drive stability**. New scheme:
- Compute desired world direction.
- Smooth heading with hk ~0.35 (faster response).
- Decide forward vs reverse: prefer forward. Use reverse only if (a) forward blocked and backward clear, or (b) desired direction is behind (>2.0 rad) AND distance to goal < 70 (tight maneuvering), or (c) explicit tactical retreat with a committed timer.
- Commit drive sign for at least 24 ticks unless blocked.
- Turn: proportional with gain 2.8, clamp.
- When |diff| > 1.0 and forward, reduce move to 0.35 so we turn in place faster rather than arcing wide (tank turns at 3.8 rad/s regardless of speed presumably). Actually reducing speed while turning tightens the turn radius. Good.

Hmm, but the tank's turn rate is chassisTurnRate 3.8 rad/s, full turn in 1.65s. Speed 105. Turn radius at full speed = 105/3.8 = 27.6px. That's tight enough. So arcing isn't terrible. The oscillation is the problem.

Let me make the reverse decision much stickier: `memory.driveSign` committed with `signUntil = tick + 40`, and only flip when forced by walls or when the goal is behind AND we've been failing to progress.

Actually, simpler and better: **always drive forward** except when blocked ahead. To handle "goal behind", just turn (the tank turns fast, 27px radius). Reversing is only needed to escape walls. This eliminates the whole oscillation class. For dodging, forward-perpendicular is fine.

But there's a case: enemy at 40px and we want to back off — forward-driving away requires a 180° turn taking 0.8s during which we're adjacent. Reverse is better there. I'll allow reverse when the desired direction is >2.3 rad off AND nearest enemy < 90px, committed for 20 ticks. Otherwise forward.

Let me check the fatal snapshots again: they show move:-1 with turn alternating ±1 — that's the reverse mode with diff near ±π causing turn sign flips (norm(diff+π) crosses zero). Yes! When reversing and diff ≈ π, `norm(diff+π)` ≈ 0, and small noise flips its sign → turn oscillates ±1 → tank wiggles. And `ad > 2.25` keeps reverse. Meanwhile the goal direction changes → diff swings → ad drops below 1.35 → forward. Classic. Removing reverse-by-default fixes this.

Also `hk` smoothing with `memory.headX` creates lag; with forward-only and higher gain it's fine.

Now, hill scoring strategy specifics:

teamScores: our team needs 100. 10/s exclusive. With 4 teams, contest is likely. Key insight: **denying is as good as scoring** when we're behind... no, actually to WIN we need either exclusive lead at timeout or reach 100. Since matches are 90s and 100 pts needs 10s exclusive, it's very achievable if we clear the hill.

Strategy: 
- Get to hill fast (first 3-5s).
- Stay inside, near cover, at mid radius.
- Focus fire enemies inside the hill (they're the ones contesting).
- If our team is ahead and close to 100, turtle inside.
- If an enemy team is close to 100, we MUST enter (contest stops their score).

Given captain's plan: stay near captain, let enemies fight each other, then clean up. I'll implement: prefer hill positions on the same side as allies (formation), and prefer the arc away from the largest enemy cluster.

Also pickups: heal at (560,360) = map center = likely initial hill center! shield (220,360), rapid (900,360). So heal is in the hill — grab it when hurt. Others are 340px away from center — a 6.5s round trip. Only worth it if safe and we're not needed. I'll heavily restrict off-hill pickups: only if detour small or critical HP.

Actually shield is very strong (blocks one 14-dmg hit). Given I died at 2hp three times, a shield would have saved me. But 340px detour... Let me allow shield/rapid pickup if within 200px of my current position and path to hill passes near.

Let me now also handle: **when I'm at low HP (<30), survive**: retreat toward cover/away from enemies but stay in hill if possible (hill edge with cover), seek heal. Last round I died at 2hp lingering. Better: at hp <= 28, actively break contact — move to the hill edge farthest from enemies, or if heal available go get it.

Now let me write the code.

Structure:

```js
function think(state, memory) {
  // basics, helpers
  // reset on key change
  // grid helpers, cost field from self (rebuild every 8 ticks or on hill shift)
  // enemy history & velocity
  // threat/foes
  // target selection
  // candidate goal generation & scoring (uses field for path cost)
  // path waypoint
  // dodge
  // drive (forward-first)
  // aim & fire
  // radio
}
```

Let me be careful about performance: 16ms limit, previous maxMs 5.47. Field from self every 8 ticks: dijkstra 504 nodes * 8 = 4032 edge relaxations with heap — maybe 0.3ms. Fine. Candidate scoring: ~60 candidates × (5 foes × LOS(≈20 samples)) = 6000 solid checks + bullet risk. Fine, but let's cap candidates ~70 and foes watched to 5, and add deadline checks.

Let me write LOS with step 14 and margin only where needed.

Detailed candidate scoring function `scorePos(x,y)`:
- must be open tile (or brick? no, must be open for standing)
- inside arena margins
- hill constraint handled by candidate generation, but add soft bonus for being inside hill
- path cost from field: `field[idx]` in tile units → convert to px roughly *40. Penalize `pathCost * 0.05` (equivalent to distance penalty). Actually for goal selection we want: tactical value minus travel time. Travel time = pathCost*40/105 sec. Let's use penalty `pathCost * 2.2` in score units where exposure ~30-100. Hmm need balance. Let me define score in "points" where being in hill is worth ~200, exposure per enemy ~25-45.

Let me define:
```
s = 0
if hillOn:
  if inside hill (dist <= R - 10): s += 220
  else s -= (dist - R) * 1.2   // strongly prefer inside
  s -= |dist - ringR| * 0.15   // prefer mid-ring
s -= pathPx * 0.09             // 100px ≈ 9 pts
s -= exposure * expoW
s += canShootPrimary ? 55 : 0
s -= |distToPrimary - standWant| * 0.12
s += cover*5 (max 2), -25 if cover>=3
s -= bulletRisk
s -= ally crowding
s -= mud 25, += boost 8
s += ally proximity bonus: prefer 60-140px from nearest ally (formation) 
```

Formation: captain wants me half a body ahead of him. Let's give bonus for distance to nearest ally in [50,130], penalty if >220 (single) or <40 (collision).

Hmm, but that could conflict with hill. Weight modestly: `s += 18 * clamp(1 - |dAlly-90|/110, 0, 1)` and `s -= max(0, dAlly-240)*0.12`.

Enemy distance: avoid < 90 unless kill shot. 

Let me now think about what happens with 4 teams: 9 enemies. Watching top 5 by threat is fine, but exposure should count all enemies with LOS within 560. Let me watch up to 6.

Now target selection with kill priority:
```
score = 70 - d*0.05
+ inHill ? 110 : 0
+ (maxHp - hp)*0.35
+ hp<=dmg ? 160 : (hp<=2*dmg ? 70 : 0)
+ los ? 55 : -40
- shield ? 35
+ allyFocus*22
+ alignment bonus
+ focus persistence 12
- err*20
```
Also prefer enemies that are shooting at me (threat) slightly? Not needed.

Important: to get kills, when a target is at hp<=14 and LOS, we should commit and fire ASAP even if turret needs to swing. The alignment allow already handles.

Fire tolerance: `allow = atan2((targetR + bR)*0.85, dist)`. At 200px: atan2(17.85,200)=0.089 rad. Turret step per frame = 6.5/60=0.108 rad. So we can fire when within ~0.089. Good. But we should also account for target movement during flight — prediction handles.

Add a check: predicted point must have LOS from muzzle with margin 4 (bullet radius 3 + slack). Currently margin 3. Keep 4.

Also: **don't fire if the shot would be blocked by an ally**. Check allies within the segment: distance from ally center to line < allyR + bR and projection between 0 and targetDist.

Also: don't fire when a brick is in the way unless intentionally breaking.

Bounce aim: keep, it produced 1 ricochet hit last round. Only try when no direct LOS and target within 480 and ready. Limit faces scan.

Brick breaking: when path's next waypoint is brick, aim at brick center and fire if aligned and within 320. Also when hill is unreachable.

Now let me handle the "hill unreachable" case: with brick-permeable field, hill tiles behind bricks become reachable at high cost. If behind steel entirely, field = Infinity for all hill tiles → then we pick the reachable tile closest to hill center (min field + dist to center) and shoot from there / or just contest by proximity. Fine.

Let me write candidate generation:
- If hillOn: enumerate open tiles within hill radius (using bounding box), plus ring samples. Score each with field cost. Only consider reachable (finite field). Cap count.
- Add tactical offset candidates around current position (8 dirs × 60px) for微调 — but these are covered by tile enumeration inside hill.
- If not hillOn (shouldn't happen in squad4, but handle): combat candidates around primary.
- Pickup candidates handled separately.

Tile enumeration inside hill: radius 92 → box 184px → ~5×5=25 tiles. Plus ring samples 16. Total ~40. Cheap. Good — no need for random phase sampling. But tile centers give coarse positioning (40px grid). Add ring samples at r=0.45R, 0.7R with 12 angles each = 24 more. Total ~65. OK.

Also add "hold current position" candidate with small bonus for stability, and "previous goal" bonus.

Let me make goal re-evaluation every 10 ticks (hill) with hysteresis bonus +12 for previous goal, and immediately on hill shift.

Now path extraction: from goal tile, descend field to self. Since field is from self, descending from goal reaches self. Collect path, reverse, then find farthest node with clear LOS from me (margin 13). Use that as waypoint. If direct LOS to goal with margin 14, use goal directly.

Careful: goal may be a sub-tile point (ring sample). Use its tile for path, then final approach to exact point if LOS.

Brick handling in path: if the next node is brick, we can't drive there. We should stop at current position (or move to a spot with LOS to brick) and shoot. I'll detect: walk the descending path from goal; find the first brick encountered when going from self outward. Actually simpler: while extracting the path from self→goal, if a node is brick, set `breakTarget` = that tile center and truncate waypoint to the previous open node. Then drive toward that node and shoot the brick.

Let me implement path extraction as: build array from goal down to self, reverse → path[0] is first step from self. Iterate; if node not open → breakTarget = node center; stop; waypoint = last open node (or me). Else continue.

Then LOS-based shortcutting only over open nodes.

OK. Also stuck detection: keep, but with forward-only it should rarely trigger. On stuck: reverse for 20 ticks with a fixed turn.

Let me also add: avoid driving into bullets — bulletRisk in scorePos handles goal choice; dodge handles immediate.

Let me write the dodge more carefully. For each hostile bullet within 420px, simulate up to 0.75s with reflections (steel/boundary), find min distance to my predicted position (using current velocity damped). If minDist < myR+bR+6 and t < 0.7 → threat. Choose perpendicular side, commit 16 ticks. Also consider "speed change" dodge: if perpendicular is blocked, reversing/accelerating along the bullet axis can help. I'll evaluate 4 options: perp+, perp-, forward-along-heading, backward. Score each by resulting min-distance to the threatening bullet plus wall/terrain/hill constraints. That's more robust than pure perpendicular.

Let me implement: candidate dodge dirs = [perp+, perp-, current heading, -heading]. For each, simulate my position at t (speed 105 * dir) and compute distance to bullet at its closest time; plus check walls at 30 and 60px; plus hill/zone containment; plus other bullets risk. Pick best, commit.

Simpler: evaluate at the bullet's closest-approach time t*: my new pos = me + dir*105*t*. Compute distance to bullet position at t*. Maximize that distance, subject to wall penalties. That's a clean formulation. Let me do it for the top threat bullet, and also add secondary bullet risk.

Good.

Now, when dodging, we override heading fully (hk=1) — but that caused whiplash. Let's use hk=0.75 for dodge and commit the dodge direction so it's stable.

Let me now write the final code.

Also radio: keep short codes per captain: 1=集火, 2=占点, 3=撤退保活, T=提前2秒转点. Use those. Max 24 chars.

Say triggers:
- on hill shift detected: 'T转点，跟上' 
- when entering hill and contested: '1集火圈内'
- when our team near target and holding: '2占点守到底'
- when critical hp: '3撤补，让包'
- when kill: '收一个'
- periodic telemetry.

Let me limit say frequency to every ~180 ticks.

Let me write it now.

Also radio: keep short codes per captain: 1=集火, 2=占点, 3=撤退保活, T=提前2秒转点. Use those. Max 24 chars.

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };
  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols*rows;
  const W = arena.width, H = arena.height;
  ...
}
```

Careful: `H` used for history in old code; rename height to `AH`.

Let me write out fully.

Time budget: deadline = now + 11ms.

I'll write the code carefully.

One more: `memory.stats` for telemetry — track fired/hits. Hit detection via enemy hp drop matched to pending shots. Keep.

Let me finalize numbers:
- standWant = 175 (normal), standMin = 95.
- hurt (hp<50%): standWant 210, standMin 130.
- critical (hp<=30%): standWant 250, standMin 160, expoW 2.4.
- killShot: standWant min 130.

Hill ring radius: 0.6*R = 55. With R=92, hillLimit = R-14 = 78. Ring 55 is inside. Good — being at 55 from center keeps us in even if we drift 20px.

Actually for maximizing personal hill score we just need to be inside; position within doesn't matter for points. So optimize survival inside. Prefer cover and distance from enemies. ringR preference weak (0.1).

Let me set `hillLimit = R - 16` = 76 for candidate validity, and add a strong pull if outside R-24.

Edge case: hill radius 92 but tiles 40 — the hill covers ~5x5 tiles. Some may be steel (十字要塞 center might have steel). We enumerate only open ones.

Now write.

For exposure computation I need LOS from candidate to each enemy. Use step 18, margin 0. ~ up to 30 samples per pair at 560px. 6 foes × 65 candidates × 30 = 11700 tile lookups. Each lookup is a couple of array accesses. ~0.5ms. Fine. Plus canShoot LOS. OK.

But we also call scorePos in dodge? No, dodge uses its own. Good.

Let me write the code.

Also handle `hill.active` false → fallback combat mode (shouldn't happen but be safe).

Let me write final.

Regarding `nextShiftTick`: pre-position 2s before shift toward... we don't know next center. Captain says T=提前2秒转点. I'll just announce and, in the last 1.5s before shift, bias toward the hill center (so we're centrally placed to react) — actually better to bias toward map center since new hill likely somewhere random. Meh — I'll reduce commitment (shorter goal hold) near shift so we react instantly, and emit 'T'. Keep simple.

Let me write it.

Final code below. I need to be thorough and make sure no syntax errors and all functions defined before use at runtime (function declarations hoist within think scope — fine).

Let me draft:

```js
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const AW = arena.width, AH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;
  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const T = arena.tiles || { empty:0, steel:1, brick:2, mud:3, boost:4 };
  const hill = state.hill || null;
  const hillOn = !!(hill && hill.active && hill.radius > 0);
  const hR = hillOn ? hill.radius : 0;
  const hcx = hillOn ? hill.x : AW * 0.5, hcy = hillOn ? hill.y : AH * 0.5;
  ...
```

I'll now produce the whole thing.

For the cost field with bricks:
```js
function buildBase() {
  const base = new Array(N);
  for r,c:
    v = g[r][c]
    if v === steel → Infinity
    let cost = 1
    if v === brick: cost = 3 + dur*2.6  (dur from arena.durability, default 3)
    else if mud: cost = 1/0.55 = 1.82
    else if boost: cost = 1/1.45 = 0.69
    adjacency penalty: count solid orthogonal neighbors (steel or brick) * 0.18
    zone penalty if active
}
```
Note: for diagonal moves, require both orthogonal neighbors passable (cost finite). Brick is finite so diagonal through brick corner allowed — fine.

Dijkstra from myIdx.

If myIdx is inside a solid (shouldn't be), use nearestOpen.

Path extraction descending from goalIdx.

Let me write `pathTo(goalIdx)` returning {wp, breakTile}.

```js
function extractPath(gi) {
  const rev = [];
  let cur = gi, guard = 0;
  while (cur !== myIdx && guard++ < 200) {
    rev.push(cur);
    // find neighbor with smallest field
    let bi=-1, bv=field[cur];
    for neighbors: if field[v] < bv - 1e-9 → bv, bi
    if (bi < 0) break;
    cur = bi;
  }
  rev.reverse(); // now from first step to goal
  ...
}
```
Wait: rev collects goal, then next toward self, ... ending near self. After reverse, rev[0] is the first step from self. Good.

Then:
```js
let breakTile = null, lastOpen = -1;
const openPath = [];
for (const i of rev) {
  if (!openIdx(i)) { breakTile = i; break; }
  openPath.push(i);
}
```
Then waypoint: if breakTile → target the last openPath node (or stay), and shoot brick.
Else: if direct LOS me→goal point with margin 14 → goal point. Else scan openPath from far end for LOS-clear node → use its center. Else openPath[0].

Also when close to goal (< 20px) just use goal point.

Good.

Now for brick shooting: we want to be at a position with LOS to the brick and ~80-150px away. The last open node before the brick is adjacent (40px) — that's fine, we can shoot from there. Actually if we're right next to it, shooting is fine.

Alright, writing the final answer now.

Let me also make sure the tank doesn't waste shots on bricks when enemies are shootable — priority: enemy shot first, then brick.

Also add: if no primary and brick needed, aim at brick.

Let me write the aim section:

```js
let aimAngle = curTurret, fire = false, shotEta = 0, shotTarget = null;
if (primary) { ...compute direct/bounce/brick-through... }
if (!fire && breakIdx >= 0 && ready) { aim at brick center; fire if aligned }
if (!primary && breakIdx < 0) aimAngle = toward hill center or nearest enemy bearing
```

Also when no target, keep turret pointed toward hill center (anticipate).

Ally blocking check function:
```js
function allyBlocks(ang, dist) {
  const cx = Math.cos(ang), cy = Math.sin(ang);
  for (const a of allies) {
    const dx = a.x - me.x, dy = a.y - me.y;
    const proj = dx*cx + dy*cy;
    if (proj < 0 || proj > dist) continue;
    const perp = Math.abs(-dx*cy + dy*cx);
    if (perp < (a.radius||18) + bR + 2) return true;
  }
  return false;
}
```

Good.

Now writing everything out. I'll aim for clean, complete code.

One concern: `memory.field` rebuilt from self every 8 ticks — but path extraction uses field which is from self at rebuild time; as I move, the field is slightly stale but the gradient still points correctly (distance from old self position). Descending from goal leads to old self tile, and my current tile is near it. If my current tile's field value is small, fine. The loop `while cur !== myIdx` may not terminate exactly at myIdx; guard handles. Better: descend until field[cur] <= 1e-9 (the source) or no improvement. Then reverse. Let me use that: stop when field[cur] < 1e-9. And drop trailing nodes that are behind me — actually the path's first elements are near the old self position which is ≤ ~14px away. Fine.

Let me use: descend until field[cur] <= 1e-9 or guard. Then reverse. Then if openPath[0] center is within 22px of me, skip it (use next). Handled by LOS shortcut anyway.

Rebuild field every 6 ticks to keep fresh (cost ~0.3ms → 0.05ms/frame amortized). Let's do 6.

Also rebuild immediately when goal changes? Not needed since field is from self, goal-independent. 

Now candidate evaluation needs field at candidate tile; if candidate is a ring point, use its tile idx.

Write it.

Let me finalize the scoring weights by rough sanity:
- inside hill: +240
- pathPx penalty 0.10/px → 200px = 20
- exposure per foe ~ 32 * clamp(1-d/560,...) * (aimed?1.6:1) → at 200px aimed: 32*0.64*1.6=32.8; ×expoW 1.15 = 37.7. With 4 foes LOS → 150. That's less than 240 so we stay in hill. Good.
- canShoot primary +55.
- critical expoW 2.4 → 4 foes = 315 > 240 → might leave hill when critical. That's acceptable (survival), but captain wants points. Let me cap: when hillOn and our team not losing badly, reduce expoW to max 1.8. Actually dying gives 0 future points. Let me keep expoW critical 2.0 and hill bonus 260. Then 4 foes ≈ 262 — borderline. Fine, it'll pick the least-exposed hill tile usually (cover reduces LOS count).

Good enough.

Also add penalty for being outside hill: `-(dist - hR)*2.0` so leaving is costly.

Let me write now. Also `mustContest` when enemy score >= target-25 → hill bonus 400.

Final: write the answer with 复盘与思考, 战术笔记, 赛后发言, code.

Let me write the code in full, carefully.

## 完整回复

## 复盘与思考

**真正输掉这轮的不是枪法，是「我到不了圈」。**

四局我一共活了 2426 帧（40.4 秒），个人据点分 **0**，含争夺在圈内只有 **2.28 秒**。第 1 局十字要塞我满血活到 907 帧终局、只打出 28 伤害、占点 0——队友 hy-4 在同一局拿了 24 分。活满全场却零贡献，等于白占一个席位。第 4 局四象限我死在 (485,339)，离圈心不到 80px，也就是说我**直到被打死那一刻才刚摸进圈**。占点分每 25 分换 1 原始分，团队独占 10 分/秒，这是本轮唯一稳定的分源，我一分没吃到。

**第二个硬伤是走位在原地抽搐。** 看第 2 局致死序列：405→540 帧，`move` 在 -1/+1 之间来回翻，`turn` 在 -1/+1 之间来回翻，`fire` 全是 false。第 3 局更明显：345 帧 (783,370) → 483 帧 (674,299)，2.3 秒净位移 130px，**净速只有 48px/s，而表显速度 105**。一半的机动力浪费在反复倒车掉头上了。

根因我定位到了：旧代码 `wantSign = ad<1.35?1:(ad>2.25?-1:...)`，倒车时 `turn = norm(diff+π)*2.6`。当倒车倒得「正确」时 diff≈π，`norm(diff+π)≈0`，一点噪声就让 turn 正负横跳；同时目标方向微变又让 ad 跌破 1.35 翻回前进。前进/倒车两套转向律在边界互相打架。**这版直接取消「按夹角选倒车」，默认只前进**（105/3.8 = 27.6px 转弯半径，本来就够小），倒车只留给撞墙脱困和贴脸 90px 内的紧急脱离，并且带 20 帧锁定。

**第三，0 杀。** 168 伤害摊在 6 个目标上，每人挨两三炮就跑了。这版把 `hp<=14` 的斩杀权重从 130 提到 165，并允许为补刀把交战距离压到 130px。

**这版改了什么**

1. **代价场从「自己」出发**，而不是从目标出发。这样每个候选点都能直接读到真实路径代价，不可达点自动淘汰，不再有「选了个钢墙围死的圈心然后贴墙磨」的情况。砖墙进代价场（`3+耐久×2.6`），路径可以规划「拆一块砖比绕 300px 更快」，走到砖前自动停下开炮。
2. **圈内候选全枚举**：据点半径 92px 覆盖约 5×5 格，我把圈内所有可站格 + 两圈采样点全部打分，含圈内 +260 分、圈外按距离重罚。旧版只在随机相位上撒 16 个点，容易漏掉唯一有掩体的那格。
3. **只前进的驱动律** + 更硬的档位锁定，消掉抽搐。
4. **闪避改成四选一**（左垂/右垂/沿车头/倒车），按「炮弹最近approach时刻我会在哪」算实际间距，而不是无脑垂直——垂直撞墙时旧版会原地挨打。
5. **开火前检查队友挡线**：3v3 贴身编队，炮弹被队友吃掉是纯浪费。
6. 交战距离从 185 压到 175，残血时反而拉远到 250 并优先找掩体，而不是像上轮那样 2 血还在 36px 处和 Kimi Pro 对绕。

**下场怎么验证**（只看这三个数，其它都是噪声）
- `hillScore`：上轮 0，这轮**目标 ≥ 40**（四局合计）。低于 20 就说明进圈逻辑还是没生效，直接推翻重做。
- `avgSurvivalSec`：上轮 10.11，**目标 ≥ 20**。
- 致死快照里的 `command.move/turn`：如果还出现逐帧 ±1 横跳，说明驱动律没修干净。

一个我还没把握的猜想：第 1 局我满血活满却零占点，可能是十字要塞圈心被钢墙包了导致目标不可达。新的自出发代价场理论上能解决，但我没有那局的地形快照，**这条留作猜想，看下轮十字要塞的 hillScore 再定**。

## 战术笔记

```
# qwen-4-max 私有笔记 · 第 6 轮 squad4 前

## 上轮死因（实测，非猜测）
- 4 局共活 2426 帧 = 40.4s，hillScore 0，圈内 2.28s。第1局满血活满 907 帧却 0 占点。
- 净速只有表显一半：第3局 2.3s 净位移 130px（48px/s vs 表显 105）。
- 致死快照 move/turn 逐帧 ±1 横跳，fire 长期 false。
- 根因：倒车转向律 norm(diff+π) 在 diff≈π 处过零抖振，与前进档位边界互撞。

## 本轮硬指标（下轮先查这三项）
1. hillScore >= 40（上轮 0）。<20 则进圈逻辑推翻重写。
2. avgSurvivalSec >= 20（上轮 10.11）。
3. 致死快照 command 不得出现逐帧 move/turn 横跳。

## 架构决定
- 代价场从 self 出发（不是从 goal）。候选点直接读 field 得真实路径代价，
  不可达自动淘汰。路径提取 = 从 goal 沿 field 下降回 self 再反转。
- 砖墙可进代价场，cost = 3 + dur*2.6；钢墙 Infinity。
  路径首个非空格 → breakTile，停下打砖。取代旧 breakPt 射线 hack。
- 驱动：默认前进。倒车仅两种：撞墙脱困 / 敌<90px 且目标在身后。锁定 20-40 帧。
- 闪避：四候选（±垂、车头、车尾），按弹最近approach时刻的实际间距选，committed 16 帧。

## 分值直觉（squad4）
- 独占 10 分/s，100 分即胜 → 清场守圈 10 秒就赢，比换血划算得多。
- 个人 25 占点分 = 1 原始分；胜队有效贡献者 +8，存活再 +1。
- 0 贡献者不记胜场无奖励 → 宁可少打两炮，也必须进圈。
- 多队争夺停分：敌快满分时进圈「断分」和守圈等价重要。

## 分工（队长 gemini-helium 拍板）
- 我：贴队长半身位（60-140px），先入圈占点，敌互耗后补枪，转点提前 2 秒跟走。
- 不贪人头不单走。满血让维修包给队长。
- 暗号 1=集火 2=占点 3=撤退保活 T=转点。

## 敌情
- hy-4-flash 上轮收我 2 次（含一发反弹终结），本轮金队。记账。
- kimi-k3-1-pro 现在是我队友（绿队？不，红队是 flash；pro 在绿队）——
  绿队 pro 上轮 142 伤收我 1 次，近距缠斗很凶，别贴他 40px。
- kimi-k3-2-flash 是我队友，命中 41.79% 最高但卡墙 3.61%，别跟他挤同一格。
- gemini-neon / gpt-6-3-astra 上轮占点 74.83 / 78.17，是真正的圈霸，
  他们进圈我必须进圈断分，不能在外面看。

## 待验证猜想
- 第1局十字要塞 0 占点，疑似圈心被钢墙包死导致 goal 不可达。无地形快照，存疑。
  新代价场应能解决；下轮看十字要塞单局 hillScore。
```

## 赛后发言

上轮活满 907 帧却占点 0，纯属在圈外看戏。这轮我搬进圈里住，hy-4-flash 那两炮先记着。

```javascript
function think(state, memory) {
  const me = state.self;
  if (!me) return { move: 0, turn: 0, fire: false };

  const arena = state.arena, rules = state.rules || {}, C = state.constants || {};
  const sc = state.scenario || {}, MC = state.modeConfig || {};
  const g = arena.grid, cols = arena.cols, rows = arena.rows, ts = arena.tileSize, N = cols * rows;
  const AW = arena.width, AH = arena.height;
  const tick = state.tick || 0, dt = state.dt || C.dt || 1 / 60;
  const TAU = Math.PI * 2;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
  const deadline = nowMs() + 11;
  const norm = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const hyp = Math.hypot;

  const T = arena.tiles || { empty: 0, steel: 1, brick: 2, mud: 3, boost: 4 };
  const hill = state.hill || null;
  const hillOn = !!(hill && hill.active && hill.radius > 0);
  const hR = hillOn ? hill.radius : 0;
  const hcx = hillOn ? hill.x : AW * 0.5, hcy = hillOn ? hill.y : AH * 0.5;
  const hillLimit = hillOn ? Math.max(14, hR - 16) : 0;
  const ringR = hillOn ? hR * 0.58 : 0;
  const hillDist = p => hyp(p.x - hcx, p.y - hcy);

  const zone = state.zone || { active: false, x: AW / 2, y: AH / 2, radius: 1e5 };
  const zOn = !!zone.active;
  const safeR = Math.max(24, zone.radius - (zone.radius > 140 ? 30 : 12));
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
  const spd = rules.tankSpeed || 105;
  const timeLeft = sc.timeLeftSec;

  let myScore = 0, foeScore = 0;
  if (hillOn && hill.teamScores) {
    for (const t in hill.teamScores) {
      const v = hill.teamScores[t] || 0;
      if (t === me.team) myScore = v; else if (v > foeScore) foeScore = v;
    }
  }
  const targetScore = hill.targetScore || MC.targetScore || 100;
  const closing = hillOn && myScore >= targetScore - 30 && !hill.contested;
  const mustContest = hillOn && foeScore >= targetScore - 26;
  const shiftSoon = hillOn && hill.nextShiftTick != null && hill.nextShiftTick - tick < 130 && hill.nextShiftTick > tick;

  const key = (state.rulesVersion || 0) + '|' + sc.mapIndex + '|' + sc.matchIndex;
  if (memory.key !== key) {
    memory.key = key;
    memory.field = null; memory.fieldTick = -999;
    memory.goal = null; memory.goalUntil = -1; memory.goalKind = '';
    memory.hist = {}; memory.pending = [];
    memory.stats = { fired: 0, hits: 0, hillSec: 0 };
    memory.progPos = { x: me.x, y: me.y, tick: tick };
    memory.stuckUntil = -1; memory.stuckTurn = 1;
    memory.driveSign = 1; memory.signUntil = -1;
    memory.dodge = { x: 0, y: 0, until: -1, sig: '' };
    memory.focusId = null; memory.focusTick = -999;
    memory.faces = null; memory.faceTick = -999;
    memory.lastSay = -999; memory.lastTele = -999; memory.lastKills = me.kills || 0;
    memory.headX = null; memory.headY = null;
    memory.hx = null; memory.hy = null; memory.shiftAt = 0;
    memory.wasIn = false;
  }
  if (hillOn && (memory.hx == null || Math.abs(memory.hx - hcx) > 3 || Math.abs(memory.hy - hcy) > 3)) {
    const moved = memory.hx != null;
    memory.hx = hcx; memory.hy = hcy;
    memory.goal = null; memory.goalUntil = -1; memory.fieldTick = -999;
    if (moved) memory.shiftAt = tick;
  }

  // ---------- grid ----------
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
  const durOf = i => {
    const dr = arena.durability && arena.durability[(i / cols) | 0];
    const d = dr ? dr[i % cols] : 0;
    return d > 0 ? d : (T.brickMaxHp || 3);
  };

  function losXY(x0, y0, x1, y1, margin, step) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const st = step || 14;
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
    for (let rad = 1; rad <= 9; rad++) {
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

  // ---------- history ----------
  const H = memory.hist;
  for (const e of enemies) {
    let h = H[e.id];
    if (!h) h = H[e.id] = { s: [], hp: e.hp, err: 0, lastT: tick };
    h.s.push({ x: e.x, y: e.y, t: tick });
    if (h.s.length > 10) h.s.shift();
    if (e.hp < h.hp - 0.01) {
      const p = memory.pending.findIndex(q => q.id === e.id && tick >= q.tick - 3 && tick <= q.hit + 26);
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
  const dHillMe = hillOn ? hillDist(me) : 0;
  const iInHill = hillOn && dHillMe <= hR;
  if (iInHill) memory.stats.hillSec += dt;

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

  // ---------- threats ----------
  const foes = [];
  for (const e of enemies) {
    const d = hyp(e.x - me.x, e.y - me.y);
    const bearing = Math.atan2(me.y - e.y, me.x - e.x);
    const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - bearing));
    const los = d < 700 ? losXY(e.x, e.y, me.x, me.y, 2, 18) : false;
    const threat = los ? clamp(1 - d / 700, 0.08, 1) * (off < 0.35 ? 1.7 : (off < 0.85 ? 1.0 : 0.6)) : 0;
    const inHill = hillOn && hyp(e.x - hcx, e.y - hcy) <= hR + (e.radius || 18) * 0.4;
    foes.push({ e: e, d: d, los: los, off: off, threat: threat, inHill: inHill });
  }
  foes.sort((a, b) => b.threat - a.threat || a.d - b.d);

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
    if (d > 780) continue;
    const h = H[e.id], err = h ? h.err : 0;
    let s = 72 - d * 0.05;
    if (f.inHill) s += 112;
    s += (maxHp - e.hp) * 0.35;
    if (e.hp <= dmg) s += 165; else if (e.hp <= dmg * 2) s += 72;
    s += f.los ? 55 : -40;
    if ((e.shield || 0) > 0) s -= 34;
    s -= err * 20;
    s += f.off > 1.0 ? 12 : (f.off < 0.3 ? -8 : 0);
    const align = Math.abs(norm(Math.atan2(e.y - me.y, e.x - me.x) - curTurret));
    s += clamp(1 - align / 0.55, 0, 1) * (ready ? 26 : 12);
    s += Math.min(2, allyFocus(e)) * 22;
    if (memory.focusId === e.id && tick - memory.focusTick < 90) s += 13;
    if (s > pScore) { pScore = s; primary = e; pLos = f.los; pDist = d; pInHill = f.inHill; }
  }
  if (primary && memory.focusId !== primary.id) { memory.focusId = primary.id; memory.focusTick = tick; }

  const watch = foes.slice(0, 6);
  if (primary && !watch.some(f => f.e === primary)) {
    const pf = foes.find(f => f.e === primary);
    if (pf) watch.push(pf);
  }

  // ---------- posture ----------
  const pR = primary ? (primary.radius || 18) : 18;
  const hurt = me.hp < maxHp * 0.5;
  const critical = me.hp <= maxHp * 0.3;
  let standWant = 175, standMin = 95;
  if (hurt && !mustContest) { standWant = 210; standMin = 130; }
  if (critical && !mustContest) { standWant = 250; standMin = 158; }
  const killShot = primary && primary.hp <= dmg && (primary.shield || 0) <= 0;
  if (killShot && me.hp > maxHp * 0.4) { standWant = Math.min(standWant, 132); standMin = Math.min(standMin, 84); }
  const expoW = critical ? 2.0 : (hurt ? 1.55 : 1.12);
  const hillBonus = mustContest ? 400 : (closing ? 320 : 260);

  // ---------- bullets ----------
  function bulletClosest(b, tx, ty, tvx, tvy, horizon) {
    let bx = b.x, by = b.y, vx = b.vx, vy = b.vy, bounce = b.bounces || 0;
    const lim = (b.maxBounces != null ? b.maxBounces : maxB);
    const step = 1 / 60;
    let t = 0;
    let best = { d: Infinity, t: 0, x: bx, y: by, vx: vx, vy: vy };
    for (let s = 0; s < 52; s++) {
      const nx = bx + vx * step, ny = by + vy * step;
      let hxf = false, hyf = false, brick = false;
      if (nx < bR || nx > AW - bR) hxf = true;
      else { const v = tileXY(nx, by); if (v === T.steel) hxf = true; else if (v === T.brick) { hxf = true; brick = true; } }
      if (ny < bR || ny > AH - bR) hyf = true;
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
      if (dx * dx + dy * dy > 330 * 330) continue;
      const vl = hyp(b.vx, b.vy) || 1;
      const t = (dx * b.vx + dy * b.vy) / (vl * vl);
      if (t < 0 || t > 0.85) continue;
      const cx = b.x + b.vx * t, cy = b.y + b.vy * t;
      if (hyp(x - cx, y - cy) < 32) r += 36 * (1 + (b.bounces || 0) * bounceBonus);
    }
    return r;
  }

  function allyBlocks(ang, dist) {
    const cx = Math.cos(ang), cy = Math.sin(ang);
    for (const a of allies) {
      const dx = a.x - me.x, dy = a.y - me.y;
      const proj = dx * cx + dy * cy;
      if (proj < myR || proj > dist) continue;
      if (Math.abs(-dx * cy + dy * cx) < (a.radius || 18) + bR + 2) return true;
    }
    return false;
  }

  // ---------- cost field from self ----------
  function buildBase() {
    const base = new Array(N);
    const mudK = 1 / (T.mudSpeedScale || 0.55);
    const boostK = 1 / (T.boostSpeedScale || 1.45);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, v = g[r][c];
        if (v === T.steel) { base[i] = Infinity; continue; }
        let c0;
        if (v === T.brick) c0 = 3 + durOf(i) * 2.6;
        else c0 = v === T.mud ? mudK : (v === T.boost ? boostK : 1);
        let adj = 0;
        if (c > 0 && !openIdx(i - 1)) adj++;
        if (c < cols - 1 && !openIdx(i + 1)) adj++;
        if (r > 0 && !openIdx(i - cols)) adj++;
        if (r < rows - 1 && !openIdx(i + cols)) adj++;
        c0 += adj * 0.18;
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

  let myIdx = idxOf(me.x, me.y);
  if (myIdx < 0 || !openIdx(myIdx)) myIdx = nearestOpen(me.x, me.y);
  if (!memory.field || tick - memory.fieldTick >= 6) {
    memory.field = dijkstra(buildBase(), myIdx);
    memory.fieldTick = tick;
  }
  const field = memory.field;
  const pathPx = i => (i >= 0 && isFinite(field[i])) ? field[i] * ts : Infinity;

  // ---------- position scoring ----------
  function scorePos(x, y, i) {
    if (x < 22 || y < 22 || x > AW - 22 || y > AH - 22) return -1e9;
    if (i < 0 || !openIdx(i)) return -1e9;
    const pc = pathPx(i);
    if (!isFinite(pc)) return -1e9;
    if (solidXY(x + 15, y) && solidXY(x - 15, y)) return -1e9;
    if (solidXY(x, y + 15) && solidXY(x, y - 15)) return -1e9;
    if (zOn && hyp(x - zone.x, y - zone.y) > safeR) return -1e9;

    let s = -pc * 0.10;
    const v = valIdx(i);
    if (v === T.mud) s -= 26;
    if (v === T.boost) s += 8;

    if (hillOn) {
      const dh = hyp(x - hcx, y - hcy);
      if (dh <= hR - 8) {
        s += hillBonus;
        s -= Math.abs(dh - ringR) * 0.12;
        if (dh > hillLimit) s -= (dh - hillLimit) * 2.4;
      } else {
        s -= (dh - hR) * 2.2 + 40;
      }
    }

    let exp = 0, nLos = 0, canShoot = false;
    for (const f of watch) {
      const e = f.e;
      const d = hyp(x - e.x, y - e.y);
      if (d < standMin) s -= (standMin - d) * 0.9;
      if (d < pR + myR + 10) s -= 140;
      if (e === primary) {
        s -= Math.abs(d - standWant) * 0.12;
        if (d > standMin * 0.8 && d < standWant + 140 && losXY(x, y, e.x, e.y, 0, 20)) canShoot = true;
      }
      if (d > 570) continue;
      if (!losXY(x, y, e.x, e.y, 0, 20)) continue;
      nLos++;
      const off = Math.abs(norm((e.turretAngle != null ? e.turretAngle : e.angle || 0) - Math.atan2(y - e.y, x - e.x)));
      let w = (off < 0.5 ? 1.6 : 1.0) * clamp(1 - d / 570, 0.12, 1) * 32;
      if (d < 150) w *= 1.6;
      if (hillOn && hyp(e.x - hcx, e.y - hcy) > hR && mustContest) w *= 0.7;
      exp += w;
    }
    if (canShoot) s += 55;
    s -= exp * expoW;
    s -= Math.max(0, nLos - 3) * 10;

    let dAlly = Infinity;
    for (const a of allies) {
      const d = hyp(x - a.x, y - a.y);
      if (d < dAlly) dAlly = d;
      if (d < 44) s -= (44 - d) * 0.9;
    }
    if (isFinite(dAlly)) {
      s += 18 * clamp(1 - Math.abs(dAlly - 92) / 115, 0, 1);
      s -= Math.max(0, dAlly - 240) * 0.12;
    }

    const cc = i % cols, rr = (i / cols) | 0;
    let cover = 0;
    if (cc > 0 && !openIdx(i - 1)) cover++;
    if (cc < cols - 1 && !openIdx(i + 1)) cover++;
    if (rr > 0 && !openIdx(i - cols)) cover++;
    if (rr < rows - 1 && !openIdx(i + cols)) cover++;
    s += Math.min(cover, 2) * 6;
    if (cover >= 3) s -= 24;

    s -= bulletRiskAt(x, y);
    return s;
  }

  // ---------- pickups ----------
  function pickupGoal() {
    let best = null, bv = -1e9;
    for (const p of pickups) {
      const pi = idxOf(p.x, p.y);
      if (pi < 0 || !openIdx(pi)) continue;
      const pc = pathPx(pi);
      if (!isFinite(pc)) continue;
      const d = hyp(p.x - me.x, p.y - me.y);
      const pInHill = hillOn && hyp(p.x - hcx, p.y - hcy) <= hR - 6;
      if (zOn && hyp(p.x - zone.x, p.y - zone.y) > safeR) continue;
      let val = 0;
      if (p.type === 'heal') {
        if (me.hp > maxHp * (pInHill ? 0.88 : 0.6)) continue;
        if (pc > (critical ? 560 : 420)) continue;
        val = 70 + Math.min(50, maxHp - me.hp) * (critical ? 2.6 : 1.4);
      } else if (p.type === 'shield') {
        if ((me.shield || 0) > 0) continue;
        if (!pInHill && pc > 240) continue;
        val = 52 + (hurt ? 24 : 0);
      } else if (p.type === 'rapid') {
        if ((me.rapid || 0) > 2 || me.hp < maxHp * 0.45) continue;
        if (!pInHill && pc > 220) continue;
        val = 54;
      } else continue;

      if (hillOn && !pInHill) {
        if (closing && me.hp > maxHp * 0.35) continue;
        if (mustContest) val -= 70;
        const detour = pc + hyp(p.x - hcx, p.y - hcy) - dHillMe;
        if (detour > 130 && !critical) continue;
        val -= detour * 0.26;
      }
      let contested = false;
      for (const f of foes) {
        const ed = hyp(f.e.x - p.x, f.e.y - p.y);
        if (ed < d - 60 && ed < 150) { contested = true; break; }
      }
      if (contested && me.hp > maxHp * 0.32) val *= 0.5;
      const v = val - pc * 0.12;
      if (v > bv) { bv = v; best = p; }
    }
    return bv > 26 ? best : null;
  }

  // ---------- goal selection ----------
  function hillGoal() {
    const cands = [];
    const c0 = clamp(Math.floor((hcx - hR) / ts), 0, cols - 1), c1 = clamp(Math.floor((hcx + hR) / ts), 0, cols - 1);
    const r0 = clamp(Math.floor((hcy - hR) / ts), 0, rows - 1), r1 = clamp(Math.floor((hcy + hR) / ts), 0, rows - 1);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c;
        if (!openIdx(i)) continue;
        const x = cxOf(i), y = cyOf(i);
        if (hyp(x - hcx, y - hcy) > hR - 6) continue;
        cands.push({ x: x, y: y, i: i });
      }
    }
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU;
      for (let q = 0; q < 2; q++) {
        const rr = q ? hR * 0.74 : hR * 0.40;
        const x = hcx + Math.cos(a) * rr, y = hcy + Math.sin(a) * rr;
        const i = idxOf(x, y);
        if (i < 0 || !openIdx(i)) continue;
        cands.push({ x: x, y: y, i: i });
      }
    }
    if (memory.goal && memory.goalKind === 'hill') {
      const i = idxOf(memory.goal.x, memory.goal.y);
      if (i >= 0) cands.push({ x: memory.goal.x, y: memory.goal.y, i: i, old: true });
    }
    const mi = idxOf(me.x, me.y);
    if (mi >= 0 && openIdx(mi) && dHillMe <= hillLimit) cands.push({ x: me.x, y: me.y, i: mi, hold: true });

    let best = null, bv = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y, c.i);
      if (s <= -1e8) continue;
      if (c.old) s += 14;
      if (c.hold) s += 8;
      if (s > bv) { bv = s; best = c; }
      if (nowMs() > deadline) break;
    }
    if (!best) {
      let fb = null, fv = 1e9;
      for (let i = 0; i < N; i++) {
        if (!openIdx(i) || !isFinite(field[i])) continue;
        const v = field[i] * ts * 0.35 + hyp(cxOf(i) - hcx, cyOf(i) - hcy);
        if (v < fv) { fv = v; fb = i; }
      }
      if (fb != null) best = { x: cxOf(fb), y: cyOf(fb), i: fb };
    }
    return best;
  }

  function combatGoal() {
    const cands = [];
    if (primary) {
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TAU;
        const x = primary.x + Math.cos(a) * standWant, y = primary.y + Math.sin(a) * standWant;
        const i = idxOf(x, y);
        if (i >= 0) cands.push({ x: x, y: y, i: i });
      }
    }
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU;
      const x = me.x + Math.cos(a) * 88, y = me.y + Math.sin(a) * 88;
      const i = idxOf(x, y);
      if (i >= 0) cands.push({ x: x, y: y, i: i });
    }
    const mi = idxOf(me.x, me.y);
    if (mi >= 0) cands.push({ x: me.x, y: me.y, i: mi, hold: true });
    if (memory.goal && memory.goalKind === 'combat') {
      const i = idxOf(memory.goal.x, memory.goal.y);
      if (i >= 0) cands.push({ x: memory.goal.x, y: memory.goal.y, i: i, old: true });
    }
    let best = null, bv = -1e9;
    for (const c of cands) {
      let s = scorePos(c.x, c.y, c.i);
      if (s <= -1e8) continue;
      if (c.old) s += 12;
      if (c.hold) s += 6;
      if (s > bv) { bv = s; best = c; }
      if (nowMs() > deadline) break;
    }
    return best;
  }

  function goalValid(gg) {
    if (!gg) return false;
    const i = idxOf(gg.x, gg.y);
    if (i < 0 || !openIdx(i) || !isFinite(field[i])) return false;
    if (zOn && hyp(gg.x - zone.x, gg.y - zone.y) > safeR) return false;
    if (hillOn && memory.goalKind === 'hill' && hyp(gg.x - hcx, gg.y - hcy) > hR - 4) return false;
    return true;
  }

  let goal, kind;
  const urgentZone = zOn && hyp(me.x - zone.x, me.y - zone.y) > zone.radius - 55;
  const pg = urgentZone ? null : pickupGoal();
  const holdLen = shiftSoon ? 6 : (hillOn ? 11 : 24);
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
      memory.goalUntil = tick + holdLen;
    } else {
      const i0 = nearestOpen(hcx, hcy);
      goal = { x: cxOf(i0), y: cyOf(i0) }; kind = 'idle';
      memory.goalUntil = tick + 18;
    }
    memory.goal = goal; memory.goalKind = kind;
  } else { goal = memory.goal; kind = memory.goalKind; }

  // ---------- path ----------
  let breakIdx = -1;
  function pathWaypoint() {
    const gi = nearestOpen(goal.x, goal.y);
    if (!isFinite(field[gi])) return { x: cxOf(gi), y: cyOf(gi) };
    if (losXY(me.x, me.y, goal.x, goal.y, 14, 12)) return { x: goal.x, y: goal.y };

    const rev = [];
    let cur = gi, guard = 0;
    while (field[cur] > 1e-9 && guard++ < 240) {
      rev.push(cur);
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
      cur = bi;
    }
    rev.reverse();
    const openPath = [];
    for (const i of rev) {
      if (!openIdx(i)) { breakIdx = i; break; }
      openPath.push(i);
    }
    if (breakIdx >= 0) {
      if (!openPath.length) return { x: me.x, y: me.y };
      const last = openPath[openPath.length - 1];
      return { x: cxOf(last), y: cyOf(last) };
    }
    for (let k = openPath.length - 1; k >= 0; k--) {
      const px = cxOf(openPath[k]), py = cyOf(openPath[k]);
      if (losXY(me.x, me.y, px, py, 14, 12)) {
        if (k === openPath.length - 1 && losXY(px, py, goal.x, goal.y, 14, 12)) return { x: goal.x, y: goal.y };
        return { x: px, y: py };
      }
    }
    if (openPath.length) return { x: cxOf(openPath[0]), y: cyOf(openPath[0]) };
    return { x: goal.x, y: goal.y };
  }

  // ---------- dodge ----------
  let dodgeVec = null;
  const threatR = myR + bR + 7;
  let pickB = null, pickR = null, pickU = -1;
  const mvx = (me.vx || 0) * 0.8, mvy = (me.vy || 0) * 0.8;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team != null && me.team != null && b.team === me.team && !ff) continue;
    if (hyp(b.x - me.x, b.y - me.y) > 440) continue;
    const r = bulletClosest(b, me.x, me.y, mvx, mvy, 0.8);
    if (r.d > threatR || r.t > 0.74) continue;
    const u = clamp(1 - r.t / 0.78, 0, 1) * clamp(1 - r.d / threatR, 0, 1) * (1 + (b.bounces || 0) * bounceBonus);
    if (u > pickU) { pickU = u; pickB = b; pickR = r; }
  }
  if (pickB && pickR) {
    const sig = Math.round(pickR.vx / 22) + ',' + Math.round(pickR.vy / 22);
    if (tick >= memory.dodge.until || memory.dodge.sig !== sig) {
      const vl = hyp(pickR.vx, pickR.vy) || 1;
      const px = -pickR.vy / vl, py = pickR.vx / vl;
      const ha = me.angle;
      const opts = [
        { x: px, y: py }, { x: -px, y: -py },
        { x: Math.cos(ha), y: Math.sin(ha) },
        { x: -Math.cos(ha), y: -Math.sin(ha) }
      ];
      const tt = clamp(pickR.t, 0.12, 0.6);
      let bestSide = opts[0], bestVal = -1e9;
      for (const o of opts) {
        const nx = me.x + o.x * spd * tt, ny = me.y + o.y * spd * tt;
        let v = hyp(nx - pickR.x, ny - pickR.y) * 1.6;
        const m30x = me.x + o.x * 30, m30y = me.y + o.y * 30;
        const m60x = me.x + o.x * 60, m60y = me.y + o.y * 60;
        if (solidXY(m30x, m30y)) v -= 150;
        if (solidXY(m60x, m60y)) v -= 60;
        const eDist = Math.min(nx, AW - nx, ny, AH - ny);
        if (eDist < 55) v -= (55 - eDist) * 1.4;
        if (hillOn) {
          const over = hyp(nx - hcx, ny - hcy) - hillLimit;
          if (over > 0) v -= over * (closing || mustContest ? 3.0 : 1.6);
        }
        if (zOn) v -= Math.max(0, hyp(nx - zone.x, ny - zone.y) - safeR) * 2.0;
        for (const f of foes) {
          const nd = hyp(nx - f.e.x, ny - f.e.y);
          if (nd < standMin) v -= (standMin - nd) * 0.7;
        }
        v -= bulletRiskAt(nx, ny) * 0.5;
        if (v > bestVal) { bestVal = v; bestSide = o; }
      }
      memory.dodge = { x: bestSide.x, y: bestSide.y, until: tick + 16, sig: sig };
    }
    dodgeVec = memory.dodge;
  }

  // ---------- desired direction ----------
  function blockedDir(ang, dist) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const px2 = -s, py2 = c;
    if (solidXY(me.x + c * dist, me.y + s * dist)) return true;
    if (solidXY(me.x + c * dist + px2 * 13, me.y + s * dist + py2 * 13)) return true;
    if (solidXY(me.x + c * dist - px2 * 13, me.y + s * dist - py2 * 13)) return true;
    return false;
  }

  let dx = 0, dy = 0;
  const wp = pathWaypoint();
  let px = wp.x - me.x, py = wp.y - me.y;
  const pl = hyp(px, py);
  if (pl > 1) { dx = px / pl; dy = py / pl; }

  const dGoal = hyp(goal.x - me.x, goal.y - me.y);
  let orbiting = false;
  if (hillOn && kind === 'hill' && !dodgeVec && dGoal < 30 && dHillMe > 12 && me.hp > maxHp * 0.35) {
    const rx = (me.x - hcx) / dHillMe, ry = (me.y - hcy) / dHillMe;
    if (tick - (memory.orbitTick || -999) > 50) {
      const sA = scorePos(me.x - ry * 62, me.y + rx * 62, idxOf(me.x - ry * 62, me.y + rx * 62));
      const sB = scorePos(me.x + ry * 62, me.y - rx * 62, idxOf(me.x + ry * 62, me.y - rx * 62));
      memory.orbitSign = sA >= sB ? 1 : -1;
      memory.orbitTick = tick;
    }
    const radial = clamp((ringR - dHillMe) * 0.02, -0.7, 0.7);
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
    if (over > -16) {
      const w = clamp((over + 16) / 40, 0, 1) * (over > 0 ? 4.4 : 1.7);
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
  let nearestFoeD = Infinity;
  for (const f of foes) {
    if (f.d < nearestFoeD) nearestFoeD = f.d;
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
  if (dodgeVec) { dx = dodgeVec.x * 2.6 + dx * 0.16; dy = dodgeVec.y * 2.6 + dy * 0.16; }

  let dl = hyp(dx, dy);
  if (dl > 0.01) { dx /= dl; dy /= dl; } else { dx = Math.cos(me.angle); dy = Math.sin(me.angle); }

  if (memory.headX == null) { memory.headX = dx; memory.headY = dy; }
  const hk = dodgeVec ? 0.78 : (urgentZone ? 0.55 : (orbiting ? 0.30 : 0.38));
  let hx = memory.headX * (1 - hk) + dx * hk;
  let hy = memory.headY * (1 - hk) + dy * hk;
  const hl = hyp(hx, hy);
  if (hl < 0.06) { hx = dx; hy = dy; } else { hx /= hl; hy /= hl; }
  memory.headX = hx; memory.headY = hy;

  // ---------- drive: forward first ----------
  const want = Math.atan2(hy, hx);
  const diff = norm(want - me.angle);
  const ad = Math.abs(diff);
  const aheadBlocked = blockedDir(me.angle, 32);
  const backBlocked = blockedDir(me.angle + Math.PI, 30);

  let wantSign = 1;
  if (aheadBlocked && !backBlocked) wantSign = -1;
  else if (!aheadBlocked && ad > 2.30 && nearestFoeD < 90) wantSign = -1;
  if (wantSign !== memory.driveSign && (aheadBlocked || backBlocked || tick >= memory.signUntil)) {
    memory.driveSign = wantSign;
    memory.signUntil = tick + (wantSign < 0 ? 22 : 40);
  }
  if (tick < memory.signUntil && !aheadBlocked && !backBlocked && memory.driveSign > 0) wantSign = 1;
  const sign = memory.driveSign;

  let move, turn;
  if (aheadBlocked && backBlocked) {
    move = 0; turn = clamp(diff * 3.0, -1, 1);
  } else if (sign > 0) {
    turn = clamp(diff * 2.8, -1, 1);
    move = ad > 1.05 ? 0.4 : 1;
    if (blockedDir(me.angle, 20)) { move = 0.4; turn = clamp(diff * 3.4, -1, 1); }
  } else {
    move = -1;
    turn = clamp(norm(diff + Math.PI) * 2.4, -1, 1);
    if (blockedDir(me.angle + Math.PI, 20)) move = -0.4;
  }
  if (orbiting && ad < 0.6) { move = 1; turn = clamp(diff * 2.2, -1, 1); }

  if (tick - memory.progPos.tick >= 45) {
    const moved = hyp(me.x - memory.progPos.x, me.y - memory.progPos.y);
    if (moved < 26 && tick > 60) {
      memory.stuckUntil = tick + 20;
      memory.stuckTurn = Math.random() < 0.5 ? -1 : 1;
      memory.goalUntil = -1; memory.fieldTick = -999;
      memory.signUntil = -1;
      memory.headX = null; memory.headY = null;
      memory.orbitSign = -(memory.orbitSign || 1); memory.orbitTick = tick;
    }
    memory.progPos = { x: me.x, y: me.y, tick: tick };
  }
  if (tick < memory.stuckUntil) {
    move = backBlocked ? 1 : -1;
    turn = memory.stuckTurn;
    memory.driveSign = move > 0 ? 1 : -1;
    memory.signUntil = memory.stuckUntil;
  }

  // ---------- aiming ----------
  function predictPoint(t, delay, scale) {
    const v = velOf(t);
    let TT = hyp(t.x - me.x, t.y - me.y) / bs + delay;
    let px2 = t.x, py2 = t.y;
    for (let k = 0; k < 5; k++) {
      px2 = clamp(t.x + v.x * TT * scale, 6, AW - 6);
      py2 = clamp(t.y + v.y * TT * scale, 6, AH - 6);
      let guard = 0;
      while (solidXY(px2, py2) && guard++ < 4) {
        TT *= 0.6;
        px2 = clamp(t.x + v.x * TT * scale, 6, AW - 6);
        py2 = clamp(t.y + v.y * TT * scale, 6, AH - 6);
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
      if (total > 760) return;
      if (best && total >= best.total) return;
      const off = side === 0 ? 0 : side * 3;
      const jx = a === 0 ? ix + off : ix, jy = a === 1 ? iy + off : iy;
      if (!losXY(me.x, me.y, jx, jy, 4, 10)) return;
      if (!losXY(jx, jy, px2, py2, 4, 10)) return;
      best = { ang: Math.atan2(jy - me.y, jx - me.x), total: total };
    };
    tryFace(0, bR, 0, AH, 0);
    tryFace(0, AW - bR, 0, AH, 0);
    tryFace(1, bR, 0, AW, 0);
    tryFace(1, AH - bR, 0, AW, 0);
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
    const shotDist = hyp(sol.x - me.x, sol.y - me.y);
    const direct = pDist < 640 && losXY(ox, oy, sol.x, sol.y, 4, 9) && !allyBlocks(ang, shotDist);
    let mode = direct ? 'direct' : null;
    let flight = shotDist / bs;

    if (!direct && maxB >= 1 && pDist < 500 && ready) {
      const b = bounceAim(sol.x, sol.y);
      if (b && !allyBlocks(b.ang, b.total)) { ang = b.ang; mode = 'bounce'; flight = b.total / bs; }
    }
    if (!mode && pDist < 360 && (primary.hp <= dmg * 2 || pInHill)) {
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
          if (durOf(ii) <= 1) { ang = Math.atan2(y - me.y, x - me.x); mode = 'brick'; flight = t / bs; }
          break;
        }
      }
    }

    aimAngle = ang;
    if (mode && ready) {
      const dd = Math.max(40, pDist);
      let allow = Math.atan2(((primary.radius || 18) + bR) * 0.85, dd);
      if (killShot) allow *= 1.7;
      const stepMax = turretRate * dt;
      const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
      if (Math.abs(norm(ang - after)) < allow) { fire = true; shotEta = flight; shotTarget = primary; }
    }
  }

  if (!fire && breakIdx >= 0 && ready) {
    const bx = cxOf(breakIdx), by = cyOf(breakIdx);
    const bd = hyp(bx - me.x, by - me.y);
    if (bd < 330) {
      const ang = Math.atan2(by - me.y, bx - me.x);
      aimAngle = ang;
      const stepMax = turretRate * dt;
      const after = curTurret + clamp(norm(ang - curTurret), -stepMax, stepMax);
      if (Math.abs(norm(ang - after)) < 0.09 && !allyBlocks(ang, bd)) fire = true;
    }
  } else if (!primary && !fire && breakIdx < 0) {
    aimAngle = Math.atan2(hcy - me.y, hcx - me.x);
  }

  if (fire) {
    memory.stats.fired++;
    if (shotTarget) {
      memory.pending.push({ id: shotTarget.id, tick: tick, hit: tick + Math.round(shotEta / dt) });
      if (memory.pending.length > 24) memory.pending.shift();
    }
  }

  // ---------- radio ----------
  let say;
  const st = memory.stats;
  const myHillPts = hillOn && hill.scores ? Math.round(hill.scores[me.botId] || 0) : 0;
  const alliesInHill = hillOn ? allies.filter(a => hyp(a.x - hcx, a.y - hcy) <= hR).length : 0;
  if (tick - memory.lastSay > 190) {
    if ((me.kills || 0) > memory.lastKills) {
      say = '1收一个，下一位';
      memory.lastKills = me.kills || 0; memory.lastSay = tick;
    } else if (memory.shiftAt && tick - memory.shiftAt < 30) {
      say = 'T转点，我跟上';
      memory.shiftAt = 0; memory.lastSay = tick;
    } else if (shiftSoon) {
      say = 'T两秒换点，收位';
      memory.lastSay = tick;
    } else if (mustContest && !iInHill) {
      say = '敌快满分，我进圈断';
      memory.lastSay = tick;
    } else if (critical && kind === 'pickup') {
      say = '3撤补，让包';
      memory.lastSay = tick;
    } else if (iInHill && hill.contested) {
      say = '1集火圈内';
      memory.lastSay = tick;
    } else if (iInHill && !hill.contested && myScore > 10) {
      say = '2独占守到底';
      memory.lastSay = tick;
    } else if (iInHill && alliesInHill === 0 && tick > 300) {
      say = '2我在圈，来援';
      memory.lastSay = tick;
    } else if (timeLeft != null && timeLeft > 0 && timeLeft < 1.2) {
      say = '弹' + st.fired + '中' + st.hits + '点' + myHillPts;
      memory.lastSay = tick;
    } else if (tick - memory.lastTele > 1500 && tick > 1200) {
      say = '弹' + st.fired + '中' + st.hits + '点' + myHillPts + '血' + Math.round(me.hp);
      memory.lastTele = tick; memory.lastSay = tick;
    }
  }
  memory.wasIn = iInHill;

  return { move: move, turn: turn, aimAngle: aimAngle, fire: fire, say: say };
}
```