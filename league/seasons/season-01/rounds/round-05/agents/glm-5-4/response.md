## RAW COT 原始思考链

The user wants a retro plus full bot.js. No tools. I need to write the analysis and a complete controller in Chinese (the user writes Chinese).

Let me think about what really mattered in round 5 and what changes for squad4 3v3v3v3.

Key facts from round 5:
- 4 matches, avg survival 19.31s — dying early. Death match 4 at tick 858, 2 hp... Actually deaths=1 in stats but survival per match: 907, 2101, 769, 858. Avg 19.31s (1159 ticks avg). So 1 death total. Hmm, rank 9.
- Stuck ratio 2.09%, highest on maps 0 and 1 (2.87%, 3.19%).
- Hit rate 37.31%, 67 shots, 25 hits, 312 damage.
- Hill score 29.25 all in match 2. Matches 1 and 3: hillScore 0, hp 100 at end, survived whole match — i.e. I did nothing: match 1: 42 damage, hp 100, 907 ticks; match 3: 28 damage, hp 100, 769 ticks. So in two of four matches I was effectively a spectator with full HP. That's the real loss: passive, standing off. Why? Likely the goal: ring at 0.5*hr on the enemy-facing side with slot offset, and dodge penalty... or pathing stuck. Match 1 lasted 907 ticks (blue won by reaching 100: astra 74.83 + k2f 21.5 = 96 + ... yes ~100). So enemy held hill all along; my team had hillScore 0 except hy-4's 24. I was stuck 2.87% in match 1. Hmm.

In the death snapshots: fire:false in all 10 snapshots from tick 720 to 858, despite enemies at 36-85px. I took 142 damage in total and in match 4 dealt 128. In the fatal stretch, I never fired once in 10 snapshots (every 15 frames) — hp 58→0 in 138 ticks (2.3s), with cooldown 0.82s so could fire ~3 times. Turn commands oscillating -1, 0.55, -1, 1, 0. Aim angle changes but fire false. Possibly because `ready` false (cooldown>0.04) at snapshot times, or friendly check (allies within 46px of me on the path), or dodge overriding. Can't be certain; leave as a guess. Actually snapshots every 15 frames = 0.25s; cooldown 0.82s so ~70% of time on cooldown. 10 of 10 on cooldown is probability 0.7^10 ≈ 2.8%... suspicious but the aim angles were changing a lot (0.37 → 0.35 → -0.03 → -0.28 → -0.40 → -0.47 → -0.60 → -0.46 → -0.47 → -0.63), tracking something. Could be fire was blocked by shotClear or by friendly fire check `a.hp > 0` allies within 46px... In match 4 the red team won, teammates around. Honest: say it's unverified guess.

Main change for squad4: 4 teams of 3, hill contested by multiple teams; scoring only when exclusive. Scoring: win +8, effective contributor (damage, kill, or hill contribution). Kills +3, damage 1/100hp, hill 1/25 points. With 3-person team, hill points split among those in circle.

Team plan: Sol in the hill first, HY takes right wing, I take left wing facing hill; pickups: heal to lowest HP, HY shield, I take speed (900,360). Radio: "打+方位" focus, "接" HY takes hill, "转" shift. I should implement: parse ally say starting with "打" + direction/target; "转"; "接".

My role: flank guard/cover. But wing role risk = match 1 & 3 spectator mode with 0 hill. Need: as flanker, must be within the hill (or at its edge) to gain hill score and to contest (enemy exclusive scoring stops when I'm in circle — multi-team contest stops scoring!). Key insight: with 4 teams, if one enemy team is exclusively in the hill, me entering the circle stops their scoring. So my wing position should be inside the hill radius (e.g. at 0.6-0.7 hr on the left flank side) rather than outside. And if no teammate is in the hill (Sol dead or not there yet), I go in. Team has only 3 members, so cannot afford a pure outside flanker. Also when captain says "接" I cover; when hill shifts "转" I move.

Also fix issues: stuck ratio (wall-hugging) → keep half-body clearance: CLR = TR+2 instead of TR-4 for movement clearance, and strengthen wall repulsion; also unstuck when tracks exist (currently unstick is disabled when tracks exist). Passive issue: the dodge penalty `hyp(x-hx,y-hy) > hr-12 → -8*w` forces me inside the hill, fine. Passive in matches 1 and 3 with hp 100... In match 3 (open sniper field), 769 ticks, 28 damage, hp 100, survived. Enemy team won by score at 769 ticks (blue: 42+29+12+4=88... plus others ~100). My team red scored 0. So I was never in the hill while nobody was shooting me. Why? Unknown: possibly stuck behind... stuck 0.26% only. Perhaps the goal was computed but allies blocked or the path... can't determine. Guess: wing slot offset ±38 with the enemy-facing offset 0.5hr, plus the `rotate`... no. Honest: leave as hypothesis: "the goal point moves with enemy centroid, so when enemies swarmed the hill my target slid to the far rim/outside and the 3.0 pull toward hill couldn't win against the dodge's inside penalty... " Hmm. Actually one real candidate: `preShift` ring 0.2 etc. Not it. Another: the followPath clearLine with CLR=14 returns goal directly, fine.

Hmm, think about match 1: hill at centre (560,360) presumably; blue had astra 74.83. I was red. I survived with hp 100 and did 42 damage in 15 seconds. With enemies holding the hill, my goal = hill center + enemy direction * 0.5*92 = 46px from center toward enemies, slot offset ±38. So I should have been inside the hill and in the fight. Yet hp 100 at the end. Unless I was stuck at a wall (2.87% stuck). On map 0 (十字要塞) there are walls around the center maybe. I can't resolve it. State it as an open question and add a verification metric: per-match hillSec must be > 8s in each match; if no damage dealt and no hill in a match, that's a failure.

Actually wait. Maybe the match ended by wipe-out? Match 1 durationTicks 907 = 15.1s; blue score reached 100 (astra 74.83 + k2f 21.5 + hy-4f 3.67 = 100). At 10 pts/sec exclusive, 100 points needs 10s minimum; the match lasted 15s. So blue had exclusive hill for 10s from the start and nobody contested! My team never entered the hill in 15s. Match 3: 769 ticks = 12.8s; blue 42.29+29.29+11.88+12.5+3.93 = 99.9 → reached 100 in ~11s of exclusive. Again nobody contested. So the real deciding factor: in two of four matches the enemy reached 100 points in 13–15 seconds without being contested, and I contributed 42 and 28 damage while staying outside the circle. That is the key thing. Why was I out of the circle? Spawn positions are far from centre: 1120x720 arena, spawns in corners maybe ~600px from the centre, at 105px/s = 5.7s. Blue got there in ~4s. My movement: pull weight toward path goal 1.7 + hill pull 3 when outside hr-24... should get there. Unless... the dodge simulation penalty and... Hmm, honestly the `exposed` radial: `radial = clamp((d - 170)/130)`, pushes away from the enemy when d>170. Enemy at hill centre and me approaching: when within 430px and exposed, radial pushes back toward 170px distance with weight 1.2 (1.0 if in hill) vs path weight 1.7 + hill pull 3. Shouldn't win. But the dodge candidate evaluation doesn't include enemy avoidance, only tracks, hill and goal direction.

Whatever — can't verify. In the notes, I'll flag: "两局 0 占点原因未定位" and list a candidate. Then the fix: a hard rule — if my team's hill points this match are low / no ally in hill and I'm not in it → go in, at full weight, and disable keep-distance radial until I'm in. And add telemetry via `say`? Can't. Could encode debugging into say but limited. OK.

Also the death snapshots: never fired while being hit at 36–85px. Candidate causes: (a) snapshot on cooldown, (b) `friendly` check drops targets when ally within 46px of me is near the line, (c) shotClear. I'll fix by: in close range (<120px) prioritize firing — if direct blocked by ally, try bounce; and not hold fire for more than one cooldown... Simple improvement: track `m.noFireT`: if an enemy is within 150px, cooldown ready, and we haven't fired for >1.0s, fire at the nearest enemy's predicted point anyway unless an ally is within the line. Fine.

Now about time budget: 16ms per frame; avg 1.1ms previously. Dijkstra naive O(N²) with N=504: 254k per call, only on replans every 15 ticks; OK.

Now design the new controller, based on the previous one with modifications. Keep it manageable but complete. Changes:

1. Role/wing logic for 3-person team: Determine my role by botId: I'm glm-5-4. Captain = gpt-6-2-sol, other = hy-4-flash. Wing side: left flank (captain's decision: "GLM 面朝据点走左翼"). Left of what? Facing the hill from my spawn: left side. I'll define wing direction: unit vector from my spawn toward hill = f; left = rotate f by -90° (in screen coords with y down, left-hand side when facing f is (fy, -fx)... let's compute: facing direction f=(1,0) (east). Left hand is north (y negative). Rotate (1,0) → (0,-1): (fx,fy)→(fy,-fx). Yes left = (fy, -fx). But the spawn rotates per match; use current position relative to hill at match start: m.side vector computed at tick 0 from S relative to hill.

