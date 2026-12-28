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