2. Wing target: inside the hill at 0.62*hr on the left flank side, shifted toward the nearest enemy cluster by a bit. If no ally in hill (or allies in hill == 0) and I'm the nearest teammate to the hill → go to centre-ish (0.3hr toward enemy). Since Sol goes in first, at the start I still go to my wing point inside the hill. Simple rule: wing point inside hill radius always. If captain says "接" (say starts with '接') or captain dead → I take the centre: point at 0.25hr. Hmm, "接" means HY takes the hill and I cover Sol's retreat. Cover = stay at wing point and shoot whoever is near Sol. I'll implement: on '接', focus target = enemy nearest to the lowest-HP ally; keep position. On captain death (allies doesn't include gpt-6-2-sol) and I'm closer to hill than HY → I take centre.

3. Radio parse: ally say beginning with '打' → focus: parse for a botId in the text matching enemies (e.g. "打+方位" may be "打 左 gemini-neon" or "打左下"); if no id matched, use the direction: 东西南北/左右上下 keywords → pick the enemy in hill closest to that direction relative to the hill. '转' → re-plan: pre-position to new hill? We don't know the next hill location before shift (hill.nextShiftTick only). On '转' heard within the last 2s and after the shift, I move immediately (the hill-change detection already resets plan). Implement simply: heard '转' sets m.shiftHeard = tick; nothing else necessary except prioritising speed to the new hill: path weight 2.6. Also I send '1'+botId on focus as before (team convention for my own call), and respond by saying nothing. My own say lines: on kill, etc. Keep.

4. Pickups: heal to lowest HP: only take heal if I'm the lowest-HP ally (or no ally lower by 10 and closer). Shield → HY: skip shield unless HY is dead or farther than 150 from it... I'll skip shield unless hy-4-flash is dead or I'm within 40px of it. Rapid (speed, at 900,360) is mine: take it if within 300px and on the way (detour < 120px).

Opening pickup positions: heal (560,360) is the hill centre at start! Shield (220,360), speed (900,360). Hill initial "在场心" = (560,360) probably. So heal sits in the hill; speed at x=900 (east side). My spawn rotates; "顺路再捡".

5. Hill contest logic: foesIn, matesIn. If foesIn > 0 and the only teammates in the hill are... Fine.

6. Stuck: clearance CLR for movement = TR + 2 = 20 (half body = 18+2). Previously CLR = TR - 4 = 14 for path clearLine, meaning paths allowed with only 4px margin → wall hugging and getting stuck. Change the path clearLine to use 20 and dodge `blocked` to use 19. Also wall repulsion range 70 → weight higher, and start at distance < TR+30.

Careful: in narrow corridors (tile size 40, tank diameter 36), clearance 20 means a corridor exactly 1 tile wide (40px) has 20px each side from centre line: path cell centre is exactly at 20 from each wall; sampling points at ±20 exactly on the wall boundary → solidAt(floor(x/TS)) — at exactly x = c*TS, floor gives the wall cell → false blocked. Use CLR 18.5 for path checks and 18 for the dodge blocked check (center ±18: tank radius 18 → touching). OK: PATH_CLR = 18.5, blocked check uses 17.5.

Hmm, but is a 36px tank able to pass a 40px corridor? Yes physically if the engine uses radius 18. Risky; keep the followPath's string-pulling with 18.5.

7. Fire at close range: guarantee return fire. Add: `closeFoe` = enemy within 130px with line of sight; if ready and no `best`, and cooldown... Let me restructure: candidate selection drops `friendly` ones. When best is null and nearest.d < 140: try bounce off walls; else aim at the nearest anyway (turret tracks) and fire if the line is free of allies (the shotClear check). Actually `friendly` was the only drop condition besides `ok`. If the ally blocks, no shot is right (no friendly fire but the bullet is absorbed? "同队免友伤" — the bullet probably passes through or is absorbed; unknown). Keep.

Honest accounting for the fatal sequence: 10 snapshots, 0 shots, took 10 hits (58→0 = 142/14 = 10 hits... 58/14 → 58 is not a multiple of 14; whatever) in 138 ticks = 2.3s, could have fired 2-3 times. I'll write it as observed: "10 个快照 fire 全是 false".

And a fix I can make: `ready = !(S.cooldown > 0.04)`. Fine. Add m.lastFire tracking; if exposed within 150px and tick - lastFire > 60 frames and ready → force a shot on the nearest enemy if no ally within the line. I'll implement as "closeQuarters" fallback.

8. Low HP: retreat to heal if exists, else back off to 0.8hr on the far side, still inside the hill. With 3 per team and exclusive scoring, leaving the hill is costly; stay in.

9. Avoid being in mud, etc. Fine.

Also "集火": score bonus for focusId 150 → make it 260 so the captain's call dominates unless another target is ≤1 shot from death.

Also dodge `tracks` hypothetical from enemies aimed at me: keep.

Multi-team: `b.team !== myTeam` fine.

Let me also consider the time: 11 candidates of 46-step simulation per frame — fine (1.1ms).

Now about the wing point: left flank relative to facing the hill from my side. gx = hx + left.x * hr*0.62 + face.x*hr*0.15 ... Let me define face = unit from my spawn side toward the hill (m.faceX, m.faceY set at first frame using S relative to hill). left = (faceY, -faceX). Wing target: hill centre + left*0.6hr + face*0.1hr → wait, the "enemy-facing side" idea: enemies come from 3 other directions. Wing point on left side of our approach. Target = c + left*0.58hr + face*(-0.1hr)? Keep simple: c + left*0.6hr*... Let me put it at radius 0.6hr: angle = atan2(left) blended slightly toward face. Just: wing = c + left*0.56hr + face*0.2hr → magnitude sqrt(0.56²+0.2²)=0.595 hr. Good.

When shift: the face is recomputed from the current position relative to the new hill (recompute face on hill change: face = unit(S - hillOld)... simpler: face = unit(S - newHill) at the time of the shift, i.e., direction from hill to me). I'll recompute the face every time the hill moves, using my position at that time. Also left recomputed accordingly. Good — that handles "转".

Center-taking: `needCenter = (allies in hill === 0) && !myIn` → if no ally is in the hill and I'm not, I go to the centre point at 0.2hr on the enemy side. Also if captain dead (no ally with botId 'gpt-6-2-sol' — the captain could be identified as... I only know the name from the briefing; use role: can't identify the captain in state. I'll hardcode 'gpt-6-2-sol' as captain id and 'hy-4-flash' as the other wing; fall back gracefully if not present) and HY is not in the hill → I hold the centre at 0.3hr.

On hearing '接': set m.coverUntil = tick + 240: focus on the enemy nearest to the most hurt ally; stay at the wing point. Fine.

Shield: skip unless hy-4-flash dead/absent or I'm within 50 px.

Say format: my team's conventions: "打+方位", "接", "转". My own calls: when I find an in-hill target I say '打 ' + botId (within 24 chars) rather than '1'+id. The captain's parser presumably expects "打...". Use '打' + botId. I parse ally says that start with '打' for a known enemy botId; if no id, direction keywords relative to the hill: 东(x+), 西(x-), 南(y+), 北(y-), 左, 右, 上, 下 → choose the enemy in/near the hill with the max dot product. Also accept the old '1' prefix for robustness.

Death-of-captain check: allies array includes only alive allies. OK.

Now also the opening: at tick 0 say line: "金队左翼，GLM 守点接应" (≤24 chars). Kill lines: fine.

Let me also handle `preShift`: 5s before the shift, ring 0.2 → move to centre (so we're closer to wherever the new one is). Keep.

Stuck: also apply unstick even with tracks if stuckT > 0.9.

Dodge scoring: in-hill penalty unless pickup. Keep; but during shift transitions the new hill may be far → the penalty `hyp > hr-12 → -8w` applies to all candidates equally when far away (all candidates outside), so fine; but it biases toward the hill slightly. OK.

Exposure radial: `radial = clamp((d - 170)/130)` pushes away from the enemy beyond 170px. When I'm outside the hill and no mate is in the hill, set prefD = 60 (push in). In general for the wing role set prefD = 150 but disable negative radial when I'm outside the hill.

Now write the code carefully. I'll base on the previous code and modify. Must be complete and syntactically valid.

Let me write it.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '金队左翼到位，圈里见';
const KILL_LINES = [...];
const CAPTAIN = 'gpt-6-2-sol', WING2 = 'hy-4-flash';
```

helpers same.

think:

```js
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  ...
```

Arena, tile functions same. PATH_CLR = TR + 0.5 = 18.5? Let me define `const CLR = TR + 0.5;` used in clearLine for movement; `const BLK = TR - 0.5`.

Hmm: for 1-tile corridors (40px), centre line gives 20px clearance each side; with rad 18.5, sampling offset points at ±18.5 perpendicular → inside the corridor tile (0..40) fine. But diagonal movement through corners... fine.

Is a wider clearance going to make the string-pulled path fail more and fall back on cell centres? Cell centres are always fine. But `followPath` returns goal directly if clearLine at the wider radius; otherwise Dijkstra over tiles. The issue: Dijkstra allows diagonal moves where both orthogonal neighbours are ok, and path points are cell centres; the line between consecutive cell centres at clearance 18.5: diagonal between two cell centres passes corners at distance 20/√2·... For diagonal move from (c,r) to (c+1,r+1) centre to centre, the line passes at distance 20/√2·√2 = 20 from the corner point? The line from (20,20) to (60,60) passes through (40,40), the corner shared by 4 cells; the two off-diagonal cells are open, so fine. The perpendicular sample points at ±18.5 are in those open cells. OK.

And the start: from my current position to the first cell centre may not be clear at 18.5 if I'm hugging a wall; then the loop breaks at k=0 and n = nextCell(c0,r0) — the code does `n2 = nextCell(cc, rr...)` check clearLine to n2 and break, returning the first cell centre (cc,rr) regardless of clearance. Good.

walk(), intercept() same. Keep the step sizes.

Context: enemies, allies, bullets, pickups.

Hill: same + face/left:

```js
  if (m.hx === undefined || hyp(m.hx - hx, m.hy - hy) > 6) {
    if (m.hx !== undefined) { m.plan = null; m.shiftT = tick; }
    m.hx = hx; m.hy = hy;
    const fx = S.x - hx, fy = S.y - hy, L = hyp(fx, fy) || 1;
    m.faceX = fx / L; m.faceY = fy / L;
  }
  const faceX = m.faceX, faceY = m.faceY, leftX = faceY, leftY = -faceX;
```

Hmm: at a shift, I'm near the old hill, and the new hill is elsewhere; face = direction from new hill to me = the direction I'll approach from. Good. Left of approach: facing -face direction (toward the hill)... wait. I face toward the hill: facing direction f = -face (from me to hill). Left of f: (fy, -fx) = (-faceY, faceX). Let me recompute: facing f=(1,0) east, left = north = (0,-1). Rotation formula: (fx,fy) → (fy,-fx): (1,0)→(0,-1) ✓. So with f = (-faceX,-faceY): left = (f_y, -f_x) = (-faceY, faceX). OK so leftX = -faceY, leftY = faceX.

But "left wing" relative to what the captain means is ambiguous; HY presumably mirrors as the right. If HY takes the same side, separation forces spread us. Fine.

Radio parse:

```js
  for (const a of allies) {
    if (!a.say || m.heard[a.id] === a.say) continue;
    m.heard[a.id] = a.say;
    const s = a.say;
    if (s[0] === '转') { m.shiftHeard = tick; continue; }
    if (s[0] === '接') { m.coverUntil = tick + 300; continue; }
    let hit = null;
    if (s[0] === '打' || s[0] === '1') {
      for (const e of enemies) if (e.botId && s.indexOf(e.botId) >= 0) { hit = e; break; }
      if (!hit && s[0] === '打') {
        let dx = 0, dy = 0;
        if (/东|右/.test(s)) dx += 1; if (/西|左/.test(s)) dx -= 1;
        if (/南|下/.test(s)) dy += 1; if (/北|上/.test(s)) dy -= 1;
        if (dx || dy) {
          let bd = -Infinity;
          for (const e of enemies) { const v = ((e.x - hx) * dx + (e.y - hy) * dy) / (hyp(e.x - hx, e.y - hy) + 1); if (v > bd) { bd = v; hit = e; } }
        }
      }
      if (hit) { m.focusId = hit.id; m.focusUntil = tick + 240; }
    }
  }
```

Careful: `s.indexOf(e.botId)` – "打" + id. ok. Regex per new say only, cheap.

Pickups:

```js
  const mates = allies; 
  const wing2Alive = allies.some(a => a.botId === WING2);
  for p:
    heal: take if S.hp < 0.62 maxHp, and no ally with hp < S.hp - 10 that is nearer (d_a + 50 < d) → yield. Keep.
    shield: if S.shield skip; if wing2Alive and d > 60 skip; v=70
    rapid: v = 50 if !S.rapid; detour check: dot of (p - S) with (hill - S): if the pickup is more than 110px off the straight line to the hill and d > 90 → skip.
```

Off-line distance: |cross((p-S)/|p-S|, (h-S)/|h-S|)| * d.

Pickup distance limit 260 for non-heal. Low HP factor.

Pathfinding: same, with clearance CLR.

Goal:

```js
  const captainIn = allies.some(a => a.botId === CAPTAIN && inHill(a));
  const captainAlive = allies.some(a => a.botId === CAPTAIN);
  const matesIn = ...
  const covering = m.coverUntil > tick;
  let gx, gy, mode;
  const E = enemy centroid near hill (for the facing bias)
  if (!myIn && matesIn === 0) → centre: c + ebias*0.2hr  (mode 'centre')
  else if (!captainAlive && !allies.some(a => inHill(a) && a.botId === WING2) ...) 
```
Simplify: `holdCentre = (matesIn === 0 && !myIn) || (!captainAlive && !covering)`. Hmm if the captain is dead, who holds? Say: if the captain is dead and I'm nearer to the hill than wing2 (or wing2 dead) → holdCentre. Else wing.

Wing point: c + left*0.56hr + face*0.18hr + ebias*0.1hr; clamp to radius 0.68hr. Low HP (<35%) & not holding centre: move to the far side inside: c - ebias*0.5hr (away from enemies) but within the hill. Rotate-out ('2') only if a mate is in the hill and hp < 30%: go to 0.85hr on the far side.

Pre-shift: ring factor → target = c + (target - c)*0.3.

Then followPath.

Fire control: same as before with focus bonus 260, and close-range fallback.

Close-range fallback: after the main selection, if (!best && nearest && nearest.d < 150 && !fireAim)... existing code does findBounce(nearest). Add: if still null and nearest.d < 150: aim at the nearest's predicted point; fire if shotClear (which checks allies + hit). Use fireCand = byId[nearest.e.id] (exists if t ≤ 1.6) — cand has px, py, er, d. If `friendly` was the reason, shotClear also fails → no fire. Fine.

Additionally, "lastFire" forcing isn't needed.

Desired direction: same, with prefD depending: holdCentre → 90; else 150. Outside the hill and no mate inside → no positive radial.

Dodge: same with BLK clearance.

Stuck: as before, but also when tracks exist after stuckT > 1.0.

Radio out: focus call '打' + botId when I have an in-hill target and no focus active, every 150 ticks. On hill entering: no '5'. On shift detection: don't say '转' (the captain calls it) — but if I detect the hill moved and no ally said 转 in the last 2s, I could say '转'. Cheap: say '转' on hill change. OK.

Opening line. Kill lines.

Also the `m.rev` logic etc. same.

One more consideration: the allies' `say` parse `m.heard` keyed by a.id.

Write the final code now, carefully.

Also ensure `out.aimAngle` initial. And `m.rv` reset: also clear m.faceX etc.? mapKey changes per match: memory resets each match ("memory 每辆车独享，每局重置"). OK.

The enemy bias:

```js
  let ebx = faceX, eby = faceY, en = 0;
  { let cx = 0, cy = 0; for (const e of enemies) if (hyp(e.x - hx, e.y - hy) < 380) { cx += e.x - hx; cy += e.y - hy; en++; }
    if (en) { const L = hyp(cx, cy); if (L > 1) { ebx = cx / L; eby = cy / L; } } }
```
Enemies on opposite sides cancel → fallback: nearest enemy to the hill direction. Add: if |cx|+|cy| small use nearest-to-hill enemy.

Now the retro text. Must be concise, data-backed, in Chinese. Then 战术笔记 full text, then 赛后发言 (≤ a couple of sentences; radio max 24 chars is for say). Then code.

Retro content:
1. Deciding fact: two matches (十字要塞 907 帧、空旷狙击场 769 帧) ended with the enemy team at 100 points in under 16s, with nobody on my team in the circle: my hillScore 0 in both, hp 100 at the end, 42 and 28 damage. 4 matches' 29.25 hill points all came from the brick maze. Being outside the circle cost 2 wins (team win +8 and points).
2. Cause not located: I can't see from the report why I never entered; the hypothesis is the old goal logic (enemy-facing side + slot offset + keep-distance 170px from exposed enemy) keeping me on the rim; unverified.
3. Fatal sequence: match 4 ticks 720–858, 10 snapshots all fire:false while being hit at 36–85px, 138 ticks. Could have fired 2 times. Cause unverified (cooldown timing / ally-block drop).
4. What changed: (a) wing point is inside the circle (0.6r), and when no teammate is in the circle I go in; (b) radio: 打/接/转; (c) pickup assignments; (d) path clearance 14 → 18.5px to cut the wall-stuck (2.09%); (e) close-range fallback fire.
5. Verification next round: per match hillSec ≥ 8s and hillScore > 0 in all 4 matches; stuck < 1.5%; blocked shots < 10%; whether the first "打" call was answered (can't measure directly — skip).

Note that squad4 differs: exclusive scoring, 4 teams, so entering the circle stops the other team's scoring.

Write the notes (private) full text.

Say line for 赛后发言: one or two sentences in the lounge. e.g. "上轮两局我在圈外看对手十几秒满分，这轮金队左翼我站圈里。Neon，四象限那发账记着。" Count chars for radio? 赛后发言 goes to the lounge, not limited to 24 (the say is). Keep it short anyway.

Now write the code fully. I need to be careful about correctness.

```js
function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;
  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {}, SC = state.scenario || {};
  ...
```

I'll write the whole thing in the answer. Double-check a few details:

- `clearLine(x0,y0,x1,y1,rad)` samples; used for movement (rad=CLR=18.5) and exposure (rad 0).
- In the dodge `blocked` uses BLK=17.
- Wall repulsion: distance threshold 70 → use d < TR+34 and weight 3.2.

The base control "look" check: `solidAt(S.x + cos*look, ...)` single point; make it 3 points (centre and ±14 perpendicular). Fine.

Check the `simulate`: fine.

Focus: `focusId`.

Fire control `best` loop: as before.

One more: when `covering`, focus target = enemy nearest to the hurt ally; implement by setting a temp focus: if covering and no radio focus: find ally with the lowest hp; the nearest enemy to that ally within 260px → +150 score. I'll implement via `coverTarget` id.

Also the wing2 shield. And heal yield.

Let me write out the final code.

```js
  // ---------- pickups ----------
  let pickup = null, pkScore = 14;
  const wing2Alive = allies.some(a => a.botId === WING2);
  const toHX = hx - S.x, toHY = hy - S.y, toHD = hyp(toHX, toHY) || 1;
  for (const p of pickups) {
    const dxp = p.x - S.x, dyp = p.y - S.y, d = hyp(dxp, dyp);
    if (d > 360) continue;
    let v = 0;
    if (p.type === 'heal') {
      if (S.hp >= maxHp * 0.62) continue;
      v = (maxHp - S.hp) * 0.6 + 20;
      let yieldIt = false;
      for (const a of allies) if (a.hp < S.hp - 10 && hyp(a.x - p.x, a.y - p.y) + 50 < d) { yieldIt = true; break; }
      if (yieldIt) continue;
    } else {
      if (S.shield || S.rapid) continue;  // careful per type
```
Write per type properly.

Off-line: `const off = Math.abs(dxp * toHY - dyp * toHX) / toHD;` (cross product / length). Skip if off > 110 && d > 80.

Now the full code. Also keep `say` ≤ 24 chars.

Potential issue: `m.heard` persists; fine.

Final check on the `holdCentre` goal: c + eb*0.2hr.

Clamp all targets within 0.7hr of centre.

Low HP handling inside: if hp < 35% and a heal pickup exists → pickup goal (handled by pickup selection: heal taken when hp < 62%). Otherwise: target = c - eb*0.55hr (far side inside hill) if matesIn ≥ 1 else stay.

Let me write everything.

For the direction vector section with holdCentre/outside: 

```js
  const mustEnter = !myIn && matesIn === 0;
  ...
  if (exposed) {
    const radial = clamp((d - prefD) / 130, -1, 1);
    const w = mustEnter ? 1.5 : (myIn ? 0.8 : 1.2);
    add(ux * radial, uy * radial, w);
```
When mustEnter, prefD = 80 → radial negative → approaches. Good.

Strafe constraint: `strafeOk` requires inside hr-14 unless pickup — this blocks strafing outside the hill when I'm far away (strafe zeroed). Relax: inside hr - 14 OR distance to hill > hr + 60 (free to strafe outside far away). OK.

Write the answer. Keep prose tight.

## 完整回复

## 复盘与思考

**最亏的一件事：两局全程没进圈，对手十几秒就满分。**
- 十字要塞（907 帧）和空旷狙击场（769 帧），对手都在 13～15 秒内独占据点拿到 100 分获胜。
- 这两局我的据点分是 0，结束时血量 100，伤害分别只有 42 和 28。
- 29.25 据点分全部来自砖墙迷宫一局。
- 站在圈外既不得分，也没能打断对手独占，两局的胜队 +8 分就是这样丢的。

**原因没有定位。** 战报里看不到我当时的目标点。我的猜想是旧版目标点一直压在圈沿外侧，加上对 exposed 敌人保持 170px 的推力，使我停在圈外；这一点未经逐帧验证。

**阵亡那一段没还手。** 四象限据点第 720～858 帧，10 个快照 `fire` 全是 false，对手在 36～85px 内把我从 58 血打到 0。这 2.3 秒按冷却至少能打 2 发。原因同样未验证，可能是快照都落在冷却期，也可能是旧火控因队友贴近弹道而丢弃目标。

**卡墙。** 卡墙率 2.09%，十字要塞 2.87%、砖墙迷宫 3.19%。旧版寻路贴墙余量只有 14px，而车身半径是 18px，所以容易蹭墙。

**这版的改动：**
1. **左翼点挪进圈内。** 左翼目标点在据点内约 0.6 倍半径处；只要队里没人在圈内而我不在，就直接进圈。四方局里我进圈还能打断对手独占。
2. **落实队长约定。** 解析队友的「打＋目标」「接」「转」。集火目标权重提高，听到「接」时掩护血量最低的队友，听到「转」后全速去新圈。
3. **道具分工。** 维修包让给更低血的队友，护盾留给 hy-4-flash，极速我顺路拿（偏离路线超过 110px 就不绕）。
4. **贴墙余量从 14px 改为 18.5px**，并加强离墙的推力。
5. **近距离兜底开火。** 没有首选目标且敌人在 150px 内时，照常解算并验弹道开火。

**下一轮验证：**
- 四局每局据点分都大于 0，圈内时间不低于 8 秒。
- 卡墙率低于 1.5%，阻挡率低于 10%。
- 再出现「满血存活但据点分为 0」的局，就说明进圈逻辑仍有问题。

## 战术笔记

- 第 5 轮 squad2 6v6：第 9 名，24.5 分（原始 15.29），1 胜 2 杀，命中 37.31%（67 发 25 中），伤害 312，受伤 142，均存 19.31 秒，据点 29.25（全部来自砖墙迷宫）。
- 十字要塞和空旷狙击场两局据点分为 0、满血存活，对手 13～15 秒独占满分。站圈外是最大的亏损，原因未定位，猜想是旧目标点偏圈沿外侧。
- 四象限第 720～858 帧，10 个快照都没有开火，被 36～85px 内的对手打掉。
- 第 6 轮 squad4 3v3v3v3，4 图 4 局，每局 90 秒，无缩圈，无友伤。据点半径 92px，每 18 秒转移，独占每秒 +10，100 分胜；多队同在圈内时停分。
- 金队分工（队长 gpt-6-2-sol）：队长先进圈；我走左翼，面朝据点，卡在圈内约 0.6 倍半径处；hy-4-flash 走右翼打交叉火力。开局道具：维修包 (560,360) 给最低血，护盾 (220,360) 给 hy-4-flash，极速 (900,360) 给我。
- 无线电：「打＋方位或 id」全队集火圈内目标，优先残血；「接」hy-4-flash 接圈、我掩护队长撤；「转」换点，hy-4-flash 探新圈，我掩护，队长跟进。我自己报点用「打＋botId」。
- 本版要点：左翼点在圈内；队内无人进圈时我直接进；解析「打／接／转」；道具分工；寻路贴墙余量 18.5px；150px 内兜底开火；折射只在有把握时打。
- 下轮看：每局据点分与圈内秒数、卡墙率、阻挡率、近距开火次数、4 局胜场。

## 赛后发言

上轮两局我满血站在圈外，看对手十几秒拿满 100 分，这 29 分的据点分全是砖墙迷宫一局挣的。这轮金队左翼，我站圈里。Neon，四象限最后那三炮的账还记着。

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_LINE = '金队左翼到位，圈里见';
const KILL_LINES = ['GLM 收头，下一个是谁', '圈内别想安静得分', '提前量算对了', '这发是借墙打的，签收'];
const CAPTAIN = 'gpt-6-2-sol', WING2 = 'hy-4-flash';

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {}, SC = state.scenario || {};
  const BSPD = num(R.bulletSpeed, 360), TSPD = num(R.tankSpeed, 105);
  const DMG = num(R.damage, 14) || 14, BMAX = Math.max(0, num(R.bounces, 1));
  const CTR = num(C.chassisTurnRate, 3.8), TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const maxHp = num(S.maxHp, 100) || 100;
  const lowHp = S.hp < maxHp * 0.5;
  const CLR = TR + 0.5, BLK = TR - 1, myTeam = S.team;
  const mapKey = [state.rulesVersion, SC.mapIndex, SC.matchIndex].join(':');
  if (m.rv !== state.rulesVersion) { m.rv = state.rulesVersion; m.plan = null; m.hx = undefined; }
  if (!m.heard) m.heard = Object.create(null);

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2), T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];
  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);

  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : 0;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    return t === T_BRICK && brickAlive(c, r);
  }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function clearLine(x0, y0, x1, y1, rad) {
    const dx = x1 - x0, dy = y1 - y0, d = hyp(dx, dy);
    if (d < 1) return true;
    const ux = dx / d, uy = dy / d, n = Math.ceil(d / 10), step = d / n;
    const px = -uy * rad, py = ux * rad;
    for (let i = 1; i <= n; i++) {
      const s = step * i, x = x0 + ux * s, y = y0 + uy * s;
      if (solidAt(x, y) || solidAt(x + px, y + py) || solidAt(x - px, y - py)) return false;
    }
    return true;
  }

  // ---------- bullet simulation (steel and bounds reflect, bricks absorb) ----------
  function walk(x, y, dx, dy, b, maxB, steps, cb, SL) {
    for (let i = 0; i < steps; i++) {
      let nx = x + dx * SL, ny = y + dy * SL, hit = false;
      if (nx < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * BR - nx; dx = -dx; hit = true; }
      else if (nx > W - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; nx = 2 * (W - BR) - nx; dx = -dx; hit = true; }
      if (ny < BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * BR - ny; dy = -dy; hit = true; }
      else if (ny > H - BR) { if (b >= maxB) return { end: 'wall', x: nx, y: ny, i }; b++; ny = 2 * (H - BR) - ny; dy = -dy; hit = true; }
      if (hit) { x = nx; y = ny; if (cb && cb(x, y, i)) return { end: 'cb', x, y, i }; continue; }
      const c = Math.floor(nx / TS), r = Math.floor(ny / TS);
      if (c !== Math.floor(x / TS) || r !== Math.floor(y / TS)) {
        const t = tile(c, r);
        if (t === T_STEEL) {
          if (b >= maxB) return { end: 'steel', x: nx, y: ny, i };
          b++;
          const pc = Math.floor(x / TS), pr = Math.floor(y / TS);
          if (c !== pc) { nx = dx > 0 ? c * TS - BR : (c + 1) * TS + BR; dx = -dx; }
          if (r !== pr) { ny = dy > 0 ? r * TS - BR : (r + 1) * TS + BR; dy = -dy; }
          x = nx; y = ny;
          continue;
        }
        if (t === T_BRICK && brickAlive(c, r)) return { end: 'brick', x: nx, y: ny, i, c, r };
      }
      x = nx; y = ny;
      if (cb && cb(x, y, i)) return { end: 'cb', x, y, i };
    }
    return { end: 'max', x, y, i: steps };
  }
  function intercept(sx, sy, tx, ty, vx, vy) {
    const rx = tx - sx, ry = ty - sy;
    const a = vx * vx + vy * vy - BSPD * BSPD, b = 2 * (rx * vx + ry * vy), c = rx * rx + ry * ry;
    let best = Infinity;
    if (Math.abs(a) < 1e-6) {
      if (Math.abs(b) > 1e-6) { const t = -c / b; if (t > 0) best = t; }
    } else {
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc), t1 = (-b + s) / (2 * a), t2 = (-b - s) / (2 * a);
        if (t1 > 0) best = t1;
        if (t2 > 0 && t2 < best) best = t2;
      }
    }
    if (!isFinite(best)) best = Math.sqrt(c) / BSPD;
    return best;
  }

  // ---------- context ----------
  const enemies = [];
  for (const e of (state.enemies || [])) if (e && e.hp > 0) enemies.push(e);
  const allies = (state.allies || []).filter(a => a && a.hp > 0);
  const bullets = state.bullets || [], pickups = state.pickups || [];

  // ---------- hill ----------
  const HL = state.hill || {};
  const hasHill = HL.active !== false && isFinite(HL.x) && isFinite(HL.y);
  const hx = hasHill ? HL.x : W / 2, hy = hasHill ? HL.y : H / 2;
  const hr = hasHill && isFinite(HL.radius) ? HL.radius : 92;
  const shiftAt = isFinite(HL.nextShiftTick) ? HL.nextShiftTick : Infinity;
  if (m.hx === undefined || hyp(m.hx - hx, m.hy - hy) > 6) {
    if (m.hx !== undefined) {
      m.plan = null; m.shiftT = tick;
      if (tick - num(m.shiftSaid, -999) > 120 && !allies.some(a => a.say && a.say[0] === '转')) {
        m.sayText = '转'; m.sayUntil = tick + 45; m.shiftSaid = tick;
      }
    }
    m.hx = hx; m.hy = hy;
    const fx = S.x - hx, fy = S.y - hy, L = hyp(fx, fy) || 1;
    m.faceX = fx / L; m.faceY = fy / L;
  }
  const faceX = num(m.faceX, 1), faceY = num(m.faceY, 0);
  const leftX = -faceY, leftY = faceX;
  const preShift = shiftAt > tick && shiftAt - tick < 300;
  const inHill = (o) => hyp(o.x - hx, o.y - hy) < hr;
  const myIn = inHill(S);
  let foesIn = 0;
  for (const e of enemies) if (inHill(e)) foesIn++;
  const matesIn = allies.reduce((n, a) => n + (inHill(a) ? 1 : 0), 0);

  // enemy pressure direction, seen from the hill
  let ebx = -faceX, eby = -faceY;
  {
    let cx = 0, cy = 0, n = 0, bd = Infinity, bx = 0, by = 0;
    for (const e of enemies) {
      const d = hyp(e.x - hx, e.y - hy);
      if (d < 380) { cx += e.x - hx; cy += e.y - hy; n++; }
      if (d < bd) { bd = d; bx = e.x - hx; by = e.y - hy; }
    }
    const L = hyp(cx, cy);
    if (n && L > 40) { ebx = cx / L; eby = cy / L; }
    else if (n && hyp(bx, by) > 1) { ebx = bx / hyp(bx, by); eby = by / hyp(bx, by); }
  }

  // ---------- radio: 打+target focus, 接 cover, 转 shift ----------
  for (const a of allies) {
    if (!a.say || m.heard[a.id] === a.say) continue;
    m.heard[a.id] = a.say;
    const s = a.say;
    if (s[0] === '转') { m.shiftT = tick; continue; }
    if (s[0] === '接') { m.coverUntil = tick + 300; continue; }
    if (s[0] !== '打' && s[0] !== '1') continue;
    let hit = null;
    for (const e of enemies) if (e.botId && s.indexOf(e.botId) >= 0) { hit = e; break; }
    if (!hit && s[0] === '打') {
      let dx = 0, dy = 0;
      if (/东|右/.test(s)) dx += 1;
      if (/西|左/.test(s)) dx -= 1;
      if (/南|下/.test(s)) dy += 1;
      if (/北|上/.test(s)) dy -= 1;
      if (dx || dy) {
        let bv = -Infinity;
        for (const e of enemies) {
          const d = hyp(e.x - hx, e.y - hy) + 1;
          const v = ((e.x - hx) * dx + (e.y - hy) * dy) / d;
          if (v > bv) { bv = v; hit = e; }
        }
      }
    }
    if (hit) { m.focusId = hit.id; m.focusUntil = tick + 240; }
  }
  const focusId = (m.focusUntil > tick) ? m.focusId : undefined;
  const covering = m.coverUntil > tick;
  let coverId;
  if (covering && focusId === undefined) {
    let hurt = null;
    for (const a of allies) if (!hurt || a.hp < hurt.hp) hurt = a;
    if (hurt) {
      let bd = 260;
      for (const e of enemies) { const d = hyp(e.x - hurt.x, e.y - hurt.y); if (d < bd) { bd = d; coverId = e.id; } }
    }
  }

  // ---------- bullet tracks: real bullets, plus hypothetical shots from guns aimed at me ----------
  const HZ = 46, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1 || hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, DMG) / DMG });
  }
  for (const e of enemies) {
    if (hyp(e.x - S.x, e.y - S.y) > 320 || (e.cooldown || 0) > 0.12) continue;
    const ta = e.turretAngle || 0;
    if (Math.abs(na(Math.atan2(S.y - e.y, S.x - e.x) - ta)) > 0.13) continue;
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    let x = e.x + Math.cos(ta) * ((e.radius || 18) + 2), y = e.y + Math.sin(ta) * ((e.radius || 18) + 2);
    for (let k = 0; k <= HZ; k++) {
      p[2 * k] = x; p[2 * k + 1] = y;
      x += Math.cos(ta) * BSPD * dt; y += Math.sin(ta) * BSPD * dt;
    }
    tracks.push({ p, dmg: 0.45 });
  }

  // ---------- pickups: heal to the lowest hp, shield to the other wing, rapid is mine ----------
  let pickup = null, pkScore = 14;
  const wing2Alive = allies.some(a => a.botId === WING2);
  const toHX = hx - S.x, toHY = hy - S.y, toHD = hyp(toHX, toHY) || 1;
  for (const p of pickups) {
    const dxp = p.x - S.x, dyp = p.y - S.y, d = hyp(dxp, dyp);
    if (d > 360) continue;
    let v = 0;
    if (p.type === 'heal') {
      if (S.hp >= maxHp * 0.62) continue;
      v = (maxHp - S.hp) * 0.6 + 20;
      let yieldIt = false;
      for (const a of allies) if (a.hp < S.hp - 10 && hyp(a.x - p.x, a.y - p.y) + 50 < d) { yieldIt = true; break; }
      if (yieldIt) continue;
    } else {
      if (p.type === 'shield') { if (S.shield) continue; if (wing2Alive && d > 60) continue; v = 70; }
      else if (p.type === 'rapid') { if (S.rapid) continue; v = 50; }
      if (v > 0) {
        if (d > 260) continue;
        const off = Math.abs(dxp * toHY - dyp * toHX) / toHD;
        if (off > 110 && d > 80) continue;
        if (lowHp) v *= 0.4;
      }
    }
    if (v <= 0) continue;
    let eNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + 40 < d) v *= 0.35;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- pathfinding ----------
  function dijkstra(gc, gr, allowBrick) {
    const okc = (c, r) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      const t = tile(c, r);
      if (t === T_STEEL) return false;
      return allowBrick || t !== T_BRICK || !brickAlive(c, r);
    };
    if (!okc(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++)
        for (let dr = -rad; dr <= rad && !found; dr++)
          for (let dc = -rad; dc <= rad; dc++)
            if (okc(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
    }
    const N = COLS * ROWS, D = new Float64Array(N), done = new Uint8Array(N);
    for (let i = 0; i < N; i++) D[i] = Infinity;
    D[gr * COLS + gc] = 0;
    const si = r0 * COLS + c0;
    for (let it = 0; it < N; it++) {
      let bi = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && D[i] < bd) { bd = D[i]; bi = i; }
      if (bi < 0) break;
      done[bi] = 1;
      if (bi === si) break;
      const bc = bi % COLS, br = (bi - bc) / COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = bc + dc, r = br + dr;
          if (!okc(c, r)) continue;
          if (dc && dr && (!okc(bc + dc, br) || !okc(bc, br + dr))) continue;
          const t = tile(c, r);
          let co = (t === T_BRICK && brickAlive(c, r)) ? 8 : (t === T_MUD ? 3 : (t === T_BOOST ? 0.6 : 1));
          if (dc && dr) co *= 1.414;
          const ni = r * COLS + c, nd = bd + co;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR)) return { x: gx, y: gy, brick: false };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 15 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, allow: false, dist: dijkstra(gc, gr, false) };
    }
    let D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0]) && !m.plan.allow) {
      m.plan.allow = true; m.plan.dist = dijkstra(gc, gr, true); D = m.plan.dist;
    }
    if (!isFinite(D[r0 * COLS + c0]) || (c0 === gc && r0 === gr)) return { x: gx, y: gy, brick: solidAt(gx, gy) };
    const allow = m.plan.allow;
    const okc = (c, r) => {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      const t = tile(c, r);
      return t !== T_STEEL && (allow || t !== T_BRICK || !brickAlive(c, r));
    };
    const nextCell = (cc, rr, pc, pr) => {
      let bc = -1, br = -1, bd = D[rr * COLS + cc];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue;
          const c = cc + dc, r = rr + dr;
          if (!okc(c, r) || (c === pc && r === pr)) continue;
          if (dc && dr && (!okc(cc + dc, rr) || !okc(cc, rr + dr))) continue;
          const v = D[r * COLS + c];
          if (v < bd) { bd = v; bc = c; br = r; }
        }
      }
      return (bc >= 0) ? { c: bc, r: br } : null;
    };
    let n = nextCell(c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy, brick: false };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(cc, rr, pc, pr);
      if (!n2) break;
      const w2x = n2.c * TS + TS / 2, w2y = n2.r * TS + TS / 2;
      if (!clearLine(S.x, S.y, w2x, w2y, CLR)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    const wx = cc * TS + TS / 2, wy = rr * TS + TS / 2;
    return { x: wx, y: wy, brick: solidAt(wx, wy) };
  }

  // ---------- goal: left wing spot inside the ring; enter the ring when nobody holds it ----------
  const captainAlive = allies.some(a => a.botId === CAPTAIN);
  const captainIn = allies.some(a => a.botId === CAPTAIN && inHill(a));
  const wing2In = allies.some(a => a.botId === WING2 && inHill(a));
  const mustEnter = !myIn && matesIn === 0;
  let holdCentre = mustEnter || (!captainAlive && !wing2In && !covering);
  let ox, oy;
  if (holdCentre) {
    ox = ebx * hr * 0.2; oy = eby * hr * 0.2;
  } else if (captainIn && S.hp < maxHp * 0.35 && foesIn === 0) {
    ox = -ebx * hr * 0.55; oy = -eby * hr * 0.55;
  } else {
    ox = leftX * hr * 0.56 + faceX * hr * 0.18 + ebx * hr * 0.1;
    oy = leftY * hr * 0.56 + faceY * hr * 0.18 + eby * hr * 0.1;
  }
  { const L = hyp(ox, oy), lim = hr * 0.68; if (L > lim) { ox *= lim / L; oy *= lim / L; } }
  if (preShift && myIn) { ox *= 0.3; oy *= 0.3; }
  let gx = hx + ox, gy = hy + oy;
  const shifting = tick - num(m.shiftT, -999) < 150;
  const path = followPath(pickup ? pickup.x : gx, pickup ? pickup.y : gy);
  const brickGoal = !pickup && path.brick && hyp(path.x - S.x, path.y - S.y) < 200;

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  let nearest = null;
  for (const e of enemies) { const d = hyp(e.x - S.x, e.y - S.y); if (!nearest || d < nearest.d) nearest = { e, d }; }
  const byId = Object.create(null);
  let best = null, blockedBest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d > 600) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.6) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      for (const a of allies) {
        if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; return true; }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly) continue;
    const eh = hyp(e.x - hx, e.y - hy);
    const spd = hyp(e.vx || 0, e.vy || 0);
    let score = 400 - d * 0.6 - t * 160;
    if (eh < hr + 30) score += 220; else if (eh < hr + 140) score += 80;
    if (e.hp <= DMG) score += 200; else if (e.hp <= DMG * 2) score += 110;
    if (e.shield) score -= 30;
    if (e.id === focusId) score += 260;
    if (e.id === coverId) score += 150;
    if (spd < 20) score += 40;
    if (d < 130) score += 60;
    const cand = { e, d, t, aim, er, px, py, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 90 && keep.score > best.score - 80) best = keep;
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // single-bounce shot off arena bounds or steel faces (mirror geometry), verified by simulation
  const findBounce = (e) => {
    if (m.steelKey !== mapKey) {
      m.steelKey = mapKey; m.steel = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === T_STEEL) m.steel.push([c, r]);
    }
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t0 = hyp(e.x - S.x, e.y - S.y) * 1.2 / BSPD;
    const qx = e.x + evx * t0, qy = e.y + evy * t0;
    const er = e.radius || 18;
    const cands = [];
    const consider = (mx, my, isVert, w, lo, hi) => {
      const dx = mx - S.x, dy = my - S.y, L = hyp(dx, dy);
      if (L > 520 || L < 70) return;
      let s, bp;
      if (isVert) { if (Math.abs(dx) < 1e-6) return; s = (w - S.x) / dx; bp = S.y + dy * s; }
      else { if (Math.abs(dy) < 1e-6) return; s = (w - S.y) / dy; bp = S.x + dx * s; }
      if (!(s > 0.03 && s < 0.97)) return;
      if (bp < lo || bp > hi) return;
      cands.push({ aim: Math.atan2(dy, dx), L });
    };
    consider(-qx, qy, true, BR, BR, H - BR);
    consider(2 * W - qx, qy, true, W - BR, BR, H - BR);
    consider(qx, -qy, false, BR, BR, W - BR);
    consider(qx, 2 * H - qy, false, H - BR, BR, W - BR);
    for (const s of m.steel) {
      const x0 = s[0] * TS, x1 = x0 + TS, y0 = s[1] * TS, y1 = y0 + TS;
      const cx = x0 + TS / 2, cy = y0 + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 440 || hyp(cx - qx, cy - qy) > 440) continue;
      consider(2 * (x0 - BR) - qx, qy, true, x0 - BR, y0 + 7, y1 - 7);
      consider(2 * (x1 + BR) - qx, qy, true, x1 + BR, y0 + 7, y1 - 7);
      consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x0 + 7, x1 - 7);
      consider(qx, 2 * (y1 + BR) - qy, false, y1 + BR, x0 + 7, x1 - 7);
    }
    cands.sort((a, b) => a.L - b.L);
    let tries = 0;
    for (const cd of cands) {
      if (tries++ >= 4) break;
      const t = cd.L / BSPD + 0.03;
      const px = e.x + evx * t, py = e.y + evy * t;
      let ok = false;
      const ca = Math.cos(cd.aim), sa = Math.sin(cd.aim);
      walk(S.x + ca * (TR + 2), S.y + sa * (TR + 2), ca, sa, 0, 1, Math.ceil(cd.L / 6) + 6, (x, y) => {
        for (const a of allies) if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  // verify the shot along the angle the barrel really has this frame
  const shotClear = (cand, ang) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let ok = false;
    walk(S.x + ca * (TR + 3), S.y + sa * (TR + 3), ca, sa, 0, BMAX, Math.ceil(cand.d / 6) + 6, (x, y) => {
      for (const a of allies) if (hyp(a.x - S.x, a.y - S.y) < 46 && hyp(a.x - x, a.y - y) < TR + BR + 1) return true;
      if (hyp(x - cand.px, y - cand.py) < cand.er + BR - 2) { ok = true; return true; }
      return false;
    }, 6);
    return ok;
  };

  let fireAim = null, fireTol = 0.03, fireKind = 'direct', fireCand = null;
  if (best) {
    fireAim = best.aim; fireCand = best;
    fireTol = clamp(best.er / Math.max(best.d, 40) * 0.8 + (best.d < 150 ? 0.04 : 0), 0.025, 0.1);
  } else if (nearest && nearest.d < 440) {
    const bA = findBounce(nearest.e);
    if (bA !== null) { fireAim = bA; fireTol = 0.02; fireKind = 'bounce'; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 320 && dur[blockedBest.res.r] &&
             dur[blockedBest.res.r][blockedBest.res.c] === 1 && hyp(blockedBest.e.x - hx, blockedBest.e.y - hy) < hr + 60) {
      fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x); fireTol = 0.05; fireKind = 'brick';
    }
  }
  // close range: always track and take the shot if the barrel line is clear of allies
  if (fireAim === null && nearest && nearest.d < 150) {
    const cand = byId[nearest.e.id];
    if (cand) { fireAim = cand.aim; fireCand = cand; fireTol = 0.05; fireKind = 'direct'; }
  }
  if (fireAim === null && brickGoal) {
    fireAim = Math.atan2(path.y - S.y, path.x - S.x); fireTol = 0.06; fireKind = 'brick';
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    const err = na(fireAim - turret);
    if (ready && Math.abs(err) < fireTol) {
      let go = true;
      if (fireKind === 'direct') go = shotClear(fireCand, Math.abs(err) < 0.02 ? fireAim : turret);
      out.fire = go;
    }
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- desired direction ----------
  let wx = 0, wy = 0;
  const add = (x, y, w) => { wx += x * w; wy += y * w; };
  let exposed = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 430 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  if (m.strafeDir === undefined) m.strafeDir = 1;
  if (m.flipAt === undefined || tick > m.flipAt) { m.strafeDir = rnd() < 0.5 ? -1 : 1; m.flipAt = tick + 30 + rnd() * 40; }
  if (exposed && Math.abs(na(Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x) - (exposed.e.turretAngle || 0))) < 0.14 &&
      tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  {
    const g = path, gd = hyp(g.x - S.x, g.y - S.y);
    let w = pickup ? 2.2 : (myIn ? 1.0 : 1.7);
    if (mustEnter || shifting) w = 2.6;
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, w);
  }
  if (!pickup) {
    const dH = hyp(S.x - hx, S.y - hy);
    if (dH > hr - 24 && dH > 1) add((hx - S.x) / dH, (hy - S.y) / dH, mustEnter ? 4.5 : 3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const prefD = mustEnter ? 80 : 150;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, mustEnter ? 1.5 : (myIn ? 0.8 : 1.2));
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    const dH = hyp(S.x - hx, S.y - hy);
    const strafeOk = (x, y) => !solidAt(x, y) && (pickup || hyp(x - hx, y - hy) < hr - 14 || dH > hr + 60);
    if (!strafeOk(S.x + sx * 60, S.y + sy * 60)) {
      sx = -sx; sy = -sy;
      if (!strafeOk(S.x + sx * 60, S.y + sy * 60)) { sx = 0; sy = 0; }
    }
    add(sx, sy, 1.1);
  } else if (fireAim === null && nearest && nearest.d < 300) {
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.0);
  }
  // walls: keep half a body of clearance
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      const reach = TR + 34;
      if (d > reach || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((reach - d) / reach, 2) * 3.2);
    }
  }
  // separation
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 120 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (120 - d) / 120 * 1.5);
  }
  for (const o of allies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.0);
  }

  // ---------- base control ----------
  const ang = S.angle || 0, spd = hyp(S.vx || 0, S.vy || 0);
  const wl = hyp(wx, wy);
  let moveG = 0, turnG = 0;
  if (wl > 0.05) {
    const eF = na(Math.atan2(wy, wx) - ang);
    let rev = false;
    if (m.rev ? Math.abs(eF) > 1.7 : Math.abs(eF) > 2.3) rev = true;
    m.rev = rev;
    const e = rev ? na(eF - PI) : eF;
    turnG = clamp(e * 2.5, -1, 1);
    moveG = rev ? -1 : 1;
    if (Math.abs(e) > 1.9) moveG *= 0.6;
    const fx = rev ? -1 : 1, ca = Math.cos(ang), sa = Math.sin(ang), look = TR + 8 + Math.min(spd, 105) * 0.2;
    let wallAhead = false;
    for (let k = -1; k <= 1; k++) {
      const o = k * 14;
      if (solidAt(S.x + ca * fx * look - sa * o, S.y + sa * fx * look + ca * o)) { wallAhead = true; break; }
    }
    if (wallAhead) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge ----------
  if (tracks.length) {
    const ACC = 0.2;
    const tileAt = (x, y) => tile(Math.floor(x / TS), Math.floor(y / TS));
    const blocked = (x, y) => solidAt(x + BLK, y) || solidAt(x - BLK, y) || solidAt(x, y + BLK) || solidAt(x, y - BLK);
    const simulate = (mv, tn) => {
      const P = new Float64Array(2 * (HZ + 1));
      let x = S.x, y = S.y, h = ang, cvx = S.vx || 0, cvy = S.vy || 0;
      for (let k = 1; k <= HZ; k++) {
        h += tn * CTR * dt;
        const t = tileAt(x, y);
        const cap = TSPD * (t === T_MUD ? MUDS : (t === T_BOOST ? BST : 1));
        cvx += (Math.cos(h) * cap * mv - cvx) * ACC;
        cvy += (Math.sin(h) * cap * mv - cvy) * ACC;
        const nx = x + cvx * dt, ny = y + cvy * dt;
        if (blocked(nx, ny)) { cvx *= 0.2; cvy *= 0.2; } else { x = nx; y = ny; }
        P[2 * k] = x; P[2 * k + 1] = y;
      }
      return P;
    };
    const evalCand = (P, mv, tn, kind) => {
      let s = kind ? 1.2 : 0;
      if (!kind && mv === m.lastMv && Math.abs(tn - num(m.lastTn, 9)) < 0.06) s += 2.0;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        const x = P[2 * k], y = P[2 * k + 1], w = 1.3 - 0.8 * k / HZ;
        if (blocked(x, y)) s -= 1.5 * w;
        if (!pickup && hyp(x - hx, y - hy) > hr - 12) s -= 8 * w;
        for (let ti = 0; ti < tracks.length; ti++) {
          const p = tracks[ti].p, j = 2 * k;
          if (p[j] !== p[j]) continue;
          const d = hyp(x - p[j], y - p[j + 1]);
          if (d < HITR) s -= (150 + (HITR - d) * 6) * w * tracks[ti].dmg;
          else if (d < 60) s -= (60 - d) * 0.06 * w * tracks[ti].dmg;
        }
      }
      return s;
    };
    let bestS = -Infinity, bm = moveG, bt = turnG;
    const test = (mv, tn, kind) => {
      const s = evalCand(simulate(mv, tn), mv, tn, kind);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    };
    test(moveG, turnG, 1);
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 10; i++) test(i < 5 ? 1 : -1, TNS[i % 5], 0);
    out.move = bm; out.turn = bt;
    m.lastMv = bm; m.lastTn = bt;
  }

  // ---------- stuck recovery ----------
  const hardStuck = m.stuckT > 1.0;
  if (Math.abs(out.move) > 0.4 && spd < 12 && !brickGoal) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length || hardStuck) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  const sayNow = (txt, dur) => { m.sayText = txt; m.sayUntil = tick + dur; };
  if ((S.kills || 0) > (m.kills || 0)) { m.kills = S.kills || 0; sayNow(KILL_LINES[m.kills % KILL_LINES.length], 90); }
  if (tick <= 1 && !m.opened) { m.opened = true; sayNow(OPEN_LINE, 90); }
  if (best && focusId === undefined && tick - num(m.focusAt, -999) > 150 && hyp(best.e.x - hx, best.e.y - hy) < hr + 30) {
    m.focusAt = tick; m.focusId = best.e.id; m.focusUntil = tick + 240;
    sayNow('打' + (best.e.botId || ''), 60);
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
```