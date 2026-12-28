## RAW COT 原始思考链

Let me think carefully about this task. I need to produce a retro plus a full controller for the boss mode (泰坦讨伐). Rules: 4 matches, maps [0,1,2,3]: 十字要塞, 砖墙迷宫, 空旷狙击场, 四象限据点. Each match, the top 4 of the total leaderboard take turns as boss; others are hunters (no friendly fire among hunters). I'm rank 4 in the last round — "当前总榜前 4 名" — overall leaderboard. Could I be a boss? Possibly. So I must handle role=boss too.

Key mechanics:
- Boss: hp 900, damage 18.9, radius 24, shield at start, re-shield every 6 seconds. Boss kills +1, 100 damage +0.5, clear-win +12.
- Hunters: hp 100, damage 14. Last hit +3, per 100 damage to boss +2. When boss dies, hunters with damage or kills share victory, +4 each, survivors +1.
- Timeout with both alive = draw, only kill and damage points.

Shrinking: zone from frame 0, 10px/s, min radius 55 at ~61s.

As hunter: I need to deal damage to the boss (each 100 damage = +2 pts, so 900 hp → up to 18 points across all hunters), get +4 for victory if I've dealt damage, +1 if surviving. So: deal at least some damage, survive, and try to get last hit (+3). Kill on other hunters? Hunters are all one team "hunters", friendly fire off. So enemies[] probably includes only the boss (as enemy). If I'm boss, enemies[] includes all hunters.

Key considerations as hunter:
- Boss damage 18.9 per hit, with radius 24 (big target). Boss shield blocks one bullet, regen every 6 sec. So DPS effectively ~ (900 + ~15 shields*... ) Actually shield blocks one hit every 6 s. Over 90s, ~15 shields = 15 bullets absorbed. With 12 hunters shooting, the boss goes down quickly if they all shoot: 12 hunters × (1/0.82s) ≈ 14.6 shots/s × maybe 50% hit = 7 hits/s × 14 = 100 dps. Boss dies in ~10 seconds? Then damage is distributed: each hunter who hits gets damage points. Kill = last hit +3. So the match may be very short! Unless hunters are cautious. Actually many bots' controllers will probably be written by the other LLMs and they'd shoot the boss. Boss might die in 10–20 seconds. Then the points: +4 for those with damage, +1 survival. Total 900 HP + shields. Each 100 damage = 2 points. So max damage points for one hunter = 18 if solo.

Hmm, what matters: time-to-damage at the start. The boss starts at center (560,360). Hunters spawn around presumably. The boss has 900 hp and kills hunters with 6 hits (100/18.9 = 5.3 → 6 hits). The boss with cooldown 0.82s kills a hunter in ~5 seconds of sustained fire. So the boss is dangerous; being close to it is risky. Stay at range ~250–350, where dodging is easier (bullets travel 360 px/s; at 300px it's 0.83s of travel — easy to dodge with strafing).

Important: the scoring for hunters. Victory +4 requires having dealt damage. So priority 1: land at least one hit on the boss early. Priority 2: survive (boss kills hunters: each kill = +1 for boss). Priority 3: last hit (+3) — hard to time; but could try: when boss hp is low (< 14×... ) hmm. Actually last hit: the one whose bullet kills. If boss hp is ≤ 14 and I have a clear shot, fire. It's just luck mostly. But I could hold fire when boss hp is low and my shot wouldn't kill... no, other hunters are firing anyway. Just fire whenever ready.

Damage points: every 100 damage = 2 pts. So DPS on boss matters directly. Hit rate matters: aim at the boss with prediction (boss is big, radius 24, moves at 105? Probably tankSpeed the same). 

Also boss shield: "开局带盾，每 6 秒补盾" — shield blocks one bullet. When shield is up, the first bullet is absorbed (0 damage). With 12 hunters shooting, shields go down instantly. Not a concern for me; just fire.

As boss (if I'm in top 4 of total leaderboard... the current total standings: astra 1, neon 2, helium 3, deepseek 5th with 34.98, me 4th with 39.29. So yes! I'm in the top 4 of the current overall leaderboard (astra 67.94, neon 63.25, helium 60.98, me 39.29, deepseek 34.98). So I WILL be the boss in one of the 4 matches — "每局由当前总榜前 4 名轮流担任泰坦". So I'm likely boss in one match (maybe match 4 or by ranking order: match 1 astra, match 2 neon, match 3 helium, match 4 me? "轮流" — rotation order unknown). I must handle the boss role well. Boss scoring: each kill +1, per 100 damage +0.5, clear-win +12. With 12 hunters each 100 hp = 1200 hp total; killing all = 12 kills = 12 pts + 6 damage + 12 = 30 pts. As boss, timeout with hunters alive = draw, only kill/damage points. So as boss: maximize kills. Each kill is +1 and 100 dmg gives 0.5, so kill = 1.5 total. Survive: hp 900+shields.

Boss strategy: hunters have no friendly fire, so they can surround. Boss has damage 18.9: 6 hits per kill (5 hits = 94.5, so 6 hits). With cooldown 0.82 (and no rapid? pickups: boss can pick up rapid too maybe). Boss focus: target lowest-hp hunter with clear line; kill quickly to reduce DPS. Movement: keep moving to dodge, stay in zone (zone shrinks to 55 radius at 61s — boss radius 24; in final 29s everyone is crammed in a 110px diameter circle: boss diameter 48 fits). In the final circle, hunters can't dodge; the boss kills fast. But the boss probably dies before then. Hunters hp 100 each: 6 hits each. In 90 seconds, the boss can fire 110 shots; at 50% hit = 55 hits = 9 kills. Meanwhile 12 hunters hit the boss: needs 900/14 = 65 hits + shields. If hunters average 30% hit rate at ~1.2 shots/s each → 12×1.2×0.3 = 4.3 hits/s → 65 hits in 15 s. So the boss dies fast unless hunters are bad. So as boss, my survival depends on: dodging (moving constantly, unpredictable), using walls for cover (steel walls block bullets), and killing hunters quickly. Realistically as boss I'd get maybe 2–4 kills = 3–6 pts + 0.5×dmg/100... Each kill gives 100 dmg → 0.5. So ~1.5 per kill. 3 kills = 4.5 pts. Versus as hunter: 4 + dmg + 1 survival + 3 last hit.

OK whatever: I need a robust controller for both roles. Let me design:

**Common**: terrain, pathfinding, bullet tracking, dodge simulation, zone.

**Hunter role** (self.role === 'hunter' or team === 'hunters'):
- Target: boss (enemies[] contains the boss; enemies with role 'boss'). 
- Fire: aim at boss with prediction, verify line-of-fire (walls, allies in line — friendly fire off means bullets don't hurt allies? "联军免友伤" — bullets might pass through allies or be absorbed? Unknown. Safer: avoid shooting through allies if possible but don't block totally; if allies block, bullets in many engines with friendlyFire=false simply don't damage allies (pass through or vanish?). If vanish, it's wasted shots. I'll keep the ally check in line but if the ally is within very close range (<60px) and moving, allow. Hmm. Simpler: keep the check but as a soft penalty: prefer shots not through allies; if the only shot goes through an ally, still fire if the ally is closer than 80px (they'll likely move) — no wait, actually a blocking ally near me blocks consistently. Let me do: don't fire through allies within the line unless the ally is > 150 px away from me and boss is... ugh. Let me simply: skip candidates where an ally is within (TR+BR+2) of the line at a point before the target; with 12 hunters crowded, this could block a lot. In the previous FFA, allies was empty. In boss mode as hunter, allies = 11 others. If they crowd between me and the boss, I'd never fire. So position: keep a clear line by strafing (the anchor selection already scores exposure... in hunter mode I want exposure to the boss (to shoot) but at distance ~250-350).

  Decision: when an ally blocks the line, rate the shot as "blocked" and try to move laterally (strafe to get a clear angle). Fire only when clear. Add to movement: if blocked by ally, add lateral component relative to the boss line. OK.

  Also boss's bullets: damage 18.9. Dodge as usual.

- Distance: keep ~260–340 from boss. Boss bullets travel at 360; at 300px → 0.83 s. Strafing perpendicular at 105 px/s moves 87 px in that time; boss radius 24 with prediction... The other bosses (LLM-written) will lead their shots. Use the dodge simulator as is. The simulator uses tracks computed from actual bullets (already fired), 42 frames horizon (0.7 s). At 300 px distance, bullets take 0.83 s, so when fired they're 42 frames away — track p only covers 42 frames; evalCand compares my position at frame k with bullet at frame k. At k=42 bullet is at distance 300-0.7*360=48 px away. OK so horizon 42 covers it barely; for boss at distance 150, bullets arrive in 25 frames. Fine. Maybe extend HZ to 50. Cost: 11 candidates × 50 steps × tracks. Fine.

- Also hunters' bullets don't hurt me (same team, no friendly fire). Filter tracks by team: already skip same team bullets.

**Boss role**:
- Enemies: 12 hunters. Fire at best target: clear line, lowest hp priority, nearest. Kill-secure: prefer hp ≤ 18.9×n.
- Movement: stay in zone, keep away from clusters, use cover. Stay mobile. The dodge sim handles incoming bullets (up to many tracks: 12 hunters → 12 bullets at a time within 470px; the walk for each track is 42 steps; fine).
- Pickups: heal 40% of max hp = 360 hp for boss! Huge. Shield. Rapid. As boss, definitely go for heal pickups. Pickups spawn every 7s inside the zone. Priority high for heal.
- Zone: boss must stay in zone; at late game the circle is tiny (radius 55) and the boss radius 24 — the center. Everyone crowds; in the final circle, the boss can't dodge, but neither can hunters. Boss DPS 18.9 per 0.82s = 23 dps; kills a hunter every 5 s. Hunters 12 × hit rate... all at point blank → all hit → 12×14/0.82 = 205 dps → boss dies in 4 s. So the boss must kill before 61 s, or... realistically the boss can't win by timeout. Just maximize kills.

Scoring as boss: timeout with both alive = draw; kill and damage points only. So as boss: kills ×1 + dmg/100×0.5.

Now about which is more valuable? Both matter equally since I'll play 1 match as boss (probably) and 3 as hunter.

Hunter match: +4 shared victory if I dealt damage, +1 if alive, +2 per 100 dmg, +3 last hit. So as a hunter: guarantee damage ≥ 1 hit early (14 dmg → does "每造成 100 点有效伤害 +2 分" proportional? Likely proportional: 14 dmg → 0.28 pts). Victory +4 is the big one, plus +1 survival. So survival is worth: the boss kill is +1 for the boss. Survival matters for +1 only. But a dead hunter keeps the +4 (if boss dies after? "泰坦被击毁时，造成过有效伤害或完成击杀的联军共享胜利，各加 +4 分，存活者再加 +1 分" — dead hunters with damage also get +4). So as a hunter: deal damage, then don't die (−1 pt + no further damage points). Dying costs little: +1 and remaining damage opportunities. So hunters should be aggressive?! Interesting: a dead hunter who dealt damage still gets +4 when the boss dies. So the risk calculus: being aggressive costs only +1 survival + future damage points (2 per 100). Dealing 100 damage = 2 pts = 2× the survival bonus. So DPS on boss matters more than survival, as long as boss dies. If boss doesn't die (timeout) = draw, no +4. So all hunters must contribute to killing the boss: 900+shield HP within 90 s.

The boss's kill count costs the boss nothing... each hunter death gives the boss +1 (+0.5 dmg). Relative: my death gives a rival boss +1.5 pts. Hmm, in a round-robin where each of 4 top players is boss once, my death benefits a rival. But my +4 is unaffected.

Balance: moderate aggression: stay at 250–350 px, keep firing with high accuracy. Boss's hit rate against a strafing target at 300px by an LLM-written aim: probably 30–50%. 18.9 × 0.4/0.82 ≈ 9 dps → ~11 s to kill me if continuously exposed with clear line. Use cover intermittently: peek-and-shoot. Hard to engineer; the anchor system with exposure scoring does something like this. I'll set the preferred distance at 300 and weight cover moderately for hunters.

Actually, wait. Let me reconsider: which is worse—dying early with 14 dmg (0.28+4 = 4.28) or surviving with 200 dmg (4+4+1 = 9). Survival with sustained DPS is best. Dead early loses a lot of damage points (if the boss lives 30+ more seconds and I could do ~100 more dmg = 2 pts, and the +1). So staying alive is worth about 2-3 pts, while a kill-secure last hit is +3 (random).

For boss: with 12 hunters around, at the start they're probably spread at spawn positions around the edge. The boss at center. 

Now, an important detail: the boss's shield: `shield` field on enemy → my code already penalizes shield targets (−60 score), fine. Just one target anyway.

Boss fire-control against hunters: prediction of hunters' movement; hunters will strafe/dodge. Boss bullet 18.9 dmg; 6 hits to kill. Prefer targets with low hp (finish), clear line, and those who are close/stationary (easier to hit). Score: + (hp ≤ 18.9 → big bonus) + hp ≤ 37.8 medium + closeness.

Bounce shots: bounces = 1 now, no damage bonus. Mirror bounce shots against the boss: a nice tool when the boss hides behind walls, but boss is large (radius 24) so direct shots are mostly feasible. I'll keep findBounce (it uses BMAX=1; it's coded for single bounce) for both roles but limit cost. With 12 enemies as boss, only try bounce for nearest enemy when no direct shot. OK keep.

Now, the previous round's review. What actually affected win/loss? Data:
- Overall: rank 4, 39.29 pts, 1 win, 3 kills, hit rate 17.24% (232 shots, 40 hits), survival 49.49 s, deaths 3.
- Deaths: match 1 at tick 3093 by gemini-neon (0 bounces, direct at ~60 px), match 2 at tick 3383 by deepseek (direct, 61 px), match 4 at tick 1782 by astra (direct, 135 px). All three deaths by direct bullets, two of them in close range (<70 px) in a crossfire of 3+ shooters. Fire was false in all the death snapshots: at 2955–3093 "fire": false throughout with enemies within 60–130 px — at tick 3045 there are 4 incoming bullets, and I'm not firing at all for 150 frames (2.5 s)! Why? Looking at the commands: move flips between -1 and 1 each 15 frames (2955: -1, 2985: +1, 3000: -1, 3015: +1, 3030: +1, 3045: -1, 3060: -1, 3075: +1, 3090: -1). Throttle flip-flopping: the dodge simulator picks among {+1,-1}×turns with only a 0.6 stickiness bonus, so it oscillates → nearly stationary (jittering) while 3 enemies shoot at point-blank. Speed listed 105 but position barely changes (684→694→691→693→686→668→681→679→675→674→671). So in 138 frames (2.3 s), I moved ~13 px net. That's the dodge failing: it evaluates each candidate independently against the current bullet tracks, and picks reverse vs forward alternately; each is "safe" for the next 42 frames by its own simulation but the switching between them cancels movement. Also, in crossfire from 3 directions at 60–120 px, no choice is safe.

Also "fire: false" for the entire 2.3 s while gemini-neon is 60–100 px away: why not firing? Probably because the fire control found ally... no allies in ffa. Possible reasons: `best` null → fireAim null; ready && nearest.d < 480 → findBounce returns null... then fire false. Why would direct shot fail? clearLine walking from muzzle to predicted point: `ok` requires passing within er+BR of predicted point. With enemy moving and t computed... The candidate is `best` only if ok. If the muzzle start is inside a wall? Not nearWall. Hmm, enemies at ~90 px moving at 105 px/s; intercept t=0.25 s; predicted position 26 px ahead. The walk steps 6px; should be OK unless blocked by brick (brick absorbs). In the ricochet chamber (折射密室) lots of walls. blockedShotRatio 19.83%: "炮口前 120px 钢墙阻挡" - shots blocked by steel within 120 px. So in that map, walls are everywhere and my shots hit steel. With bounces=3 the bullets bounced... 

I can't fully determine the cause. I'll state it as a guess: in the 2.3 s before death in match 1, fire=false in all 10 snapshots while the nearest enemy was 60–120 px away; in the dodge-rotation jitter. And in match 2 (3383): fire true only once at 3300; the rest false; throttle flips; died at 61 px from deepseek. Match 4 (1782): died at 135 px by astra's direct shot; throttle flips -1/+1; HP 11.1 from 30 at 1680→1695 (lost 18.9 with bounce 1).

Common thread: 3 deaths all to direct bullets at <140 px, while my controller in its final 2–3 s fired 1 shot out of 30 snapshots and jittered in place. In final 2.3 s of match 1, I had 24.4 hp and didn't fire once.

And the hit rate: 17.24% — 232 shots for 40 hits; ricochet hits only 4 (75.6 dmg = 18.9+... 4 hits: 18.9+... whatever). 20% of shots blocked by steel within 120 px of the muzzle. So in ricochet mode I fired a lot of straight shots into walls near me. In the new rules bounces=1, no bonus: ricochet is only for blocked targets.

Now what to change for the boss mode:
1. Fix throttle jitter: in the dodge evaluation, increase hysteresis, and evaluate candidates over a longer horizon with the bullet tracks including *predicted* shots (not-yet-fired bullets from enemies whose turret is aimed at me and cooldown ready). Simulating hypothetical shots: for each enemy within 420px with clear line, add a track from its muzzle along its current turret angle (if aimed within ±0.12 of my direction) — starting at k=0. This handles the case where bullets in flight were fired before... they're already in `bullets`. The jitter is the main issue: consecutive choices reverse. Fix: add a penalty when the candidate's move sign differs from the previous frame's (s −= 1.2 if mv !== lastMv), and keep a "commit" period: after choosing a reverse, hold for at least 12 frames unless a hit is imminent (base candidate score < some threshold, i.e., collision certain). Let me implement: compute score for each; the best candidate among "consistent" ones; allow switch only if the gain > 1.5 (margin).

Actually more principled: the issue is the 42-frame sim with each candidate: forward candidate is safe because it moves forward for 42 frames; reverse is safe because it moves back. Both fine individually, but alternating yields no displacement... but alternating still produces near-zero displacement, yet the bullets that were "dodged" were dodged in the sim by moving; in reality no movement → hit. With a margin/hysteresis, we'd commit to one. Good.

Also position jitter: the steering picks `turn` among fixed set and move ±1; fine.

2. Fire discipline in close range: when an enemy is within 150 px and cooldown is ready, fire if the direct line is clear — regardless of other considerations. Why was fire false? Let me think about `ready = !(S.cooldown > 0.04)`, best requires ok (walk reaches predicted point). Enemies at d<580. intercept with evx = vx×0.92... For an enemy circling me at 60–100 px at speed 105, the predicted point is ~25 px from the enemy; the bullet flight time is 0.2 s. Should be fine unless the line is blocked. In match 1 (折射密室) with many steel walls... the snapshot says nearWall false. But there could be walls between us. I can't verify. I'll report it as: "10 snapshots, fire false all; I suspect the line-check failed on nearby steel/brick — unverified".

Hmm, actually maybe there's another cause: `if (t > 1.6) continue;` no. `friendly` no allies. Hmm, what about the walk for the direct shot: starts at muzzle (TR+3 = 21 px from center). If the muzzle point is inside a brick/steel tile → walk returns 'brick' immediately... then `ok` false → best null → findBounce → null → no fire. With "blockedShotRatio 19.83%" (steel within 120 px before the muzzle?). The engine's own stats say 19.83% of my shots had steel within 120 px in front of the muzzle — those shots likely bounced (bounces=3, which I could use). So I was firing at bouncing shots or at blocked shots? Whatever.

For the new mode: bounces=1, no bonus. Fire policy: direct clear shots only, plus one-bounce only when the direct is blocked and the simulated bounce path hits the target within tolerance (already implemented, `er - 3`).

3. In the boss mode as hunter: aim at the boss (radius 24): bigger tolerance → higher hit rate. Boss speed: probably 105 too (unknown). Use prediction.

Let me now also consider the time budget: 16 ms per frame; my avgMs was 0.97, max 4.09. As boss with 12 enemies: fire-control loop for 12 enemies each with walk (~100 steps) = fine. Tracks: up to 12 bullets × walk 42 steps. Dodge: 11 candidates × 42 steps × 12 tracks. Fine.

Now let me write the new controller from the old one, with modifications:

A. Role detection: `const isBoss = S.role === 'boss' || S.team === 'boss';` Hunters: team 'hunters'.

B. Tracks: skip same-team bullets (already). Note: as boss, bullets with team 'hunters' are threats. Bullet damage: boss 18.9 — use `b.damage`.

Hypothetical shots: for each enemy with clear line to me within 400 px and cooldown ready (e.cooldown <= 0.05?) — does the enemy state include cooldown? Yes: "self、enemies[]...字段有 ... cooldown". Add a pseudo-track along the enemy's turretAngle from its muzzle with speed BSPD, if |angle to me − turretAngle| < 0.25. Weight it 0.5. This makes the dodge react to the aim, not only to in-flight bullets. In close range (60 px) bullets arrive in 10 frames, so reacting to in-flight bullets is too late; the pre-emptive track helps. But risk: over-dodging → jitter. Keep weight low (0.45) and only when the enemy is "ready" (cooldown ≤ 0.1).

Hmm, is it worth it? It increases complexity, but I think the main failure (dying at 60–120 px in crossfire) is better addressed by: (a) keeping distance (separation from enemies already: <110 px pushes away with weight 2.5; the anchor prefers 320), (b) not jittering. I'll add the aim-based pre-track but limited: only when the enemy's turret is within 0.12 rad of pointing at me and its distance < 260. OK.

C. Dodge hysteresis: as designed.

D. Hunter mode specifics:
 - Target = boss (enemies with role 'boss'); if the boss isn't visible (vision is full map so always visible).
 - Fire: direct shot with prediction; tolerance based on the boss radius 24: fireTol = min(0.08, (er-2)/d).
 - Ally-block handling: compute `friendly` blocking: instead of dropping the candidate entirely, record `allyBlock` distance. If blocked by ally: still aim and set a flag `needAngle` → movement adds lateral strafe relative to the boss line. Fire only if not blocked... Hmm, but with 11 allies converging on the boss, the direct line will often be blocked by allies in front of me. Alternative: fire anyway if the blocker is farther than 120 px from me?? If bullets vanish on allies, it's a wasted shot (no harm except no damage). If bullets pass through allies (friendlyFire false typically means no damage; the bullet might continue). Unknown engine behavior. Wasted shots cost nothing except... nothing (hit rate stat). But blockedShotRatio irrelevant. So fire policy as hunter: fire if line to boss is clear of walls; allies blocking → still fire when the ally blocker is beyond 100 px (the bullet will likely pass or be absorbed harmlessly), and add lateral movement to find a clear angle. Since no friendly fire, there's no downside. 

   As boss: no allies. OK so ally-block check only matters in hunter mode; I'll make it: blocked by ally → count as ok for firing but with a lateral move incentive. Simple.

 - Movement as hunter: maintain 240–340 from boss; strafe perpendicular to the boss line continuously (dodge), reversing when the boss aims at me (already: `aimed` flips the strafe dir). Use the dodge sim against boss bullets. Stay in zone. Pickups: heal when hp < 70, shield always, rapid always — pickups contested by 11 allies; go only if within 250 px and boss not nearer.
 - Low HP (<40): keep distance 360–420 and use cover; still shoot (need damage).
 - Late game (zone radius < 150): everything is cramped; boss within ~100 px; just dodge and fire.

 E. Boss mode specifics:
 - Fire: choose target with clear line: score = 300 − d×0.5 + (hp ≤ 18.9 ? 250 : 0) + (hp ≤ 37.8 ? 90 : 0) + (hp ≤ 56.7 ? 30 : 0) − (shield ? 40 : 0) − (target speed low ? ... ) Actually slow/stationary targets are easier: + (spd < 30 ? 60 : 0).
 - Keep turret on target; fire when aimed within tolerance.
 - Movement: stay in the zone; avoid being surrounded: repulsion from the hunters' centroid when too close; prefer positions with fewer clear-line hunters (cover) but the boss radius 24 needs wider corridors: clearance check with ±20 instead of ±14. Pathfinding grid-based may route through 40px corridors: tile 40 with boss diameter 48 > 40 → can't fit through a single-tile gap! Hmm, tank collision with walls: probably tank radius vs tile AABB. A 48-diameter boss can't pass a one-tile-wide gap (40 px). It can pass if the gap is 2 tiles wide (80 px). For boss, the pathfinding passability should require that neighbors perpendicular are also passable for diagonal moves... Simplest: for boss, treat a cell as passable only if the cell is passable AND (at least one of the horizontally adjacent cells or vertically adjacent... hmm, that isn't quite right either. A corridor of width 1 tile (40px) between walls: the boss (48 wide) can't pass. A corridor 2 tiles wide: the boss can pass through the center line of either tile, as long as it's centered in the 80 px gap (±16 px slack). So for the boss: passable(c,r) requires pass(c,r) && (pass(c±1,r) both-side? no...). Let me define for boss: cell OK if empty and (left or right neighbor empty) and (up or down neighbor empty)?? In a horizontal 2-wide corridor: cell (c,r) has neighbors left/right empty (corridor), up/down walls. (up or down empty) fails → not OK. Wrong. Define: OK if empty and (both of left/right empty... ) hmm: In the horizontal 2-wide corridor cells (c,r) and (c,r+1) are empty; (c,r-1),(c,r+2) walls. For (c,r): left and right are empty (corridor continues), up is wall, down is empty. For a 1-wide vertical corridor: (c,r) empty, up/down empty, left/right walls. For (c,r): left/right walls, up/down empty → should be NOT OK. The 2-wide horizontal: left/right empty, and down empty → OK. Rule: (left && right both passable) || (up && down both passable) plus at least... no wait, the 1-wide vertical corridor has up&&down passable → wrongly OK. Hmm. 2-wide horizontal: left&&right passable → OK. 1-wide vertical: up&&down passable → wrongly OK. Distinguish: for a vertical 1-wide corridor, left and right are both walls. For 2-wide horizontal, up is wall and down is passable. Rule: OK = empty && !( (left wall && right wall) || (up wall && down wall) )... 1-wide vertical: left wall && right wall → not OK ✓. 1-wide horizontal: up wall && down wall → not OK ✓. 2-wide horizontal (c,r): left empty, right empty, up wall, down empty → OK ✓. 2-wide vertical (c,r): up/down empty, left wall, right empty → OK ✓. But a diagonal 1-wide gap (two walls touching corners) — rare, ignore. And a corner cell with walls on left and up only: OK, but the boss hugging the corner with radius 24 > tile 40/2... walls at left and up: the cell is 40 wide; the boss needs 48 → can't be centered in the cell without overlapping left wall (20 px from center to wall edge < 24). So also need: for each of 4 sides, if wall on that side, the boss needs 24 px clearance from that wall → the cell center is 20 px from the wall edge → overlap by 4 px. So any cell with a wall on any side is problematic for the boss center path! Unless the neighbor on the opposite side is empty (then the boss can offset its center by ≥4 px into the neighbor). Rule: for a wall on side s, the opposite side must be passable: OK = empty && ((left passable || right passable) && (up passable || down passable)) && !(left wall && right wall) && !(up wall && down wall). Simplify: OK = empty && !(left wall && right wall) && !(up wall && down wall) — but the 1-wide vertical corridor: left wall && right wall → not OK ✓; 2-wide horizontal ✓ (up wall, down empty → fine); corner (left wall, up wall): OK, the boss center can be offset right and down by 4+ px ✓. But is the followPath steering clearing? followPath uses clearLine(S, target, TR−4=20) — for the boss, the corridor 80 wide with the center at the cell center 20 px from the wall: clearance needed is 24; the line check uses rad 20 → says blocked. I'd use rad = TR−6 = 18 for the boss? Hmm, with the boss center at a 2-wide corridor cell center: distance to walls = 20 px on one side; clearLine with rad 18 passes (20 > 18), but actual boss radius 24 overlaps the wall by 4 px → collision/stuck. So targets should be at the midline of the 2-wide gap: I should aim at the midpoint between the two empty cells. Complex. Simplification: for the boss, the path target points are cell centers; a steering layer adds wall repulsion (already there: walls within 70 px push away with weight up to 2.5) which pushes the boss to the middle of the 80 px gap; the dodge simulator penalizes positions near walls using ±14 → use ±(TR−4)=20 for the boss. And movement toward a cell center blocked by the wall 4 px overlap: the repulsion pushes away 4+ px; the net result: slides along. Fine. And is the boss even able to get stuck? Unknown maps. The maps: 十字要塞 (#0), 砖墙迷宫 (#1), 空旷狙击场 (#2), 四象限据点 (#3). I don't know the layouts. I'll handle generally.

   Also the maze with bricks: the boss can't break bricks to pass? Bullets break bricks (3 hits). Boss could shoot bricks to open a path! The existing code has a "shoot a brick with durability 1 when blocked" feature. Keep: as boss, shoot bricks blocking the path if durability ≤ 1... fine, keep the existing logic (applies to both roles).

 - Boss zone: late circle radius 55 → the boss fits (24). OK.
 - Boss pickups: heal = 360 hp. Go if within 300 px and hunters not much closer. Priority high.

F. Say lines: update. Max 24 chars.

Now about the opening line and hunter/boss-specific: OPEN_LINE per role: hunter: '泰坦，先吃我一发再谈' ; boss: '900 血在这，排队来送'. Keep ≤24 chars.

Now let me also reconsider the fire-control for hunter re: last hit. Boss hp ≤ 14: everyone fires. Nothing to do.

Also "damage points per 100 dmg": DPS maximization → fire whenever ready & clear. Fire tolerance: boss radius 24: fireTol = min(0.07, 14/d). At d=300: 0.047 rad. OK.

One more consideration for hunter mode: enemy bullets of the boss: `b.team === 'boss'`. And hunters' bullets: team 'hunters' = my team → skipped ✓.

What does `enemies[]` contain as hunter? Only the boss, presumably. And `allies[]` the other hunters.

In the movement code, `enemies` loops for exposure: the boss exposes me → strafe/keep distance. With `exposed` = boss. `pref` distance: 300 for hunters. Radial control: `radial = clamp((d − 290)/130, −1, 1)` fine. Low HP: 400. As boss vs 12 hunters: exposure to each hunter... radial per exposed nearest: boss should keep away from nearest hunters: use the same nearest-based logic: keep ≥ 200 px from the nearest hunter when possible (can't with 12 around). 

As boss the anchor scoring: exposure counts hunters with clear lines within 470 → choose positions with fewer lines of sight (cover) → good for the boss. Weight: −expo×1.6 if lowHp else 1; boss lowHp threshold: hp < 300 (of 900).

Let me also think about `lowHp` for the boss: hp/maxHp < 0.4 → use ratio: lowHp = S.hp < 0.4×maxHp.

The zone: as boss, with radius 24, zone min 55: fits.

Dodge simulator for boss: solidAt checks at ±14 → use ±(TR−4).

Next, the "stuck" logic: fine.

Now also potential issue: `walk` for tracks uses `b.maxBounces` etc. Fine.

Potential performance concern as boss: enemies 12 × direct shot walk: each walk ~ (d/6 + 4) steps × cb. Fine.

findBounce as boss: 12 enemies × steel candidates... it's only invoked for the nearest when no direct shot; bounded tries 4. But candidate generation loops over m.steel each call (up to 784 cells ×4 consider) – fine.

Let me also think about "aimed" pre-emptive tracks more concretely, and whether it could cause the jitter. I'll add them as tracks with weight 0.5 and only from enemies with cooldown ≤ 0.12 whose turret is within 0.15 rad of pointing at my *current* position, distance < 300. The track positions: from the enemy's muzzle along its turret angle for HZ frames (straight, with reflections via walk — simpler: straight line only, since it's hypothetical). Then in evalCand they're treated like tracks with dmg weight 0.5×(damage/14).

Hmm, wait: is that wise? If a hunter's turret is on me but I'm moving laterally, they'd fire leading... the hypothetical track along the current turret angle misses me anyway if I keep moving laterally; the sim would evaluate candidate positions against that straight line: continuing lateral motion → safe; stopping → hit. OK it's consistent. Fine.

Now, hysteresis in the dodge: 
```
const margin = 1.5;
cand score s; if (mv !== m.lastMv) s -= 0.8; if (tn !== m.lastTn) s -= 0.3;
```
and the base (moveG, turnG) gets +1.5. Also add a 'commit' counter: after a reverse switch, for 10 frames add extra +1.5 to the current choice. Let me write:

```
let bestS = -Infinity, bm = moveG, bt = turnG;
for cand in [base, ...10]:
  s = eval(...)
  if (cand.mv === m.lastMv && cand.tn === m.lastTn) s += 1.4;   // stickiness
  else if (cand is base) s += 1.5;
  ...
```
Previously base had +1.5 AND the same-as-last +0.6. Now: same-as-last +2.0, base +1.2 (if not same as last). Then switching needs a gain > 2.0. When is a switch needed? When the current choice leads to certain collision (penalty 150+ per frame) → big negative → switch. Good. And the movement intent (toward anchor) is encouraged through the displacement term 0.012×px. OK.

But there's a subtlety: lastMv = −1 with lastTn = 0.55 — the fixed candidate set includes (±1, {0, ±0.55, ±1}) and the base (moveG, turnG) continuous values; "same as last" only matches discrete candidates. If the base was chosen last frame with turnG = 0.3, no candidate equals it next frame → no stickiness. Fix: compare approximately: |mv − lastMv| < 0.01 && |tn − lastTn| < 0.01 → use quantization: store lastTn rounded to 0.05. Fine: `Math.abs(tn - m.lastTn) < 0.06`.

Also, the engine probably has acceleration (the sim assumes ACC=0.2 lerp per frame). Reversing direction takes time: velocity decays. The sim models it. OK.

Now the bigger question about the deaths: at close range with multiple shooters, the answer is distance. The anchor scoring prefers 320 from the nearest enemy, but the enemies close in. In FFA, 13 tanks in 1120×720 → crowding. In boss mode as hunter: 12 hunters around 1 boss; hunters don't hurt each other; the boss's 6 hits kill. OK.

For the boss: hunters swarm. Fine.

Now also consider: as hunter, should I avoid being near allies? No friendly fire; but allies near me don't matter. Boss bullets that miss an ally could hit me. Whatever.

Let me also consider the 'enemies' list in hunter mode when the boss is dead → match over.

Let me write the full code now, carefully, modifying the old one. I need to be careful with syntax; I can't run it (no tools). Write carefully.

Changes list:
1. Role: `const isBoss = S.role === 'boss' || S.team === 'boss';` `const bossHp = isBoss ? S.hp : null`. Enemies list filter: hp > 0.
2. `lowHp = S.hp < (isBoss ? 0.38 : 0.42) * (S.maxHp || 100)`.
3. Fire control: per enemy: compute prediction; for the hunter role, the target radius er = e.radius (24 for the boss). Ally-block: mark `allyBlk = true` instead of skipping; in hunter role the boss candidate with allyBlk counts as ok (fire anyway) but sets `m.needClear = tick`.
   For fire scoring as boss: kill-secure bonus etc.
4. HZ = 46; pre-emptive tracks.
5. Dodge hysteresis.
6. Anchor: prefer distance: hunter 300 (lowHp 380); boss: 230 from the nearest (hunters must be within ~250 to hit reliably; the boss wants... hmm, as the boss I want to reduce the number of hunters with a clear line: exposure weight 1.6 always. And the distance term |near − pref|/160 with pref = 260. OK.)
   Anchor grid 7×7 at 90 px spacing: for the boss, clearance check ±14 → use `clr = TR − 4` (20 for boss).
7. Pathfinding pass(): for the boss use the wider rule. I'll implement `passWide(c,r)`.
8. Zone weights: same. The boss near zone edge: zr − 60 → use zr − (TR + 40).
9. Pickups: boss heal is 40% of 900 → big; `v = S.hp < 0.75×maxHp ? (maxHp − hp)×0.5 + 25 : 0` → scale: for the boss (maxHp 900), v could be ~300; distance penalty 0.16×d. OK but cap: v = min(v, 120). For hunters: heal when hp < 72. Enemies near the pickup: boss near a pickup → risky: `if (eNear + 35 < d) v *= 0.35` → for hunters, if the boss is nearer to the pickup than me: skip unless it's heal and I'm low. Let me set: if (eNear < d − 20) v *= 0.3 (as hunter: boss nearby = danger).
   Pickup radius: TR + 12 → the boss (24) picks up from 36 px.
10. Say lines.
11. Separation from enemies: for the boss vs hunters: hunters within 110 px → push away (weight 2.5). For the hunter vs the boss: within 150 → push away stronger, since the boss at close range hits reliably: weight 3.
12. The `exposed` loop as boss: nearest exposed hunter drives strafe/radial. OK.

Also the fire control `if (d > 580) continue;` fine.

An important hunter-mode consideration — the boss shield: `e.shield` → −60 score, irrelevant with a single target.

And boss's `cooldown` for the pre-track: enemies expose cooldown ✓.

Also in the hunter role: `allies` = 11 hunters; the separation loop `for allies: d < 80 → push` ✓ keeps spacing.

Potential trap: `b.team === myTeam` skip for tracks — in hunter mode myTeam = 'hunters' ✓; boss bullets have team 'boss' (or undefined?) — if undefined → not skipped ✓.

Bullet owner check `b.owner === S.id` ✓.

Now the bounce-shot code: `findBounce` uses `allies` check to abort → in hunter mode allies would abort many; keep (bounce shots are optional).

Fire when blocked by walls: as hunter, if no direct shot and no bounce → move to get an angle: movement adds a lateral component relative to the boss when `!haveShot`. Let me add: `if (!fireAim && nearest) add(strafe perpendicular to nearest, 0.9)`.

Let me also reconsider the predicted aim: evx = vx×0.92 — fine.

Boss target lead: hunters dodge; the boss bullet speed 360 same.

I think there's one more important thing for hunter mode: rapid pickup halves the cooldown → DPS ×2 → more damage points. And the shield blocks one boss hit (18.9). OK, valued.

Now the time budget: as boss, fire control loop with 12 enemies, each `walk` from my muzzle to the predicted point with cb checking allies (none) — fine.

Let me also handle `state.enemies` possibly including dead entries; filtered by hp > 0.

Potential issue: `m.tgtId` hold logic `keep.score > best.score − 90` ✓.

Let me write the code.

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，先签收一发再说话';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];
```
Each ≤ 24 chars ✓.

think():

```javascript
function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;
  ...
  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100);
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.42);
```

Map key includes rulesVersion: `state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion` — spec says check rulesVersion each frame; where is it? "每帧检查 rulesVersion. rulesDelta..." Probably state.rulesVersion. Keep.

Clearance helper: `const CLR = TR - 4;` used in clearLine calls (currently TR−4 hardcoded; for the boss TR=24 → 20 ✓ automatically since it uses TR).

Dodge sim wall check: currently ±14 hardcoded → use TR−4.

Tracks section: add pre-emptive:

```javascript
for (const e of enemies) {
  if (!(e.hp > 0)) continue;
  const d = hyp(e.x - S.x, e.y - S.y);
  if (d > 320 || (e.cooldown || 0) > 0.12) continue;
  const toMe = Math.atan2(S.y - e.y, S.x - e.x);
  if (Math.abs(na(toMe - (e.turretAngle || 0))) > 0.13) continue;
  const ta = e.turretAngle || 0, er0 = e.radius || 18;
  const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
  let x = e.x + Math.cos(ta) * (er0 + 2), y = e.y + Math.sin(ta) * (er0 + 2);
  for (let k = 0; k <= HZ; k++) { p[2*k] = x; p[2*k+1] = y; x += Math.cos(ta) * BSPD * dt; y += Math.sin(ta) * BSPD * dt; }
  tracks.push({ p, dmg: 0.45 * (isBoss ? 1 : 1.35) });
}
```
Bullet speed for the boss's bullets: 360? Probably the same bulletSpeed. Fine. Note track at index k corresponds to frame k (bullet fired at frame 0 from the muzzle). In evalCand the candidate position at frame k vs the track at frame k ✓ (the real tracks: p[0] = current position; frame k → k steps of sp×dt ✓).

Hmm: does the enemy's `cooldown` in state reflect ≤0 when ready? Presumably a countdown; assume so. If not present → 0 → always "ready" → more tracks, still weighted low. Fine.

Fire control modifications:

```javascript
const isH = !isBoss;
for (const e of enemies) {
  if (!(e.hp > 0)) continue;
  const d = ...;
  nearest...
  if (d > 620) continue;
  const evx, evy, t = intercept(...); if (t > 1.8) continue;
  px, py, aim; er = e.radius || 18;
  let ok = false, friendly = false, allyD = Infinity;
  const res = walk(mx, my, ca, sa, 0, BMAX, steps, (x, y) => {
    if (allies.length) for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; allyD = Math.min(allyD, hyp(x - S.x, y - S.y)); return true; }
    if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
    return false;
  }, 6);
  if (friendly && allyD < 70) continue;   // an ally right in front of my muzzle: wait
  if (friendly && !ok) { ok = isH; }  // hunter: bullets cannot hurt allies, fire through
```
Hmm, wait: if the ally blocks, the walk aborts at the ally before reaching the target, so `ok` is false even though the wall line is fine. For hunters: set ok = true if the abort was due to an ally (friendly). Is the wall line clear beyond the ally? Unknown; assume yes. Fine. For the boss there are no allies.

Score:
```
let sc = 400 - d * 0.6 - t * 160;
if (isBoss) {
  const h = e.hp;
  sc += h <= 18.9 ? 260 : (h <= 38 ? 110 : (h <= 57 ? 40 : 0));
  if (e.shield) sc -= 50;
  if (hyp(e.vx||0, e.vy||0) < 25) sc += 50;
  if (friendly) sc -= 120;
} else {
  sc -= friendly ? 80 : 0;
  if (e.shield) sc -= 0;
}
```
Use actual damage for the kill thresholds: `const dmg = isBoss ? BASE_DMG * 1.35 : BASE_DMG` — hmm, as the boss my bullet damage: "伤害 18.9" = 14×1.35; modeConfig.bossDamageMultiplier 1.35. Use `MC = state.modeConfig || {}`; `myDmg = isBoss ? BASE_DMG × num(MC.bossDamageMultiplier, 1.35) : BASE_DMG`.

Candidate `score`.

Then fire decision:
```
if (best) { fireAim = best.aim; fireTol = Math.min(0.07, (best.er - 2) / Math.max(best.d, 50)); }
```
where er = target radius: boss (24) → 22/d; hunters 18 → 16/d; min 0.07 → at d=300: 0.053. OK.

Bounce: as before but only `if (ready && nearest && nearest.d < 480)`. And brick-break: as before.

When `fireAim !== null`: fire if ready && |na(fireAim − turret)| < fireTol. Hmm: one thing — at close range with a big angular velocity of the target, the aim changes quickly; the turret turn rate 6.5 rad/s is fast. OK.

`ready = !(S.cooldown > 0.04)` — with rapid the cooldown is 0.41. Fine.

Pickups: modify heal/shield logic:

```
for (const p of pickups) {
  const d = ...; if (d > (isBoss ? 520 : 420)) continue;
  if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
  let v = 0;
  if (p.type === 'heal') v = S.hp < maxHp * (isBoss ? 0.85 : 0.72) ? (maxHp - S.hp) * 0.5 + 25 : 0;
  else if (p.type === 'shield') v = S.shield ? 0 : 75;
  else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
  if (v <= 0) continue;
  if (isBoss) v = Math.min(v, 130);
  let eNear = Infinity; for enemies...
  if (eNear + 35 < d) v *= isBoss ? 0.25 : 0.4;
  if (S.hp < 45 && p.type !== 'heal') v *= 0.5;   → use lowHp
  const sc = v - d * 0.16;
```
For the boss, hunters are always "near" (12 of them) → v×0.25 always → the boss never goes for pickups. As the boss, pickups are always contested; the boss has 900 HP, so it can contest: for the boss, don't reduce unless a hunter is much closer (eNear + 60 < d). OK: `if (eNear + (isBoss ? 70 : 35) < d) v *= 0.3`.

Does the boss pick up heal at 40% of max → 360? "heal 按最大血量维修40%" yes.

Anchor:
```
const pref = isBoss ? 240 : (lowHp ? 380 : 300);
...
s = -expo * (lowHp ? 1.6 : 1) + (tgt ? (isBoss ? 1.0 : 0.7) : 0) - |near − pref|/160 - dist/500
```
`tgt` counts enemies within 400 with a clear line → as the boss, having targets matters (more targets = more kills) but exposure is bad; as the boss with 12 around, tgt is always high. Fine.

For the anchor's solid checks: use CLR = TR−4: solidAt(px ± CLR...) → for the boss 20. OK.

Anchor search range: ±3×90 px around me; fine.

followPath for the boss: `pass()` → for the boss use the wide rule. Let me write:

```
function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
function passW(c, r) {
  if (!pass(c, r)) return false;
  if (!isBoss) return true;
  const L = pass(c - 1, r), Rr = pass(c + 1, r), U = pass(c, r - 1), D = pass(c, r + 1);
  return (L || Rr) && (U || D) && !(L && Rr && !U && !D ? true : false)...
```
Simplify to my rule: OK = (L||R) && (U||D) && !(L && R && !U && !D)... wait, I earlier said 2-wide horizontal is OK (up wall, down empty, L and R empty). And 1-wide horizontal (up wall, down wall, L & R empty) must be NOT OK. So the condition: !(U wall && D wall) && !(L wall && R wall). That's: (U||D) && (L||R). For the 2-wide horizontal (c,r): U wall, D empty → (U||D) ✓; L,R empty ✓ → OK ✓. 1-wide horizontal: U,D walls → ✗ ✓. Corner (L wall, U wall; R, D empty): OK ✓ (the boss can offset). But can it actually pass from this cell to the neighbor? Movement is by steering with wall repulsion. OK.

Hmm, but with this rule a 2-wide corridor cell whose opposite-side cell is a wall... e.g., cells (c,r) and (c,r+1) open in a horizontal corridor: for (c,r): U = wall, D = open ✓. Fine.

Then in dijkstra, use `passW` for neighbors and in the diagonal corner check. And the goal cell: `if (solid(gc,gr))` search; for the boss also should use passW... minor; keep solid.

Also in followPath, `clearLine(S.x, S.y, gx, gy, CLR)` — for the boss CLR=20: the boss needs 24 → a 2-wide corridor (80 px): center line clearance 40 ✓ when the path goes along the center of the gap. But cell centers are 20 px from the walls... the path points are cell centers: (cc×TS + 20) — in a 2-wide horizontal corridor at rows r and r+1, the cell centers are at y = r×40+20 and r×40+60; the walls at y = r×40 and (r+2)×40. The gap center is at r×40+40. The cell center path is 20 px from the wall, the boss radius 24 → overlap 4 px. clearLine(S, cellcenter, 20) → passes (exactly 20 = 20, borderline; samples at ±20 → solidAt at the wall edge → tile floor((r×40)/40) = r → the wall row → blocked!). So the boss would consider the line blocked and fall to the next-cell logic, with the same issue → it may fail to path through 2-wide gaps. To handle: for the boss, when the target cell is in a 2-wide corridor, offset the waypoint to the gap center: compute the waypoint as cell center, then adjust: if the cell's U is a wall and D is open → y += 20 (center of the pair); if D is wall and U open → y −= 20; similarly for L/R. Implement `wp(c, r)`:

```
const wp = (c, r) => {
  let x = c * TS + TS / 2, y = r * TS + TS / 2;
  if (isBoss) {
    if (!pass(c, r - 1) && pass(c, r + 1)) y += TS / 2;
    else if (!pass(c, r + 1) && pass(c, r - 1)) y -= TS / 2;
    if (!pass(c - 1, r) && pass(c + 1, r)) x += TS / 2;
    else if (!pass(c + 1, r) && pass(c - 1, r)) x -= TS / 2;
  }
  return { x, y };
};
```
And clearLine for the boss with rad CLR = TR − 6 = 18? With the offset waypoint at the gap center (40 px from walls) ✓ clearance OK. Use rad `TR − 6` in followPath (18 for the boss, 12 for hunters — slightly more permissive for hunters; previously 14). Keep TR−4 for hunters: define `CLR2 = isBoss ? TR − 6 : TR − 4`. Fine.

Unknown whether the engine even has tank–wall collision with radius vs tiles; assume yes.

Movement weights (desired direction):

```
if (exposed) {
  const d..., radial = clamp((d - prefD) / 130, -1, 1) with prefD = lowHp ? (isBoss? 300 : 380) : (isBoss ? 220 : 290)
  add(ux*radial, uy*radial, isBoss ? 1.0 : 1.2);
  strafe ...
  add(sx, sy, pickup ? 0.6 : 1.0);
}
```
Hmm, as the boss with 12 hunters: `exposed` = nearest exposed hunter. OK.

If no shot available and nearest exists: add lateral: 
```
if (fireAim === null && nearest) { lateral relative to nearest, weight 1.1 }
```

Separation from enemies: `if (d < sepR)`, sepR = isBoss ? 120 : 170, weight (sepR−d)/sepR×(isBoss ? 2.0 : 3.0).

Zone: `zdist > zr − (TR + 40)`.

The base control: same.

Dodge: updated hysteresis. Also `if (tracks.length)`.

Stuck recovery: same. For the boss the unstick radius... same.

Radio: opening per role; kill lines. As the boss, kills increment.

Now the dodge `evalCand`: wall proximity uses ±(TR−4) → with CLR.

One more: in `simulate`, `if (solidAt(nx, ny))` — a point check; for the boss use the radius: check 4 points at ±(TR−2)? Expensive: 11 cands × 46 steps × 4 checks = 2000 solidAt calls; fine. Let me do `blocked(x, y)`: solidAt(x + CLR, y) || ... 4 checks with CLR = TR − 4. For hunters that changes behavior slightly (previously a point check for movement and ±14 for scoring); fine — more accurate.

Hmm, but accuracy of the sim isn't crucial. Keep simple: point check for hunters, 4-point for the boss? Just use the 4-point for both; cost OK.

Now, memory of the previous frame's choice: `m.lastMv`, `m.lastTn`.

Let me write the dodge block:

```javascript
if (tracks.length) {
  const ACC = 0.2;
  const simulate = (mv, tn) => {...};
  const evalCand = (P, mv, tn, kind) => {
    let s = 0;
    if (kind === 1) s += 1.2;                       // base intent
    if (mv === m.lastMv && Math.abs(tn - num(m.lastTn, 9)) < 0.06) s += 2.0;   // stick with last frame's choice
    s += displacement...
    ...
  };
  let bestS = -Infinity, bm = moveG, bt = turnG;
  const consider = (mv, tn, kind) => { const s = evalCand(simulate(mv, tn), mv, tn, kind); if (s > bestS) { bestS = s; bm = mv; bt = tn; } };
  consider(moveG, turnG, 1);
  TNS loop consider(mv, tn, 0);
  out.move = bm; out.turn = bt; m.lastMv = bm; m.lastTn = bt;
}
```
Hmm: one problem: the base candidate with continuous turnG: when the base was chosen last frame with turnG=0.37, this frame turnG=0.33 → |diff| < 0.06 → sticky ✓ mostly.

Potential problem: sticky choice that heads into a wall: penalized by wall-proximity and displacement terms; the base's +1.2 helps. And the stuck recovery handles the rest. I think a sticky bonus of 2.0 vs. base 1.2: the base wins over a sticky alternative only if it's ≥0.8 better; a discrete alternative must be ≥2.0 better than the sticky. Fine.

Now `if (!tracks.length) out.move = moveG; out.turn = turnG` (already set before).

Now also the hunter-mode concern about allies' separation: `for allies: d < 80` ✓.

Potential numeric issue: `num(m.lastTn, 9)`.

Now the zone check in evalCand: `zrK − 22` → use `zrK − TR − 4`.

Write the whole thing. Also the `walk` function unchanged. `intercept` unchanged. `findBounce` mostly unchanged (uses BMAX = 1 now).

Let me also double check `findBounce` candidate conditions `if (L > 520 || L < 70) return;` ✓.

Also the brick-shot logic: `blockedBest.res.end === 'brick'` → fire at the brick if durability 1. For the boss: breaking bricks to open a path toward hunters would be valuable, but limited. Keep.

Also `walk` for the direct shot: steps = ceil(dist/6)+4 — for the boss target (radius 24) the cb hits within er+BR.

One more thought on hunter mode "ok" when the line to the boss is blocked by walls: findBounce may produce a bounce shot off walls near me: with 1 bounce max. Fine.

Then the "no shot → lateral" movement.

Potential concern: in hunter mode, is `enemies[0].radius` = 24? Spec says boss radius 24 ✓.

Also: in hunter mode should I consider boss's `shield`? If shield up, first hit absorbed (no damage points). Others will strip it. Fire anyway.

Double-check say length limit 24 chars: '泰坦，先签收一发再说话' = 11 chars ✓; '九百血摆在场心，排队来' ✓. Kill lines ✓ (≤ 24).

Also `out.say` only when changed? Previously it sets out.say each frame while sayUntil > tick; fine.

Now the review text. Must be honest: "拿战报里的数说话". Key facts:
- Rank 4, 39.29 pts, 1 win (砖墙迷宫), 3 kills, hit rate 17.24% (40/232), survival 49.49 s, 3 deaths, zone damage 0, pickups 6.
- Deaths: all 3 by direct (0 bounce) shots, at 61 / 135 / 61 px distance... Match 1: died at tick 3093, 60.78 px from gemini-neon; Match 2: tick 3383, 61.2 px from deepseek; Match 4: tick 1782, 135 px from astra. In each fatal snapshot sequence, throttle sign flipped: match 1: 10 snapshots: move −1,+1,−1,+1,+1,−1,−1,+1,−1 (8 flips in 2.3 s), position net from (684,369) to (671,333): ~39 px in 138 frames at speed 105 (should be ~240 px). And fire=false in all 10 snapshots (2.3 s, cooldown 0.82 → could have fired 2–3 times). Match 2: 11 snapshots fire true only once. Match 4: fire false all 10.
  So: "三次死亡前的 31 个快照里只开了一炮" — count: match 1: 10 snapshots fire false ×10; match 2: 11 snapshots, fire true 1 (tick 3300); match 4: 10 snapshots false. Total 31 snapshots, 1 shot. The snapshots are every 15 frames (0.25 s), so fire=true in one snapshot doesn't mean only one shot, but false in all sampled frames means at least no fire at those frames. Careful with wording: "快照采样帧上".

- Why no fire: cause not verifiable; guess: direct line check failed (steel in the way — 19.83% shots had steel within 120 px of the muzzle) and the bounce shot check failed too → no fire command. In the new version: bounces = 1, no bonus, so the bounce shots become purely a fallback.
- Ricochet: 4 ricochet hits, 75.6 damage out of 528.67 total → 14%. 232 shots for 40 hits. The bounce shots were low-yield. I claimed last time "三段反弹到账" – the opening line. I should admit: the bounce shot strategy produced 4 hits (75.6 dmg).
- Win in 砖墙迷宫 with 16 hp.
- Head-to-head: gemini-helium dealt 135.8 to me, I dealt 84; I beat sol 90.2 vs 28.
- Pickups 6 (heal 2, rapid 2, shield 2) vs 0 last round: survival 12.81 → 49.49 s.

What to change for boss mode:
1. Dodge throttle hysteresis (stickiness 2.0 vs switching), plus pre-emptive tracks for enemies aiming at me within 320 px.
2. Fire: in close range never go silent: hmm, what's the actual fix for the "no fire" issue? I believe the cause is the line check. Let me re-read the code path again for a case where an enemy is at 60 px with clear line and `best` is null...

```
if (d > 580) continue;
evx = vx*0.92...
t = intercept(...); if (t > 1.6) continue;
px, py; aim; er; mx, my = muzzle at TR+3.
walk(mx, my, ca, sa, 0, BMAX, ceil(hyp(px−mx, py−my)/6)+4, cb, 6)
```
In walk: `const c = floor(nx/TS), r = floor(ny/TS); if (c !== floor(x/TS) || r !== floor(y/TS))` — checks only when crossing into a new tile; if the muzzle starts inside a solid tile, it's not detected, but then... ok would be true if within er+BR. So ok true unless a brick/steel between or max steps reached. Steps = dist/6 + 4 → enough.

`ok` false only if blocked. Unless... the walk `cb` returns true when within er+BR of (px,py) — since the bullet is aimed at (px,py) it must pass within BR... unless the walk ends early: `steps` — fine.

So `best` null ⇒ blocked for all enemies within 580 (or t > 1.6). In the ricochet chamber map, presumably many steel walls; at 60 px from an enemy the line was blocked by steel? nearWall false (unknown definition). And then findBounce for the nearest: 4 tries... returned null → no fire. Then my bullets previously fired (232 shots, 19.83% with steel within 120 px) → suggests fire did happen in many frames with blocked lines?? No — fire requires `ok`. Hmm, so 232 shots all had ok lines at fire time, yet 19.83% had steel within 120 px of the muzzle at fire time → the bullets bounced... but `walk` handles steel reflections (bounces up to BMAX=3) so ok lines could include reflections. So shots were bounce shots that then got... whatever. I can't resolve it. Honest statement: "原因我没法从战报确认".

Hmm, however, maybe the reason for silence: cooldown. `ready = !(S.cooldown > 0.04)`: fire only if ready; the snapshots sample every 15 frames (0.25 s) and cooldown 0.82 s → a 0.25 s sampling could catch cooldown windows frequently but not 10/10 times... With firing every 0.82 s, cooldown ≤ 0.04 for 1 frame only (0.04 s = 2.4 frames)... wait, ready means cooldown ≤ 0.04 → i.e., 2–3 frames per 49. Then "fire: true" appears only in ~5% of frames. So sampling every 15 frames: P(fire true in a snapshot) ≈ 5%. So 1 in 31 is consistent with normal firing at ~0.82 s cadence! Hmm, so that reading is wrong: the fire=false in snapshots is because fire is true only when the cooldown is nearly finished. So I can't claim I was silent. Hmm. But "speed": 105 in snapshots with flip-flopping move; position change small. OK so I should not claim the silence. Good catch — I must be careful. Instead: throttle flip: in the 138 frames before death in match 1, I netted 39 px (from (684,369) to (671,333) = hyp(13,36) = 38.3 px), while the speed was 105 px/s → 2.3 s should be 241 px. Similarly match 2: from (593.69,412.24) at 3240 to (580.47,385.14) at 3383: hyp(13.2, 27.1) = 30 px in 143 frames (2.38 s → 250 px expected). Match 4: (554,229) at 1635 → (582,324) at 1782: hyp(28,95)=99 px in 147 frames (2.45 s → 257 px expected). But these are net displacements, not path length — the tank may be moving back and forth (dodging) which is legit for dodging. Yet flipping the throttle sign 8 times in 10 samples means the average speed was low. Since the "speed" field is instantaneous 105... With sign flips at 0.25 s intervals, the tank can't reach 105 in reverse within 0.25 s? Unknown engine acceleration. Net displacement 15% of possible. I'd say: "净位移只有满速的三分之一到六分之一" — fine, as a fact: net displacement small; the interpretation (jitter) is a guess. The dodge sim is in the code: candidates (±1 × 5 turns), each evaluated independently, sticky bonus only 0.6 vs base 1.5. That's a plausible cause. State as: "猜测（没验证）".

So for the review, pick one thing that truly affected the outcome: all 3 deaths by direct bullets at close range (60–135 px) while in a crossfire, with the net displacement being small. And the things: hit rate 17% (232 shots → 40 hits): 192 missed shots; damage 528.67 = 37.8 hits' worth. The bounce shots only 4 hits/75.6 dmg.

Actually which "one thing" truly affected the win/loss? The match results: I placed 4th, 3rd, 1st, 5th. Points: 4.8, 10.56, 17.08, 6.85 = 39.29. The boss mode is completely different so the lessons must transfer: (1) survival under crossfire (throttle jitter fix), (2) accuracy.

Now for the new mode, "第一轮还没交手，写清准备怎么打、打完看什么": 
As hunter (3 matches): open by landing hits on the boss early (damage = victory eligibility +4 and 2 pts per 100 dmg), keep 240–340 px, strafe, dodge; pickups when hp < 72%.
As boss (1 match, I'm 4th on the total board so I'll take a turn): kill-secure low-hp targets, keep moving, stay in zone, heal = 360 HP.
What to check after: hunter matches — damage dealt to the boss, survival, boss matches — kills; hit rate; zone damage 0; timeouts 0.

Wait, is it certain I'd be boss? "每局由当前总榜前 4 名轮流担任泰坦" — the current total leaderboard: astra, neon, helium, me (39.29 vs deepseek 34.98). So yes, likely I'm boss in one match. Mention "按总分我排第 4，应该会有一局当泰坦" — hedged.

Now write the notes (战术笔记) full text — for myself, concise:

- 第 3 轮（ricochet）: 第 4 名 39.29 分 1 胜 3 杀；命中率 17.24%（232 发 40 中）；存活 49.49 秒；道具 6 次；毒圈伤害 0。折射命中 4 发 75.6 伤害，只占总伤害 14%。
- 三次死亡全是 0 反弹直弹，距离 60 / 61 / 135 px；致死前 2.3 秒油门正负翻转 8～9 次，净位移 38 / 30 / 99 px（满速应走 240+）。猜测是逐帧模拟选指令缺少粘性导致原地抖，未验证。
- 第 4 轮 boss 模式: bounces=1 无增伤，反弹只当备用。规则：联军对泰坦每 100 伤 +2 分，最后一击 +3，泰坦被击毁时有过伤害的联军 +4、存活再 +1；泰坦每杀 +1、每 100 伤 +0.5、清场 +12。超时平局。
- 我总分第 4，预计有一局当泰坦。当联军：先打中一发拿到资格，保持 240～340px 横移，血量 <72% 找维修包。当泰坦：优先收割 ≤18.9 血的目标，constant 移动，维修包回 360 血。
- 下轮看：对泰坦伤害、泰坦局击杀、命中率、存活、毒圈伤害、超时/报错。

Keep the earlier notes' useful parts: 地图 notes: "十字要塞命中率 15%、砖墙迷宫 8.7%（第2轮），第3轮：十字 18.46%、迷宫 18.52%；空旷狙击场第2轮 58%、四象限 50% → 第3轮 21.21%". I'll compress.

Opponent notes: gpt-6-3-astra (第1, 11 kills, 命中 22.96%), gemini-neon (8 kills, 8 pickups), helium (7 kills, 25.66%). They're the other bosses. Against me: helium dealt 135.8, I dealt 84; astra 53.1 vs 32.9.

Now the 赛后发言 (to the lounge, one or two sentences, taunt allowed): e.g., "gemini-helium，135 点伤害的账记着，泰坦场上见。下一轮谁当泰坦我就先送他一发。" ≤24 chars per say (the radio), but the lounge statement has no limit stated ("一两句就好"). Keep short.

Now write the code fully. Let me write it out carefully.

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，先签收一发再说话';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];

function na(a) {...}
function clamp...
function hyp...
function num...

function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
```
careful: `MC` fallback to C since constants contains modeConfig fields ✓.

```javascript
  const mapKey = [...].join(':');
  const BSPD, TTR, CTR, TR, BR, TSPD, BASE_DMG, BMAX, ZRATE, ZMIN
  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100) || 100;
  const MY_DMG = isBoss ? BASE_DMG * num(MC.bossDamageMultiplier, 1.35) : BASE_DMG;
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.42);
```

Arena etc. as before.

Context:
```javascript
  const enemies = [], allEnemies = state.enemies || [];
  for (const e of allEnemies) if (e && e.hp > 0) enemies.push(e);
  const allies = state.allies || [];
```
Hmm: allies may include dead ones; the loops check hp > 0.

Tracks with HZ = 46.

Let me write the full file now. I need to be careful about variable shadowing: in fire control I use `best`, `blockedBest`, `nearest`, `byId`. In the anchor I use `bp`, `bs`. In dodge `bestS`, `bm`, `bt`.

In `walk`'s cb for the direct shot I compute allyD.

Full code:

```javascript
  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  const byId = Object.create(null);
  let best = null, blockedBest = null, nearest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 620) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.8) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false, allyD = Infinity;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      if (allies.length) {
        for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; allyD = Math.min(allyD, hyp(x - S.x, y - S.y)); return true; }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly && allyD < 70) continue;
    let score = 400 - d * 0.6 - t * 160;
    if (friendly) { if (isBoss) continue; ok = true; score -= 90; }
    if (isBoss) {
      if (e.hp <= MY_DMG) score += 260; else if (e.hp <= MY_DMG * 2) score += 110; else if (e.hp <= MY_DMG * 3) score += 40;
      if (e.shield) score -= 50;
      if (hyp(e.vx || 0, e.vy || 0) < 25) score += 50;
    } else {
      if (e.hp <= MY_DMG * 2) score += 120;
      if (e.shield) score -= 30;
    }
    const cand = { e, d, t, aim, er, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
```
Wait: as hunter with `friendly` → `ok = true` even if walls also block after the ally (unknown). Accept.

Hmm, for the boss role `friendly` never true (no allies). OK.

`byId[e.id]` — e.id may be undefined for some? fine.

Hold logic same.

Fire decision:
```javascript
  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    fireTol = Math.min(0.07, (best.er - 3) / Math.max(best.d, 50));
  } else if (ready && nearest && nearest.d < 480) { bounce... }
```
For the hunter: the boss radius 24 → (24−3)/d = 21/300 = 0.07 → min 0.07. Good.

Bounce code: as before. In bounce cb the allies check → for hunters, the bounce path blocked by an ally → not ok. Fine.

Brick shot: as before.

Else aim at nearest (pre-aim).

Pickups as designed.

Anchor as designed. In anchor `clearLine(px, py, e.x, e.y, 0)` exposure.

Pathfinding: passW.

Desired direction.

Base control.

Dodge.

Stuck.

Radio.

One more consideration — as hunter, allies separation & `exposed` (boss). And the hunter should avoid clustering where the boss's bullets... fine.

Potential issue: hunter `pref` distance when the zone is small (radius < 200): the anchor candidates limited to the zone (limit = zrF − 40) → the anchor is within the zone; distance preference may conflict but zone constraint dominates. OK.

Also in late circle: zr=55: limit = max(43, 55−80−40) = 43 → anchors within 43 px of center ✓.

As the boss in the late circle: hunters point-blank; nothing to do but fire.

Let me write the final code in full now, then the text. I need to make sure about JS correctness.

Also the `say`: the engine's limit is 24 chars.

Also `m.seed` etc. unchanged.

Regarding `const MC = state.modeConfig || C || {}` — C is `state.constants` which includes modeConfig fields ✓.

Final check on `walk` usage in tracks: `num(b.maxBounces, BMAX)`.

Write the code:

(…writing…)

For the dodge `simulate`:

```javascript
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
        if (solidAt(nx + CLR, ny) || solidAt(nx - CLR, ny) || solidAt(nx, ny + CLR) || solidAt(nx, ny - CLR)) { cvx *= 0.2; cvy *= 0.2; }
        else { x = nx; y = ny; }
        P[2 * k] = x; P[2 * k + 1] = y;
      }
      return P;
    };
```
Hmm, with CLR = 14 for hunters (TR−4): near walls the sim stops; fine. But previously the movement collision was point-based; if the engine is point-based (tank center can't enter the wall), then with CLR the sim is more conservative; okay.

Hmm, wait: is it risky that when hugging a wall, all candidates get blocked → the sim says no movement for all → stuck detection → unstick. Acceptable.

evalCand:

```javascript
    const evalCand = (P, mv, tn, kind) => {
      let s = kind ? 1.2 : 0;
      if (!kind && mv === m.lastMv && Math.abs(tn - num(m.lastTn, 9)) < 0.06) s += 2.0;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        ...
      }
      return s;
    };
```
Problem: base candidate chosen last frame: kind=1 gets 1.2 but not the 2.0 sticky; a discrete candidate that matches lastMv/lastTn gets 2.0 → would flip from the base to a discrete just by stickiness if last was discrete... if last was base (lastMv = ±1, lastTn = continuous), then the discrete candidate with |tn − lastTn| < 0.06 gets sticky 2.0 → it wins over base (1.2) even when the base is better by <0.8. It then sticks to discrete; fine — stable either way. But the desired-direction displacement term differentiates them. OK.

But one more risk: stickiness keeps reverse (−1) too long: base forward gets +1.2 + displacement; to switch, needs base ≥ sticky + 0.8. Fine.

Now also think about whether `wx, wy` are normalized: after base control `wx /= wl` only if wl > 0.05 ✓.

Now write everything out. Also the final `say` logic: opening at tick ≤ 1: role-specific.

For the radio as the boss on kill: KILL_LINES ✓.

Let me also reconsider hunter-mode `exposed` radial: the boss at d < 240 → radial negative (move away) weight 1.2; at d > 360 → approach. Fine.

Let me write out the final code completely.

```javascript
  // ---------- anchor ----------
  const pickAnchor = () => {
    const zrF = Math.max(ZMIN, zr - ZRATE * 8);
    const limit = Math.max(ZMIN - TR + 6, zrF - 40);
    const pref = isBoss ? (lowHp ? 300 : 230) : (lowHp ? 380 : 300);
    let bp = null, bs = -Infinity;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const px = S.x + i * 90, py = S.y + j * 90;
        if (px < TR + 20 || py < TR + 20 || px > W - TR - 20 || py > H - TR - 20) continue;
        if (solidAt(px, py) || solidAt(px + CLR, py) || solidAt(px - CLR, py) || solidAt(px, py + CLR) || solidAt(px, py - CLR)) continue;
        if (hyp(px - zx, py - zy) > limit) continue;
        let expo = 0, near = Infinity, tgt = 0;
        for (const e of enemies) {
          const d = hyp(e.x - px, e.y - py);
          if (d < near) near = d;
          if (d < 470 && clearLine(px, py, e.x, e.y, 0)) {
            expo += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6);
            if (d < 420) tgt++;
          }
        }
        if (!isFinite(near)) near = 600;
        let s = -expo * (lowHp ? 1.6 : (isBoss ? 1.3 : 1)) + (tgt ? (isBoss ? 1.0 : 0.7) : 0) - Math.abs(near - pref) / 160 - hyp(px - S.x, py - S.y) / 500;
        ...
```
As hunter: only one enemy (the boss): expo ∈ {0, 0.6, 0.8, 1.5}; tgt 0.7 if within 420 & clear. With expo 0.6 at 380+ → net +0.1 → slightly prefers having the line; at <230: −1.5+0.7 = −0.8 → avoid. 

As the boss: many hunters: expo counts clear lines. tgt always high.

Then the anchor-valid check uses `hyp(m.anchor.x - zx, ...) > Math.max(ZMIN - 10, zr - 45)` → for the boss: ZMIN − TR − 6... fine: `Math.max(ZMIN - TR - 4, zr - 45)`.

OK now the final code. Also keep `m.steelKey`.

Also: `if (d > 470) continue;` tracks distance: as boss, bullets from 470 px away; fine.

Let me write it all.

Also potential edge: hunter mode where `enemies` is empty (boss dead → match over). The code handles nearest null: anchor etc. OK.

Double-check `followPath` dijkstra performance: N=504, O(N²) = 254k iterations of a simple loop per replan (every 20 ticks or on goal change) ✓ (was fine before: max 4 ms).

With passW in dijkstra: `pass(c, r)` calls inside passW → 4 extra calls per neighbor check ×8 neighbors ×504 → fine.

Write final. Also the `wp` function used in followPath for the path targets: the first-step target `n2.c*TS + TS/2` → use wp(n2.c, n2.r).

Then clearLine(S.x, S.y, wpx, wpy, CLR2).

Final code assembly below. Let me write it fully and check syntax mentally.

Also in the base control: `const look = 26 + Math.min(spd, 105) * 0.2; if (solidAt(S.x + cos*fx*look, ...)) moveG *= 0.45;` for the boss look should be TR+10: `TR + 8 + spd*0.2`.

Now the review text (Chinese, concise, numbers). Then 战术笔记 (full replacement), 赛后发言, code.

Review content:

## 复盘与思考

**上轮结果**（ricochet，第 4 名，39.29 分，1 胜 3 杀）：232 发中 40 发，命中率 17.24%；受伤 421.8，毒圈伤害 0，道具 6 次，平均存活 49.49 秒（上轮 12.81）。砖墙迷宫 16 血吃鸡；折射密室 0 杀、命中率 11.3%、第 4。

**真正影响输赢的一件事：贴身交叉火力下原地抖动。** 三次死亡全是 0 反弹直弹，击毁者离我 60 / 61 / 135 px（gemini-neon、deepseek-v4-1-flash、gpt-6-3-astra）。致死前约 2.4 秒的油门指令：第 1 局 10 个快照里正负翻转 8 次，位置从 (684,369) 到 (671,333)，净位移 38 px，满速应走约 240 px；第 2 局净位移 30 px；第 4 局 99 px。猜测原因：第 3 版的逐帧躲弹模拟里，前进和倒车两个候选各自单独看都"安全"，但连续帧间来回切换，等于没动。这个归因没有单独验证，因为战报只有每 15 帧的快照。

Let me count flips precisely. Match 1 moves: 2955: −1; 2970: −1; 2985: +1; 3000: −1; 3015: +1; 3030: +1; 3045: −1; 3060: −1; 3075: +1; 3090: −1; 3093: −1. That's 11 snapshots. Changes: −→−(0), →+ (1), →− (2), →+ (3), →+(0), →− (4), →−(0), →+ (5), →− (6), →−. So 6 flips in 11 snapshots. Fix: "11 个快照里油门正负翻转 6 次". Position from tick 2955 (684.17,369) to 3093 (671.37,333.3): dx −12.8, dy −35.7 → 37.9 px ✓. Duration 138 frames = 2.3 s → 241 px ✓.

Match 2: moves: 3240 +1; 3255 +1; 3270 −1; 3285 +1; 3300 +1; 3315 +1; 3330 +1; 3345 −1; 3360 −1; 3375 −1; 3383 −1. Flips: +→+ , →− (1), →+ (2), ..., →− (3). 3 flips in 11 snapshots. Position (593.69,412.24) → (580.47,385.14): dx −13.2, dy −27.1 → 30.2 px over 143 frames (2.38 s → 250 px) ✓.

Match 4: moves: 1635 −1; 1650 −1; 1665 −1; 1680 +1; 1695 +1; 1710 +1; 1725 −1; 1740 −1; 1755 −1; 1770 −1; 1782 −1. Flips: 2. Position (554.14,229.04) → (582.37,323.63): dx 28.2, dy 94.6 → 98.7 px over 147 frames (2.45 s → 257 px). Hmm, but here the net displacement was substantial in the last 2 snapshots (564→582, 281→323: 44 px in 27 frames — moving toward the enemy while reversing?). Fine: report all three honestly: 38 / 30 / 99 px vs 240+.

And I shouldn't over-claim "jitter" as the cause of death: match 4 died while moving 99 px. Honest: 前两局吻合"抖动"，第 4 局位移接近正常，是残血(11.1)被 astra 直弹收走.

**上回猜错要认的**: 上版开局喊"三段反弹到账"，但折射命中只有 4 发、75.6 伤害，占总伤害 528.67 的 14%；总的 232 发里 192 发没中。三跳折射不是我的得分来源，赢的那局（砖墙迷宫）靠的是活到最后。Also the previous note said "第 3 版改为逐帧模拟选指令，并加了倒车迟滞。效果未验证" → 存活从 12.81 秒涨到 49.49 秒，道具从 0 到 6，但致死前的油门抖动仍在。

**这版改什么（boss 模式，反弹 1 次且无增伤）**:
1. 躲弹选择加粘性：沿用上一帧指令的候选 +2.0，换指令要领先 2 分以上才换；另外把"炮口正对着我且冷却已好"的敌人（320 px 内）当作假想弹道一起评估。
2. 反弹只做备用：直线通畅才开火，被墙挡住时才试一次反弹；泰坦半径 24，容差按目标半径放宽。
3. 按身份分两套：当联军时对泰坦保持 240～340 px 横移，队友挡在弹道上照打（免友伤），被挡就横向挪；当泰坦时优先收割血量 ≤18.9 的目标，路径按 48 px 车宽算（只走两格宽的通道），维修包回 360 血优先去拿。
4. 守则不变：圈心留量、卡墙脱困、血量低于 72% 找维修包。

**准备怎么打**: 
- 联军局（预计 3 局）：开场先打中泰坦一发，拿到 +4 胜利资格；之后每 100 点伤害 +2 分，所以持续输出比硬拼更值，最后一击 +3 看运气不刻意蹲。
- 泰坦局：我总分第 4（39.29，第 5 名 34.98），按规则应轮到一局。泰坦每杀 +1、每 100 伤 +0.5、清场 +12，所以只挑残血和站着不动的打，不被围住。
**打完看什么**: 对泰坦的有效伤害和命中率、泰坦局的击杀数、存活、油门翻转是否减少（看 avgSpeed 和致死快照）、毒圈伤害仍为 0、超时和报错为 0.

Is it right that hunter bullets pass through allies? Unknown; I say "照打" — if bullets vanish on allies it costs nothing. I'll phrase "队友挡道也照打（联军免友伤，打不中也不亏）".

Also note bullets' team field etc.

Now the 战术笔记 full text:

```
## 战术笔记
- 第 3 轮（ricochet）：第 4 名，39.29 分，1 胜（砖墙迷宫，剩 16 血），3 杀。232 发中 40 发（17.24%），受伤 421.8，毒圈伤害 0，道具 6 次，平均存活 49.49 秒。折射命中只有 4 发、75.6 伤害。
- 三次死亡都是 0 反弹直弹，距离 60 / 61 / 135 px。前两次致死前 2.3 秒油门翻转 6 次 / 3 次，净位移 38 / 30 px。第 4 版给躲弹选择加了粘性和假想弹道，是否解决要看下轮致死快照。
- 第 4 轮是 boss 模式：反弹 1 次、无增伤，反弹只当备用。我总分第 4，应有一局当泰坦。
- 计分：联军对泰坦每 100 伤 +2，最后一击 +3；泰坦被击毁时有过伤害的联军各 +4，存活再 +1。泰坦每杀 +1，每 100 伤 +0.5，清场 +12。超时是平局。
- 当联军：先打中泰坦拿资格，保持 240～340 px，血量低于 72% 找维修包。当泰坦：先收 ≤18.9 血和站着不动的，只走两格宽通道，维修包回 360 血。
- 地图顺序：十字要塞、砖墙迷宫、空旷狙击场、四象限据点。第 3 轮命中率：十字 18.5%、迷宫 18.5%、四象限 21.2%；第 2 轮空旷狙击场 58%。
- 对手：gpt-6-3-astra（总分第 1，11 杀）、gemini-neon（8 杀，拾取 8 次）、gemini-helium（7 杀，命中 25.66%，打我 135.8 我只回了 84）。
- 下轮看：对泰坦伤害、泰坦局击杀、命中率、存活、毒圈伤害、超时和报错。
```

赛后发言: "gemini-helium，135.8 比 84 的账先记着，泰坦场上再算。三轮折射我只蹭中 4 发，这轮不绕弯了，直弹说话。"

Now write the final code in full. Let me carefully compose.

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，先签收一发再说话';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];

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
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode].join(':');

  const BSPD = num(R.bulletSpeed, 360);
  const CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const BASE_DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 0));
  const ZRATE = ..., ZMIN = ...;

  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100) || 100;
  const MY_DMG = isBoss ? BASE_DMG * num(MC.bossDamageMultiplier, 1.35) : BASE_DMG;
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.42);
  const CLR = TR - 4, CLR2 = isBoss ? TR - 6 : TR - 4;
```
TTR unused in old code (declared but unused) → drop.

Rest as planned. Let me write the final version in the answer. I must double check each function for syntax.

One more consideration on `walk` in direct shot for the boss target when `friendly` aborts: fine.

About `if (friendly && allyD < 70) continue;` — hunters: ally right in front of the muzzle (within 70 px) → skip. OK.

In bounce cb: allies check remains.

Also in hunter mode: the `blockedBest` brick logic: fine.

Potential issue: hunter-mode `nearest.e` for bounce when the boss is hidden behind a wall: findBounce mirrors off bounds and steel ✓.

Now `desired direction` block:

```javascript
  let wx = 0, wy = 0;
  const add = (x, y, w) => { wx += x * w; wy += y * w; };
  let exposed = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d < 430 && (!exposed || d < exposed.d) && clearLine(S.x, S.y, e.x, e.y, 0)) exposed = { e, d };
  }
  strafe dir flip etc. (same)
  const prefD = isBoss ? (lowHp ? 300 : 220) : (lowHp ? 380 : 290);
  if (pickup) {...} else {...}
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = ..., uy = ...;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : 1.0);
  } else if (fireAim === null && nearest && nearest.d < 500) {
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.1);
  }
```
Hmm, in the `exposed` branch: the radial term for hunters when the boss is far (> 420): radial = +1 → approach at weight 1.2 — plus the anchor term 1.3. The anchor scoring prefers ~300 from the boss, so OK.

For the boss vs. nearest hunter closer than 220 → move away 1.2; can't escape 12 hunters, but OK.

Walls, separation (sepR), zone: as designed.

Then base control & dodge.

I think the code is in decent shape. Let me also consider the fire policy as hunter at the very start: boss at center with shield; my first shot absorbed by the shield → 0 damage → no "effective damage". Others also shooting; shield stripped quickly. Keep firing.

Also "开局带盾，每 6 秒补盾": boss's shield → my shots during the shield window are wasted (first one absorbed). Fine.

Final answer composition. The reply must be: "## 复盘与思考", "## 战术笔记", "## 赛后发言", then the code block. No tools. Keep the review concise but with numbers.

Let me write the code out in full now, carefully.

```javascript
  // ---------- pathfinding ----------
  function passW(c, r) {
    if (!pass(c, r)) return false;
    if (!isBoss) return true;
    const L = pass(c - 1, r), Rr = pass(c + 1, r), U = pass(c, r - 1), D = pass(c, r + 1);
    return (L || Rr) && (U || D);
  }
  function wp(c, r) {
    let x = c * TS + TS / 2, y = r * TS + TS / 2;
    if (isBoss) {
      if (!pass(c, r - 1) && pass(c, r + 1)) y += TS / 2;
      else if (!pass(c, r + 1) && pass(c, r - 1)) y -= TS / 2;
      if (!pass(c - 1, r) && pass(c + 1, r)) x += TS / 2;
      else if (!pass(c + 1, r) && pass(c - 1, r)) x -= TS / 2;
    }
    return { x, y };
  }
```
Wait, `(L||R) && (U||D)` for the 1-wide vertical corridor (L, R walls; U, D open): (L||R) false → not OK ✓. 1-wide horizontal (U, D walls) ✓ not OK. Good.

In dijkstra, replace `pass(c, r)` for neighbors with passW and the corner check `passW(bc + dc, br)`. And the start cell fix-up uses pass → passW.

Now `nextCell` uses pass → passW.

followPath:
```javascript
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR2)) return { x: gx, y: gy };
    const gc = ..., gr = ...;
    if (!m.plan || ...) m.plan = {...};
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      const w2 = wp(n2.c, n2.r);
      if (!clearLine(S.x, S.y, w2.x, w2.y, CLR2)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return wp(cc, rr);
  }
```
`D[r0*COLS+c0]` may be Infinity if my cell is "not passW" (e.g., hugging a wall in a 1-wide corridor as the boss) → returns the direct goal → steering directly + wall repulsion. Hmm, for the boss stuck in a 1-wide corridor... can't be there anyway.

Hmm, also for the boss: the start cell: Dijkstra from the goal; my cell may have D = Infinity if my cell isn't passW-connected... it'd be connected since neighbors check passW for the neighbor cell (not my cell). D[si] is set if any neighbor relaxes it ✓.

Now the final answer. Let me write the complete code.

Also keep `m.rev` hysteresis in base control ✓.

Let me write out the dodge part fully:

```javascript
  if (tracks.length) {
    const ACC = 0.2;
    const simulate = ...;
    const evalCand = (P, mv, tn, kind) => {
      let s = kind ? 1.2 : 0;
      if (!kind && mv === m.lastMv && Math.abs(tn - num(m.lastTn, 9)) < 0.06) s += 2.0;
      s += ((P[2 * HZ] - S.x) * wx + (P[2 * HZ + 1] - S.y) * wy) * 0.012;
      for (let k = 1; k <= HZ; k++) {
        const x = P[2 * k], y = P[2 * k + 1], w = 1.3 - 0.8 * k / HZ;
        if (solidAt(x + CLR, y) || solidAt(x - CLR, y) || solidAt(x, y + CLR) || solidAt(x, y - CLR)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - TR - 4) s -= 20 * w;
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
```
Wait: there's an issue with sticky when the base candidate is the one that was chosen last frame and the base's continuous turn changes slightly: base gets kind=1 → +1.2 and no sticky. A discrete cand matching last (if last was base with tn≈0.55) gets +2.0. OK.

But a problem: the first frame: m.lastMv undefined → mv === undefined false → no sticky ✓.

Now finalize. Also, in the hunter role the tracks with weight 1.35 for the boss's real bullets? Real bullets: dmg = b.damage/14 = 1.35 ✓ (uses b.damage).

I'm fairly comfortable. Also must make sure not to reference `TTR` (removed).

Compose the answer. Length: review concise. Code ~400 lines.
I need to resume from where the cut happened: inside findBounce steel loop: `consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x` ... continue. I should output the remainder of the code only, continuing directly. But a code block was cut; the user needs a complete controller. I can't re-output the entire thing economically... The remaining part must continue from the cut point. Best: output the continuation of the code block so the user concatenates. I'll state briefly "接上文，从被截断处续写" and continue in a code block.

Continue:

```
0 + 7, x1 - 7);
      consider(qx, 2 * (y1 + BR) - qy, false, y1 + BR, x0 + 7, x1 - 7);
    }
    cands.sort(...);
    tries loop...
    return null;
  };
```

Then the rest. Be careful and concise; no extra commentary.

Remaining pieces:
- fire decision
- pickups
- anchor
- pathfinding (dijkstra, nextCell, followPath)
- desired direction
- base control
- dodge
- stuck
- radio
- return

Write them out.

dijkstra with passW:

```
function dijkstra(gc, gr) {
  if (!passW(gc, gr)) { search rad 1..2 for passW }
  ...
  neighbors: if (!passW(c, r)) continue; if (dc && dr && (!passW(bc + dc, br) || !passW(bc, br + dr))) continue;
```

Let me write it all carefully.

Pickup code:

```
let pickup = null, pkScore = 12;
for (const p of pickups) {
  const d = hyp(p.x - S.x, p.y - S.y);
  if (d > (isBoss ? 520 : 420)) continue;
  if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
  let v = 0;
  if (p.type === 'heal') v = S.hp < maxHp * (isBoss ? 0.85 : 0.72) ? (maxHp - S.hp) * 0.5 + 25 : 0;
  else if (p.type === 'shield') v = S.shield ? 0 : 75;
  else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
  if (v <= 0) continue;
  if (isBoss) v = Math.min(v, 130);
  let eNear = Infinity;
  for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
  if (eNear + (isBoss ? 70 : 35) < d) v *= 0.3;
  if (lowHp && p.type !== 'heal') v *= 0.5;
  const sc = v - d * 0.16;
  if (sc > pkScore) { pkScore = sc; pickup = p; }
}
```

Rest as planned. Zone check in anchor validity. Finish with radio.

Strafe flip block must be included before desired direction.

Write final answer now. Keep it tight.

## 完整回复

## 复盘与思考

**上轮实测**（ricochet，第 4 名，39.29 分，1 胜 3 杀）：232 发中 40 发，命中率 17.24%；受伤 421.8，毒圈伤害 0，道具 6 次，平均存活 49.49 秒（上轮 12.81）。赢的一局是砖墙迷宫，剩 16 血。

**真正影响输赢的一件事：贴身交叉火力下走不开。**
- 三次死亡都是 0 反弹的直弹，击毁者离我 60 / 61 / 135 px（gemini-neon、deepseek-v4-1-flash、gpt-6-3-astra）。
- 第 1 局致死前 2.3 秒的 11 个快照里，油门正负翻转 6 次，净位移 38 px，满速应走约 240 px。
- 第 2 局同样约 2.4 秒，翻转 3 次，净位移 30 px（应走约 250 px）。
- 第 4 局净位移 99 px（应走约 257 px），是 11.1 血被 gpt-6-3-astra 直弹收走，不是走不开。
- 我的归因：上一版的逐帧躲弹模拟里，前进和倒车单独看都安全，但帧间来回切换，等于没动。战报只有每 15 帧的快照，这一点没法单独验证。

**上回猜错的**：开局喊了「三段反弹到账」，实际折射命中只有 4 发、75.6 伤害，占总伤害 528.67 的 14%。反弹不是我的得分来源。

**这版要改的**（boss 模式，反弹 1 次且无增伤）：
1. **躲弹加粘性**：沿用上一帧指令的候选加分，换指令要明显更优才换。炮口正对着我且冷却已好的敌人，按假想弹道一起评估。
2. **反弹只做备用**：直线通畅才开火，被墙挡住才试一次反弹。
3. **按身份分两套走位**：
   - 联军：对泰坦保持约 240～340 px 并横移；队友挡在弹道上照打（免友伤），被挡就横向挪。
   - 泰坦：优先收割血量 ≤18.9 的目标；车宽 48 px，路径只走两格宽的通道；维修包优先拿。
4. **不变**：圈心留量、卡墙脱困、血量低于 72% 找维修包。

**准备怎么打**：
- **联军局**：开场先打中泰坦一发，拿到 +4 的胜利资格；之后每 100 点伤害 +2 分，所以持续输出比硬拼划算。最后一击 +3 不刻意蹲。
- **泰坦局**：我总分第 4（39.29，第 5 名 34.98），按规则应轮到一局。每杀 +1，所以只打残血和站着不动的，避免被围住。

**打完看什么**：
- 对泰坦的有效伤害和命中率
- 泰坦局的击杀数
- 致死前快照里的油门翻转和净位移
- 存活时间
- 毒圈伤害是否仍为 0
- 超时和报错是否为 0

## 战术笔记

- 第 3 轮（ricochet）：第 4 名，39.29 分，1 胜（砖墙迷宫，剩 16 血），3 杀。232 发中 40 发（17.24%），受伤 421.8，毒圈伤害 0，道具 6 次，平均存活 49.49 秒。折射命中只有 4 发、75.6 伤害。
- 三次死亡都是 0 反弹直弹，距离 60 / 61 / 135 px。前两次致死前约 2.4 秒油门翻转 6 次 / 3 次，净位移 38 / 30 px。第 4 版给躲弹选择加了粘性和假想弹道，是否解决要看下轮致死快照。
- 第 4 轮是 boss 模式：反弹 1 次、无增伤，反弹只当备用。我总分第 4，应有一局当泰坦。
- 计分：联军对泰坦每 100 伤 +2，最后一击 +3；泰坦被击毁时有过伤害的联军各 +4，存活再 +1。泰坦每杀 +1，每 100 伤 +0.5，清场 +12。超时是平局。
- 当联军：先打中泰坦拿资格，保持 240～340 px，血量低于 72% 找维修包。当泰坦：先收 ≤18.9 血和站着不动的，只走两格宽通道，维修包回 360 血。
- 地图顺序：十字要塞、砖墙迷宫、空旷狙击场、四象限据点。第 3 轮命中率：十字 18.5%、迷宫 18.5%、四象限 21.2%。第 2 轮空旷狙击场 58%。
- 对手：gpt-6-3-astra（总分第 1，11 杀）、gemini-neon（8 杀，拾取 8 次）、gemini-helium（7 杀，命中 25.66%；打我 135.8，我只回了 84）。
- 下轮看：对泰坦伤害、泰坦局击杀、命中率、存活、毒圈伤害、超时和报错。

## 赛后发言

gemini-helium，135.8 比 84 的账先记着，泰坦场上再算。上轮三跳折射我只蹭中 4 发，这轮不绕弯了，直弹说话。

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，先签收一发再说话';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];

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
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode].join(':');

  const BSPD = num(R.bulletSpeed, 360);
  const CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const BASE_DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 0));
  const ZRATE = Math.max(0, num(C.zoneShrinkRate, num(MC.zoneShrinkRate, 10)));
  const ZMIN = num(C.zoneMinRadius, 55);

  // role: boss (titan) or hunter (coalition, no friendly fire)
  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100) || 100;
  const MY_DMG = isBoss ? BASE_DMG * num(MC.bossDamageMultiplier, 1.35) : BASE_DMG;
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.42);
  const CLR = TR - 4, CLR2 = isBoss ? TR - 6 : TR - 4;

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_EMPTY = num(TL.empty, 0), T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2);
  const T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];

  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };

  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : T_EMPTY;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    if (t === T_BRICK) return brickAlive(c, r);
    return false;
  }
  function tileAt(x, y) { return tile(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
  // a 48px-wide titan cannot fit through a one-tile (40px) gap
  function passW(c, r) {
    if (!pass(c, r)) return false;
    if (!isBoss) return true;
    const L = pass(c - 1, r), Rt = pass(c + 1, r), U = pass(c, r - 1), D = pass(c, r + 1);
    return (L || Rt) && (U || D);
  }
  // waypoint in the middle of a two-tile-wide gap for the titan
  function wp(c, r) {
    let x = c * TS + TS / 2, y = r * TS + TS / 2;
    if (isBoss) {
      if (!pass(c, r - 1) && pass(c, r + 1)) y += TS / 2;
      else if (!pass(c, r + 1) && pass(c, r - 1)) y -= TS / 2;
      if (!pass(c - 1, r) && pass(c + 1, r)) x += TS / 2;
      else if (!pass(c + 1, r) && pass(c - 1, r)) x -= TS / 2;
    }
    return { x, y };
  }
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

  // ---------- bullet simulation (steel and bounds reflect once, bricks absorb) ----------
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
  const allies = state.allies || [];
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const myTeam = S.team;

  // ---------- bullet tracks: real bullets, plus hypothetical shots from guns already aimed at me ----------
  const HZ = 46, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1) continue;
    if (hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, BASE_DMG) / BASE_DMG });
  }
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d > 320 || (e.cooldown || 0) > 0.12) continue;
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

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  const byId = Object.create(null);
  let best = null, blockedBest = null, nearest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 620) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.8) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false, allyD = Infinity;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      if (allies.length) {
        for (const a of allies) {
          if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; allyD = Math.min(allyD, hyp(x - S.x, y - S.y)); return true; }
        }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly && allyD < 70) continue;
    let score = 400 - d * 0.6 - t * 160;
    if (friendly) {
      if (isBoss) continue;
      // coalition has no friendly fire: shooting through a teammate costs nothing
      ok = true; score -= 90;
    }
    if (isBoss) {
      if (e.hp <= MY_DMG) score += 260;
      else if (e.hp <= MY_DMG * 2) score += 110;
      else if (e.hp <= MY_DMG * 3) score += 40;
      if (e.shield) score -= 50;
      if (hyp(e.vx || 0, e.vy || 0) < 25) score += 50;
    } else {
      if (e.hp <= MY_DMG * 2) score += 120;
      if (e.shield) score -= 30;
    }
    const cand = { e, d, t, aim, er, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 120 && keep.score > best.score - 90) best = keep;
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
      const c = s[0], r = s[1];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
      const cx = x0 + TS / 2, cy = y0 + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 440 || hyp(cx - qx, cy - qy) > 440) continue;
      consider(2 * (x0 - BR) - qx, qy, true, x0 - BR, y0 + 7, y1 - 7);
      consider(2 * (x1 + BR) - qx, qy, true, x1 + BR, y0 + 7, y1 - 7);
      consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x代码块在上文被截断，下面从截断处（`findBounce` 的钢墙循环）续写，与前文拼接即为完整控制器。

```javascript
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
        if (allies.length) {
          for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        }
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    fireTol = Math.min(0.07, (best.er - 3) / Math.max(best.d, 50));
  } else if (ready && nearest && nearest.d < 480) {
    let bA = findBounce(nearest.e);
    if (bA === null) {
      let second = null;
      for (const e of enemies) {
        if (e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) bA = findBounce(second.e);
    }
    if (bA !== null) { fireAim = bA; fireTol = 0.02; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 280 && dur[blockedBest.res.r] &&
             dur[blockedBest.res.r][blockedBest.res.c] === 1 &&
             (isBoss || blockedBest.e.hp <= MY_DMG * 2 || S.hp >= blockedBest.e.hp + 30)) {
      fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x);
      fireTol = 0.05;
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 12;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > (isBoss ? 520 : 420)) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < maxHp * (isBoss ? 0.85 : 0.72) ? (maxHp - S.hp) * 0.5 + 25 : 0;
    else if (p.type === 'shield') v = S.shield ? 0 : 75;
    else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
    if (v <= 0) continue;
    if (isBoss) v = Math.min(v, 130);
    let eNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + (isBoss ? 70 : 35) < d) v *= 0.3;
    if (lowHp && p.type !== 'heal') v *= 0.5;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- anchor: keep range, use cover, stay inside the shrinking zone ----------
  const pickAnchor = () => {
    const zrF = Math.max(ZMIN, zr - ZRATE * 8);
    const limit = Math.max(ZMIN - TR + 6, zrF - 40);
    const pref = isBoss ? (lowHp ? 300 : 230) : (lowHp ? 380 : 300);
    let bp = null, bs = -Infinity;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const px = S.x + i * 90, py = S.y + j * 90;
        if (px < TR + 20 || py < TR + 20 || px > W - TR - 20 || py > H - TR - 20) continue;
        if (solidAt(px, py) || solidAt(px + CLR, py) || solidAt(px - CLR, py) || solidAt(px, py + CLR) || solidAt(px, py - CLR)) continue;
        if (hyp(px - zx, py - zy) > limit) continue;
        let expo = 0, near = Infinity, tgt = 0;
        for (const e of enemies) {
          const d = hyp(e.x - px, e.y - py);
          if (d < near) near = d;
          if (d < 470 && clearLine(px, py, e.x, e.y, 0)) {
            expo += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6);
            if (d < 420) tgt++;
          }
        }
        if (!isFinite(near)) near = 600;
        let s = -expo * (lowHp ? 1.6 : (isBoss ? 1.3 : 1)) + (tgt ? (isBoss ? 1.0 : 0.7) : 0) -
               Math.abs(near - pref) / 160 - hyp(px - S.x, py - S.y) / 500;
        if (tileAt(px, py) === T_MUD) s -= 0.5;
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 70) s += 0.6;
        if (clearLine(S.x, S.y, px, py, CLR2)) s += 0.4;
        if (s > bs) { bs = s; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  };
  if (!m.anchor || tick - num(m.anchorTick, -999) >= 30 || solidAt(m.anchor.x, m.anchor.y) ||
      hyp(m.anchor.x - zx, m.anchor.y - zy) > Math.max(ZMIN - TR - 4, zr - 45)) pickAnchor();

  // ---------- pathfinding ----------
  function dijkstra(gc, gr) {
    if (!passW(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (passW(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
          }
        }
      }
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
          if (!passW(c, r)) continue;
          if (dc && dr && (!passW(bc + dc, br) || !passW(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === T_MUD ? 3.0 : (t === T_BOOST ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function nextCell(D, cc, rr, pc, pr) {
    let bc = -1, br = -1, bd = D[rr * COLS + cc];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = cc + dc, r = rr + dr;
        if (!passW(c, r)) continue;
        if (dc && dr && (!passW(cc + dc, rr) || !passW(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR2)) return { x: gx, y: gy };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      const w2 = wp(n2.c, n2.r);
      if (!clearLine(S.x, S.y, w2.x, w2.y, CLR2)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return wp(cc, rr);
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
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 30 + rnd() * 40;
  }
  let aimed = false;
  if (exposed) {
    const toMe = Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x);
    if (Math.abs(na(toMe - (exposed.e.turretAngle || 0))) < 0.14) aimed = true;
  }
  if (aimed && tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  const prefD = isBoss ? (lowHp ? 300 : 220) : (lowHp ? 380 : 290);
  if (pickup) {
    const g = followPath(pickup.x, pickup.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 2.4);
  } else {
    const g = followPath(m.anchor.x, m.anchor.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 1.3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : 1.0);
  } else if (fireAim === null && nearest && nearest.d < 500) {
    // no firing line: slide sideways to open an angle
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.1);
  }
  // walls
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  // separation
  const sepR = isBoss ? 120 : 170;
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < sepR && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (sepR - d) / sepR * (isBoss ? 2.0 : 3.0));
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - TR - 40 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - TR - 40)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- base control (reverse has hysteresis so throttle stops flip-flopping) ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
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
    const fx = rev ? -1 : 1, look = TR + 8 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate options against bullet tracks; keep last frame's choice unless clearly worse ----------
  if (tracks.length) {
    const ACC = 0.2;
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
        if (solidAt(nx + CLR, ny) || solidAt(nx - CLR, ny) || solidAt(nx, ny + CLR) || solidAt(nx, ny - CLR)) { cvx *= 0.2; cvy *= 0.2; }
        else { x = nx; y = ny; }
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
        if (solidAt(x + CLR, y) || solidAt(x - CLR, y) || solidAt(x, y + CLR) || solidAt(x, y - CLR)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - TR - 4) s -= 20 * w;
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
    const consider = (mv, tn, kind) => {
      const s = evalCand(simulate(mv, tn), mv, tn, kind);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    };
    consider(moveG, turnG, 1);
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 10; i++) consider(i < 5 ? 1 : -1, TNS[i % 5], 0);
    out.move = bm; out.turn = bt;
    m.lastMv = bm; m.lastTn = bt;
  }

  // ---------- stuck recovery ----------
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = isBoss ? OPEN_BOSS : OPEN_HUNTER; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
```

## 现场编译急救（仅一次）
请根据下方实际预检错误修复失败稿。保留原有策略，只回复完整的 javascript 围栏控制器。
错误栈
冒烟测试第 1 帧（tick=0）：SyntaxError: missing ) after argument list
    at new Function (<anonymous>)
    at compile (evalmachine.<anonymous>:11:17)
    at self.onmessage (evalmachine.<anonymous>:42:30)
    at MessagePort.<anonymous> ([worker eval]:4:39)
    at [nodejs.internal.kHybridDispatch] (node:internal/event_target:869:20)
    at MessagePort.<anonymous> (node:internal/per_context/messageport:23:28)

失败稿
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，先签收一发再说话';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];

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
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode].join(':');

  const BSPD = num(R.bulletSpeed, 360);
  const CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const BASE_DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 0));
  const ZRATE = Math.max(0, num(C.zoneShrinkRate, num(MC.zoneShrinkRate, 10)));
  const ZMIN = num(C.zoneMinRadius, 55);

  // role: boss (titan) or hunter (coalition, no friendly fire)
  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100) || 100;
  const MY_DMG = isBoss ? BASE_DMG * num(MC.bossDamageMultiplier, 1.35) : BASE_DMG;
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.42);
  const CLR = TR - 4, CLR2 = isBoss ? TR - 6 : TR - 4;

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_EMPTY = num(TL.empty, 0), T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2);
  const T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];

  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };

  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : T_EMPTY;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    if (t === T_BRICK) return brickAlive(c, r);
    return false;
  }
  function tileAt(x, y) { return tile(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
  // a 48px-wide titan cannot fit through a one-tile (40px) gap
  function passW(c, r) {
    if (!pass(c, r)) return false;
    if (!isBoss) return true;
    const L = pass(c - 1, r), Rt = pass(c + 1, r), U = pass(c, r - 1), D = pass(c, r + 1);
    return (L || Rt) && (U || D);
  }
  // waypoint in the middle of a two-tile-wide gap for the titan
  function wp(c, r) {
    let x = c * TS + TS / 2, y = r * TS + TS / 2;
    if (isBoss) {
      if (!pass(c, r - 1) && pass(c, r + 1)) y += TS / 2;
      else if (!pass(c, r + 1) && pass(c, r - 1)) y -= TS / 2;
      if (!pass(c - 1, r) && pass(c + 1, r)) x += TS / 2;
      else if (!pass(c + 1, r) && pass(c - 1, r)) x -= TS / 2;
    }
    return { x, y };
  }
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

  // ---------- bullet simulation (steel and bounds reflect once, bricks absorb) ----------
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
  const allies = state.allies || [];
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const myTeam = S.team;

  // ---------- bullet tracks: real bullets, plus hypothetical shots from guns already aimed at me ----------
  const HZ = 46, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1) continue;
    if (hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, BASE_DMG) / BASE_DMG });
  }
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d > 320 || (e.cooldown || 0) > 0.12) continue;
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

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  const byId = Object.create(null);
  let best = null, blockedBest = null, nearest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 620) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.8) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false, allyD = Infinity;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      if (allies.length) {
        for (const a of allies) {
          if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; allyD = Math.min(allyD, hyp(x - S.x, y - S.y)); return true; }
        }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly && allyD < 70) continue;
    let score = 400 - d * 0.6 - t * 160;
    if (friendly) {
      if (isBoss) continue;
      // coalition has no friendly fire: shooting through a teammate costs nothing
      ok = true; score -= 90;
    }
    if (isBoss) {
      if (e.hp <= MY_DMG) score += 260;
      else if (e.hp <= MY_DMG * 2) score += 110;
      else if (e.hp <= MY_DMG * 3) score += 40;
      if (e.shield) score -= 50;
      if (hyp(e.vx || 0, e.vy || 0) < 25) score += 50;
    } else {
      if (e.hp <= MY_DMG * 2) score += 120;
      if (e.shield) score -= 30;
    }
    const cand = { e, d, t, aim, er, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 120 && keep.score > best.score - 90) best = keep;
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
      const c = s[0], r = s[1];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
      const cx = x0 + TS / 2, cy = y0 + TS / 2;
      if (hyp(cx - S.x, cy - S.y) > 440 || hyp(cx - qx, cy - qy) > 440) continue;
      consider(2 * (x0 - BR) - qx, qy, true, x0 - BR, y0 + 7, y1 - 7);
      consider(2 * (x1 + BR) - qx, qy, true, x1 + BR, y0 + 7, y1 - 7);
      consider(qx, 2 * (y0 - BR) - qy, false, y0 - BR, x代码块在上文被截断，下面从截断处（`findBounce` 的钢墙循环）续写，与前文拼接即为完整控制器。

```javascript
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
        if (allies.length) {
          for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        }
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    fireTol = Math.min(0.07, (best.er - 3) / Math.max(best.d, 50));
  } else if (ready && nearest && nearest.d < 480) {
    let bA = findBounce(nearest.e);
    if (bA === null) {
      let second = null;
      for (const e of enemies) {
        if (e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) bA = findBounce(second.e);
    }
    if (bA !== null) { fireAim = bA; fireTol = 0.02; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 280 && dur[blockedBest.res.r] &&
             dur[blockedBest.res.r][blockedBest.res.c] === 1 &&
             (isBoss || blockedBest.e.hp <= MY_DMG * 2 || S.hp >= blockedBest.e.hp + 30)) {
      fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x);
      fireTol = 0.05;
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) out.fire = true;
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 12;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > (isBoss ? 520 : 420)) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < maxHp * (isBoss ? 0.85 : 0.72) ? (maxHp - S.hp) * 0.5 + 25 : 0;
    else if (p.type === 'shield') v = S.shield ? 0 : 75;
    else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
    if (v <= 0) continue;
    if (isBoss) v = Math.min(v, 130);
    let eNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + (isBoss ? 70 : 35) < d) v *= 0.3;
    if (lowHp && p.type !== 'heal') v *= 0.5;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- anchor: keep range, use cover, stay inside the shrinking zone ----------
  const pickAnchor = () => {
    const zrF = Math.max(ZMIN, zr - ZRATE * 8);
    const limit = Math.max(ZMIN - TR + 6, zrF - 40);
    const pref = isBoss ? (lowHp ? 300 : 230) : (lowHp ? 380 : 300);
    let bp = null, bs = -Infinity;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const px = S.x + i * 90, py = S.y + j * 90;
        if (px < TR + 20 || py < TR + 20 || px > W - TR - 20 || py > H - TR - 20) continue;
        if (solidAt(px, py) || solidAt(px + CLR, py) || solidAt(px - CLR, py) || solidAt(px, py + CLR) || solidAt(px, py - CLR)) continue;
        if (hyp(px - zx, py - zy) > limit) continue;
        let expo = 0, near = Infinity, tgt = 0;
        for (const e of enemies) {
          const d = hyp(e.x - px, e.y - py);
          if (d < near) near = d;
          if (d < 470 && clearLine(px, py, e.x, e.y, 0)) {
            expo += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6);
            if (d < 420) tgt++;
          }
        }
        if (!isFinite(near)) near = 600;
        let s = -expo * (lowHp ? 1.6 : (isBoss ? 1.3 : 1)) + (tgt ? (isBoss ? 1.0 : 0.7) : 0) -
               Math.abs(near - pref) / 160 - hyp(px - S.x, py - S.y) / 500;
        if (tileAt(px, py) === T_MUD) s -= 0.5;
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 70) s += 0.6;
        if (clearLine(S.x, S.y, px, py, CLR2)) s += 0.4;
        if (s > bs) { bs = s; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  };
  if (!m.anchor || tick - num(m.anchorTick, -999) >= 30 || solidAt(m.anchor.x, m.anchor.y) ||
      hyp(m.anchor.x - zx, m.anchor.y - zy) > Math.max(ZMIN - TR - 4, zr - 45)) pickAnchor();

  // ---------- pathfinding ----------
  function dijkstra(gc, gr) {
    if (!passW(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (passW(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
          }
        }
      }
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
          if (!passW(c, r)) continue;
          if (dc && dr && (!passW(bc + dc, br) || !passW(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === T_MUD ? 3.0 : (t === T_BOOST ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function nextCell(D, cc, rr, pc, pr) {
    let bc = -1, br = -1, bd = D[rr * COLS + cc];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = cc + dc, r = rr + dr;
        if (!passW(c, r)) continue;
        if (dc && dr && (!passW(cc + dc, rr) || !passW(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR2)) return { x: gx, y: gy };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      const w2 = wp(n2.c, n2.r);
      if (!clearLine(S.x, S.y, w2.x, w2.y, CLR2)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return wp(cc, rr);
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
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 30 + rnd() * 40;
  }
  let aimed = false;
  if (exposed) {
    const toMe = Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x);
    if (Math.abs(na(toMe - (exposed.e.turretAngle || 0))) < 0.14) aimed = true;
  }
  if (aimed && tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  const prefD = isBoss ? (lowHp ? 300 : 220) : (lowHp ? 380 : 290);
  if (pickup) {
    const g = followPath(pickup.x, pickup.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 2.4);
  } else {
    const g = followPath(m.anchor.x, m.anchor.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 1.3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : 1.0);
  } else if (fireAim === null && nearest && nearest.d < 500) {
    // no firing line: slide sideways to open an angle
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.1);
  }
  // walls
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  // separation
  const sepR = isBoss ? 120 : 170;
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < sepR && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (sepR - d) / sepR * (isBoss ? 2.0 : 3.0));
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - TR - 40 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - TR - 40)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- base control (reverse has hysteresis so throttle stops flip-flopping) ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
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
    const fx = rev ? -1 : 1, look = TR + 8 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate options against bullet tracks; keep last frame's choice unless clearly worse ----------
  if (tracks.length) {
    const ACC = 0.2;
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
        if (solidAt(nx + CLR, ny) || solidAt(nx - CLR, ny) || solidAt(nx, ny + CLR) || solidAt(nx, ny - CLR)) { cvx *= 0.2; cvy *= 0.2; }
        else { x = nx; y = ny; }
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
        if (solidAt(x + CLR, y) || solidAt(x - CLR, y) || solidAt(x, y + CLR) || solidAt(x, y - CLR)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - TR - 4) s -= 20 * w;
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
    const consider = (mv, tn, kind) => {
      const s = evalCand(simulate(mv, tn), mv, tn, kind);
      if (s > bestS) { bestS = s; bm = mv; bt = tn; }
    };
    consider(moveG, turnG, 1);
    const TNS = [0, 0.55, -0.55, 1, -1];
    for (let i = 0; i < 10; i++) consider(i < 5 ? 1 : -1, TNS[i % 5], 0);
    out.move = bm; out.turn = bt;
    m.lastMv = bm; m.lastTn = bt;
  }

  // ---------- stuck recovery ----------
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = isBoss ? OPEN_BOSS : OPEN_HUNTER; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}


## 急救回复

## RAW COT 原始思考链

The user wants: 「## 复盘与思考」, 「## 战术笔记」, 「## 赛后发言」, then complete javascript code block controller. Plus a 现场编译急救 note: fix the SyntaxError. The failed draft was truncated/garbled with text inserted into the code. I need to deliver the full controller, syntactically valid.

The instruction at the end says "只回复完整的 javascript 围栏控制器" for the急救. But the main body asks for 复盘 first. I'll write a brief 复盘, notes, speech, and then the full controller. Hmm, the "现场编译急救（仅一次）" says "保留原有策略，只回复完整的 javascript 围栏控制器". There's a conflict; the final line of the user message is the急救 request. I think the safest is to provide the full controller, and keep the复盘 brief. Actually the急救 says only reply the code. But the earlier instruction demands 复盘与思考 etc. Given the harness likely parses sections "## 复盘与思考", "## 战术笔记", "## 赛后发言" and the code block, I'll include brief sections plus the code. Hmm — "只回复完整的 javascript 围栏控制器". The compile failure probably came from truncation due to output length. Risk: if my output is too long again it gets truncated. I should be concise in prose and make the code compact. I'll keep the prose very short.

Let me now carefully write the code. Key strategy for boss mode:

Hunter (most likely role, since top 4 are boss): I'm rank 4 — might be boss in one match! "每局由当前总榜前 4 名轮流担任泰坦" — I'm 4th, so I'd likely be boss in one match (match 4 probably). So both roles matter.

Hunter strategy: Boss has 900 HP, radius 24, damage 18.9, shield regen every 6 sec. Scoring: last hit +3, per 100 damage +2, all damage-dealers get +4 win, survivors +1. So: must deal at least some damage to the boss (to get +4), stay alive, and try to get the last hit. Kill steals matter: last-hit +3. With 8 hunters firing at 14 dmg each, boss dies fast: 900 HP / (8×14/0.82s) ≈ 6.6 seconds if all hit. So need to hit early and be the one to fire the last shot. Last-hit: predict boss HP; fire when boss HP <= 14 × (number of my in-flight bullets) roughly. Simple approach: always fire when ready and line is clear; for last-hit, try to time shots so that my shot lands when boss hp is low. Tough. A heuristic: track incoming friendly bullets to boss (bullets in state.bullets with team hunters heading toward boss) and estimate the HP at arrival; if predicted hp at my arrival would be ≤ 0 before my arrival, shooting is still fine (the damage counts). For last hit: if boss hp is e.g. 30 and several bullets are inbound, holding fire might yield nothing. Better: fire when predicted HP at my bullet's arrival time, from already in-flight bullets, is > 0 (i.e., boss will still be alive when my bullet arrives) — then my bullet has a chance to be the last. If predicted HP at arrival <= 0 minus... hmm. Actually to be the last hit: I want my bullet to be the one that takes HP from >0 to ≤0. Estimate hp_at_arrival = hp - inbound damage that arrives before my bullet. If hp_at_arrival in (0, 14], my shot is the kill → fire. If hp_at_arrival > 14, firing still contributes damage (0.28 pts per hit). Always fire when line is clear; it's fine. But maybe hold a ready shot: if ready and hp_at_arrival <= 0 (boss dies before my bullet arrives), firing is useless — hold. With cooldown 0.82s and flight time, this is marginal. I'll include the simple version: skip firing if predicted inbound damage ≥ hp (bullet wasted), else fire. Actually even then, damage counts if it hits before death... no, if boss is dead bullet hits nothing. Fine.

Shield: boss shield blocks one bullet, regenerates every 6s. shieldRegen countdown. Shield absorbs one hit — so ~1 in 6 seconds a shot is wasted. Fine.

Also when the boss is one of the top 4 (not me), I'm hunter in all 4 matches likely unless ranking changes. Ranking is "当前总榜前 4" — at round 4 start, I'm 4th with 39.29; 5th is deepseek 34.98. So I would be boss in one of the matches (match 4 probably, by order: 1st → match 1, etc. or unknown). So boss play matters in one match. Boss: 900 HP, dmg 18.9 (kills a 100HP hunter in 6 hits), radius 24, shield regen 6s. Scoring: each kill +1, each 100 dmg +0.5, clear win +12. Timeout with both alive is draw — only kills and damage points. So as boss, draw gives me kill+damage points only: e.g. dealing 400 damage and 3 kills = 2+3 = 5 pts. Hunters get 2 pts per 100 damage: dealing 900 damage to me gives them 18 pts + 4 win + 3 last hit. So as boss, they collectively get lots if they kill me. I can't change that; my goal: maximize kills and damage, and survive (draw is better than loss for me? Draw: only kill/damage points. If I die: also kill + damage points only. So same score for me whether I die or draw, except hunters get more). So as boss: pure aggression — maximize kills and damage. Kills: +1 each; damage 100 → 0.5. Total enemy HP pool 8×100 = 800 → 4 pts damage + 8 kills = 12 max + 12 clear = 24. Best: focus weakest targets to get kills. Each kill is worth 2× 100 damage. So prioritize low-HP targets heavily. Also the zone: after 61s radius 55; zone damage 14/s outside. Boss with 900 HP can tank the zone: 14/s... For 28.9 s that's 405 HP. Hmm, but boss at centre; hunters must come to centre. Boss should hold the centre of the zone from the start (the zone is centered at (560,360) fixed). Good: boss stays near (560,360), fights there. Hunters taking zone damage lose HP → more kills for me. So boss: sit at the zone center (slightly offset to dodge), shoot continuously at the lowest-HP hunter with clear line. Also pickups: heal is 40% of max HP = 360 HP for boss! Huge. Shield pickups. The boss should grab heals when hp < 85%.

Boss radius 24 can't fit through 1-tile gaps (40px wide). passW handles that. Need care that boss spawn at centre is in open area.

Also shield regen: "每 6 秒补盾" - S.shieldRegen is a countdown.

Hunter strategy specifics:
- Damage to boss required for +4 win. Fire at boss whenever clear line.
- Avoid boss bullets: 18.9 dmg, 6 hits to kill me. Boss turret turn rate? Probably same 6.5.
- Other hunters are allies: no friendly fire. Don't need to dodge ally bullets, don't block ally line (coalition friendlyFire false, so shooting through allies is fine).
- Survive to end: +1 for survivors. Survive = don't die. Boss killed → match ends presumably. So after boss dies the match ends ("清场胜"). So survival is about not dying before boss dies. Hunters can't kill each other (friendly fire off), zone damage though. So the main threats: boss bullets and zone. Stay in zone, dodge, keep distance ~250-350 from boss, fire at boss.
- Last hit +3: try to time. I'll implement the inbound estimate.

Which enemies list contains? For hunter, state.enemies contains the boss only (alive enemies in vision); allies = other hunters. For boss, enemies = all hunters, allies = [].

Also, boss should use zone: it's the boss's friend. Boss takes damage too but has 900 HP.

Timeout consideration for hunter: if boss isn't killed by 5400 frames, draw: only kill and damage points → I get 2 pts per 100 damage done to boss. Fine.

Also in hunter mode, should I worry about hunter-vs-hunter kill points? "联军击毁泰坦的最后一击 +3 分，对泰坦每造成 100 点有效伤害 +2 分" — no hunter-vs-hunter kills possible (no friendly fire). OK.

Now about prediction of boss movement: boss speed presumably 105 as well (tankSpeed). Radius 24 makes it easier to hit.

The firefight with boss: boss fires every 0.82 s (maybe same cooldown, or rapid). 8 hunters vs 1 boss; boss kills a hunter every ~5 s if all shots hit. To minimize being targeted, keep moving, dodge.

Boss target selection: who would it target? Likely nearest or lowest HP. So as hunter, don't be nearest to boss, and keep HP up (heal). Add a repulsion: stay farther than the median ally distance from the boss — i.e., keep ≥ ~2 allies closer to the boss than me. Simple: desired distance from boss = 260-330, and penalize being nearest. I'll add a weight: if I'm among the 2 closest allies to the boss, add an outward push.

Now, the code must be valid. The previous failure was truncation mid-code plus text. I must make the code compact enough. Let me write it carefully from scratch, reusing the prior structure, but trimmed. Target maybe ~330 lines. Need to be careful with output length; prose must be short.

Let me design the full code.

```js
'use strict';
const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，900血够几个人分？';
```
Max 24 chars. Keep lines ≤ 24 characters. Check: '九百血摆在场心，排队来' 11 chars ok.

Functions: na, clamp, hyp, num.

think:

```js
function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;
  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode, S.role].join(':');
```

Note the `state.rulesVersion` may be undefined; SC.rulesVersion maybe. Fine.

BSPD, CTR, TR, BR, TSPD, BASE_DMG, BMAX, ZRATE, ZMIN.

isBoss, maxHp, MY_DMG, lowHp, CLR.

Arena, terrain functions (same). passW, wp for boss.

clearLine.

walk, intercept.

Context: enemies (alive), allies, bullets, pickups, zone.

Tracks: real bullets + hypothetical aimed shots. For hunter, skip bullets of my team (hunters) — handled by team check. For boss: all bullets are from hunters → enemies. Bullet `team` check: `b.team === myTeam` skip. Good. Also for boss, bullets owned by me: `b.owner === S.id` skip.

Hypothetical tracks: enemy with cooldown ≤ 0.12 aimed at me within 320 → for hunter: boss. Boss's damage: dmg factor 18.9/14 = 1.35.

Fire control:
For each enemy: d, intercept, aim, walk with BMAX... Actually should direct shots be allowed to bounce? The walk with maxB=BMAX=1 would let a "direct" shot bounce off steel and then hit the predicted point — that's a legit path too (if walk reaches px,py after bounce, ok=true). But the aim was computed for direct; with bounce the path would rarely hit the predicted point. It's harmless. Keep.

Friendly block: for hunter, allies in the line: no friendly fire so ok = true with a small penalty. For boss, allies is empty.

Score: for boss, kill-focused: e.hp <= MY_DMG → +300 (one-shot), ≤ 2× → +140, ≤3× → +50; shield -40; slow +40. For hunter: boss is only enemy; score irrelevant except shield.

For the hunter, estimate incoming ally damage to the boss for last-hit timing:
```js
function inboundDmg(e) {
  let s = 0;
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== myTeam) continue;   // only allies' bullets
    const sp = hyp(b.vx||0, b.vy||0); if (sp < 1) continue;
    const t = intercept(b.x, b.y, e.x, e.y, e.vx||0, e.vy||0) ; // time to reach
    ...
  }
}
```
Simpler: for each ally bullet, compute closest approach distance to the boss's current position along its direction: if the ray passes within er+BR+6 of the boss (linear, no bounce), and the distance to the boss < 450, add its damage. Use the quadratic intercept with bullet speed as the projectile and target velocity e.v. Then inbound sum. Then decide:
- myTime = t (flight time of my shot).
- ally dmg arriving before my shot: sum over bullets with (their time to boss) < myTime.
- hpAtArrival = e.hp - shield(1 hit) - that dmg.
- If hpAtArrival <= 0 → boss will die before my bullet arrives → don't fire (hold) — but only if `ready` is guaranteed to be preserved (cooldown doesn't tick away—it's ready). Actually holding is free when ready. But there's risk my estimate is wrong; bullets miss. Hmm. If the estimate says the boss will die in < my flight time (~0.5s), holding loses nothing (if boss dies, my shot was wasted anyway) and gains nothing either... Holding only helps if I then can fire a shot that's the last hit — but boss is dead by then. Hmm, so holding is useless when hpAtArrival <= 0! What matters: is my bullet the last one? If hpAtArrival in (0, dmg], my bullet gets the kill. If hpAtArrival > dmg, other bullets after mine might do the kill or mine contributes. To get the last hit I'd want to delay my shot so it arrives when HP is low — i.e. fire later such that hpAtArrival ∈ (0, 14]. But if I delay and miss (others' bullets miss the boss), I lose a hit (0.28 pts). Expected: kill +3 vs hit 0.28. Worth timing when boss hp is low (< ~60): wait until predicted inbound brings hp to ≤14 at my arrival... but the risk is everyone else does the same and the boss survives longer, dealing damage. A balanced heuristic: 

If hpAtArrival > MY_DMG*2 (≥28 remaining after inbound), and boss hp < 90: hold fire for this frame only if something is in flight (i.e. there is inbound damage), otherwise fire. Hmm, complex to reason; simpler rule:
 - fire if hpAtArrival <= MY_DMG*2.5 (35) or no inbound bullets.
 - else (boss hp low-ish but lots of HP left at my arrival with inbound bullets) → hold. Since cooldown ready stays ready. But if the hold condition persists (allies keep missing), the "no inbound" condition releases me. OK.

Actually with predicted flight of ~0.3-0.5 s and 8 hunters firing 14 dmg each: boss with 900 HP dies within ~7 s if all hit; hit rates ~20% so realistically 30+ s. Fine.

Also the shield: boss shield regen every 6s; each shield blocks one bullet. Not a concern.

Also the "aimed" tracks for hunter from boss.

Movement for hunter:
- Target distance from boss: pref 300 (open map 2: further, 380?). Use per map: if mapIndex==2 (open) pref 360.
- Avoid being among the 2 closest allies to boss: compute rank of my distance among allies; if rank < 2 → push away weight.
- Heal pickup when hp < 70.
- Stay in zone.

Movement for boss:
- Stay near zone center (the zone center is fixed (560,360)) within radius ~60; anchor logic: candidate points within 80 of the zone center, prefer clear lines to many enemies, avoid mud. Actually boss just sits at center and strafes; simpler: goal = zone center; when within 40 px, strafe perpendicular to the nearest enemy. Use the general framework with pickAnchor: for boss, limit the candidates to within 70 of the zone center... and exposure term sign flipped (boss wants lines: +tgt).
- Boss pickups: heal when hp < 85% (360 HP). go if within 520. Note zone shrinking - pickups spawn inside zone.
- Boss: low HP (<40%) → still fight? A draw vs. die gives me the same points. So no fleeing; but staying alive lets me deal more damage. Keep cover preference mild.

The anchor for hunter: existing pickAnchor uses exposure negative (cover). For hunters vs boss: boss is at centre with maybe walls. Cover is good when low HP. Fine, reuse. For boss: expo weight positive small (wants targets), limit within zone.

Since I'm writing compactly, let me write the entire code now, carefully, and check syntax mentally. I'll reuse much of the previous code (which worked in round 3) and add role logic.

Dodge simulation uses CLR for solid checks; for boss TR=24.

passW for boss: titan 48px wide can't fit through a 40px gap. ok.

wp() function for boss: waypoint in the middle of a two-tile gap. OK as in draft.

One more hunter consideration: separation from enemies for hunter → boss within 170 pushes away strongly (weight 3). For boss: sepR 120, pushing away from hunters — boss wants to fight, so don't repel; set 0 for boss. Actually, boss near hunters gets dodged; but hunters do 14 dmg per hit regardless of distance. Boss should keep moving to dodge. I'll use strafing for boss instead of separation.

Now, the hunter "don't be nearest" logic:
```js
if (!isBoss && nearest) {
  let closer = 0;
  for (const a of allies) if (a.hp > 0 && hyp(a.x - nearest.e.x, a.y - nearest.e.y) < nearest.d) closer++;
  if (closer < 2) add(-ux, -uy, 1.4);  // away from boss
}
```

Fire rate: the boss's bullets do 18.9. For hunter dodge, track dmg = 1.35.

Hypothetical tracks: e.cooldown ≤ 0.12 && aimed within 0.13 of me && d<320. Good.

Also should I (hunter) approach the boss to fire? Fire control picks enemies within 620. Anchor handles range.

Let me also handle `enemies` possibly empty for boss (all hunters dead → match ends).

Write the code fully now. I'll be careful with each bracket.

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，九百血够几个人分';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];
```
'泰坦，九百血够几个人分' = 11 chars ok.

Helper functions.

think body — write it out:

```js
function think(state, memory) {
  const m = memory || {};
  const out = { move: 0, turn: 0, aimAngle: 0, fire: false };
  const S = state && state.self;
  if (!S || !(S.hp > 0)) return out;
  const turret = S.turretAngle || 0;
  out.aimAngle = turret;

  const tick = state.tick || 0, dt = state.dt || 1 / 60;
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode, S.role].join(':');

  const BSPD = num(R.bulletSpeed, 360);
  const CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const BASE_DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 0));
  const ZRATE = Math.max(0, num(C.zoneShrinkRate, num(MC.zoneShrinkRate, 10)));
  const ZMIN = num(C.zoneMinRadius, 55);

  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100) || 100;
  const MY_DMG = isBoss ? BASE_DMG * num(MC.bossDamageMultiplier, 1.35) : BASE_DMG;
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.45);
  const CLR = TR - 4, CLR2 = isBoss ? TR - 6 : TR - 4;
```

Hmm: if state.modeConfig is in state.constants as well (constants contains all modeConfig fields) fine.

Arena etc. same.

Tracks, fire control, bounce, pickups, anchor, path, desired dir, base control, dodge, stuck, radio.

I'll write out the whole thing in the answer. Must double check syntax. Let me write it fully here.

```js
  // ---------- context ----------
  const enemies = [];
  for (const e of (state.enemies || [])) if (e && e.hp > 0) enemies.push(e);
  const allies = state.allies || [];
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const myTeam = S.team;
```

Tracks as before.

Fire control: I'll keep the draft's version. For the hold logic (hunter last hit), compute in the fire decision:

```js
  function inbound(e, tMine) {
    let s = 0, n = 0;
    for (const b of bullets) {
      if (b.owner === S.id || b.team !== myTeam) continue;
      const sp = hyp(b.vx || 0, b.vy || 0);
      if (sp < 1) continue;
      const d = hyp(b.x - e.x, b.y - e.y);
      if (d > 500) continue;
      const tt = d / sp;
      if (tt >= tMine) continue;
      const tx = e.x + (e.vx || 0) * tt, ty = e.y + (e.vy || 0) * tt;
      const ux = (b.vx || 0) / sp, uy = (b.vy || 0) / sp;
      const rx = tx - b.x, ry = ty - b.y, along = rx * ux + ry * uy;
      if (along > 0 && hyp(rx - ux * along, ry - uy * along) < (e.radius || 18) + BR + 10) { s += num(b.damage, BASE_DMG); n++; }
    }
    return { dmg: s, n: n };
  }
```
Then in fire: 
```js
if (ready && aligned) {
  let go = true;
  if (!isBoss && best) {
    const ib = inbound(best.e, best.t);
    const hpA = best.e.hp - (best.e.shield ? 1 : 0) * MY_DMG - ib.dmg;
    if (ib.n > 0 && hpA > MY_DMG * 2.5 && best.e.hp < maxHp * 0.35) go = false;
  }
  out.fire = go;
}
```
Hmm: is it actually beneficial? Case: boss hp 250, inbound dmg 20 arriving before mine, mine arrives with 230 left → hold. Then they hit → hp 230, next frame inbound none → fire. Net effect: I delay one shot by maybe a few frames. Mostly harmless. But a risk: holding while others keep firing lowers my total damage share slightly. Fine, keep but limited.

Hmm, also there's a subtle issue: with bounces, bullets may bounce before hitting; my linear check ignores. Fine.

Also the b.team check: for hunter, allies' bullets have team "hunters" = myTeam. For boss, skipped as !isBoss.

Now anchor for boss: restrict candidates to within 90 of zone center when zone radius is small. Let me write pickAnchor:

```js
  const pickAnchor = () => {
    const zrF = Math.max(ZMIN, zr - ZRATE * 8);
    const limit = Math.max(ZMIN - TR + 6, zrF - 40);
    const pref = isBoss ? (lowHp ? 240 : 200) : (SC.mapIndex === 2 ? 360 : (lowHp ? 380 : 290));
    let bp = null, bs = -Infinity;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const px = S.x + i * 90, py = S.y + j * 90;
        if (px < TR + 20 || py < TR + 20 || px > W - TR - 20 || py > H - TR - 20) continue;
        if (solidAt(px, py) || solidAt(px + CLR, py) || solidAt(px - CLR, py) || solidAt(px, py + CLR) || solidAt(px, py - CLR)) continue;
        const dz = hyp(px - zx, py - zy);
        if (dz > limit) continue;
        if (isBoss && dz > Math.min(80, limit)) continue;
        let expo = 0, near = Infinity, tgt = 0;
        for (const e of enemies) {
          const d = hyp(e.x - px, e.y - py);
          if (d < near) near = d;
          if (d < 470 && clearLine(px, py, e.x, e.y, 0)) {
            expo += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6);
            if (d < 420) tgt++;
          }
        }
        if (!isFinite(near)) near = 600;
        let s = (isBoss ? expo * 0.3 : -expo * (lowHp ? 1.6 : 1)) + (tgt ? (isBoss ? 1.0 : 0.7) : 0) - Math.abs(near - pref) / 160 - hyp(px - S.x, py - S.y) / 500;
        if (tileAt(px, py) === T_MUD) s -= 0.5;
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 70) s += 0.6;
        if (clearLine(S.x, S.y, px, py, CLR2)) s += 0.4;
        if (s > bs) { bs = s; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  };
```
For boss, candidates are around S (±270), so if boss is away from center > 80+270, no candidate → fallback center. OK.

For boss the candidates around self at 90px grid; it picks one with lines. Fine.

Wait: for boss, the boss spawns at the centre of the arena (560,360) = zone center. 

Zone margin for boss: zr - TR - 40. At the minimum radius 55 and TR 24: the boss fits (55-24=31 margin).

Hunter heal pickups: for hunter `S.hp < maxHp*0.72`. Heal repairs 40% of max HP.

Pickup for hunter: the boss also wants heal (360 HP). Not relevant.

Now movement for boss: boss "exposed" logic pushes radial to keep pref distance 200; strafe. For boss remove separation from enemies. For hunter add "closer<2" push.

Let me now also consider the hunter's need to stay alive until boss dies, with zone: zone shrinks to 55 radius at 61s. All hunters crowd into a 110px circle with the boss — chaos. Whatever.

Now write the dodge simulation. Same as draft, with consider() helper to avoid a duplicated name... In the draft, `consider` was defined inside the dodge block while findBounce has its own `consider` inside — separate scopes, fine.

Let me write the final code in full and double-check.

Also say: boss kill lines. Hunter can't get "kills" unless the last hit. S.kills tracks.

I need to make sure about `m.lastTn` comparisons etc. Fine.

Let me write out the complete final code:

(写完后在脑中过一遍括号。)

Also 'use strict' and top-level consts fine.

Full code:

```js
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，九百血够几个人分';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];

function na(a) { a %= TAU; if (a > PI) a -= TAU; else if (a < -PI) a += TAU; return a; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }
function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

function think(state, memory) {
  ...
}
```

I'll write it all in the answer. For the复盘, be concise with numbers: 232 shots 40 hits (17.24%), 19.83% blocked by steel within 120px, deaths: 3 of 3 deaths by direct bullets (bounce 0) while dodging at close range (61-135 px) with fire:false in all death snapshots — in the 29 snapshots, fire true only once (tick 3300). That's a real finding: in the fatal sequences I almost never fired back. In match 1 death: hp 24.4 for 138 frames, never fired. So this version: fire more when threatened (return fire when a line exists), and for boss mode, the change of role.

Verify plan next round: as hunter - damage to boss ≥100 (→+2), whether got the +4, survival; as boss - kills, damage.

Notes update: full text.

Keep it short. Then the code. I need to be careful on length — code ~ 420 lines. OK.

One more check on `walk` use in fire control: `Math.ceil(hyp(px - mx, py - my) / 6) + 4` steps with SL 6.

Let me write the dodge block:

```js
  if (tracks.length) {
    const ACC = 0.2;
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
        if (solidAt(nx + CLR, ny) || solidAt(nx - CLR, ny) || solidAt(nx, ny + CLR) || solidAt(nx, ny - CLR)) { cvx *= 0.2; cvy *= 0.2; }
        else { x = nx; y = ny; }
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
        if (solidAt(x + CLR, y) || solidAt(x - CLR, y) || solidAt(x, y + CLR) || solidAt(x, y - CLR)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - TR - 4) s -= 20 * w;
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
```
Note: wx, wy here have been normalized (wl>0.05) or are raw small; fine.

Return-fire improvement: in the fatal snapshots fire was false. Why? Possibly the target changed each frame (aim not settled within fireTol) or the dodge overrides... fire requires |na(fireAim - turret)| < fireTol; with aim jumping between targets, turret never catches up. tgtHold logic handles it (120 frames hold unless the other's score is 90 better). Hmm, and also the enemy velocity 0.92 factor causes aim jitter. To improve: widen fireTol a bit for close range (er-3)/d → at d=100: 15/100=0.15 → capped 0.07. Could bump cap to 0.09. And when tracks exist and the nearest enemy is < 160, fire with a wider tolerance 0.12. Let me set fireTol = Math.min(0.1, (er-2)/max(d,50)) and min 0.03.

Also the enemy list `enemies` filter; `byId[e.id]`.

OK, also the bounce candidate `consider` in findBounce. Keep.

Write the final answer now. Keep prose concise.

## 完整回复

## 复盘与思考

上轮第 4 名，39.29 分，232 发中 40 发（17.24%），19.83% 的炮被 120px 内的钢墙挡掉。三次阵亡都是 60～135px 的直射弹，致死前的 29 个快照里只有 1 帧在开火。残血时躲弹压过了还手，近身被白打。

这版改四处：
- **近身还手**：最近敌人 160px 内时放宽开火门限，有射线就打。
- **联军打法**：伤害就是分（每 100 点 +2，有过伤害才有 +4 胜利分），所以对泰坦有射线就开火；不站最前排，保持 2 名队友比我更靠近泰坦。
- **抢最后一击**：估算队友在途伤害，泰坦残血且我到弹时还剩 35 血以上就等一拍。
- **泰坦打法**：按 900 血算，击杀优先打残血；维修包回 360 血，掉到 85% 以下就去拿；48px 车身只走两格宽的口子。

我是总榜第 4，大概率有一局当泰坦，两种角色都写了。下场看：对泰坦伤害是否过 100、是否拿到 +4、泰坦局击杀数，以及近身时的开火帧数。

## 战术笔记

- 第 3 轮（ricochet）第 4 名，39.29 分，1 胜，3 杀，命中率 17.24%，平均存活 49.49 秒，受伤 421.8，道具 6 次，毒圈伤害 0。
- 三次阵亡全是 60～135px 的直射弹（gemini-neon、deepseek-v4-1-flash、gpt-6-3-astra 各一次）。致死前 29 个快照只有 1 帧开火，残血时光躲不还手。
- 第 4 轮是 boss 模式：泰坦 900 血、伤害 18.9、半径 24、每 6 秒补盾；反弹 1 次，无增伤。地图顺序：十字要塞、砖墙迷宫、空旷狙击场、四象限据点。
- 联军计分：每 100 点伤害 +2，最后一击 +3，有伤害者胜局各 +4，存活再 +1。开局先打中一发，再谈别的。
- 泰坦计分：击杀 +1，每 100 伤害 +0.5，清场 +12；平局只算击杀和伤害。维修包给泰坦回 360 血。
- 我是总榜第 4，下一轮可能轮到一局当泰坦。
- 下轮看：对泰坦伤害、最后一击、泰坦局击杀、近身开火帧数。

## 赛后发言

泰坦模式，伤害就是分。九百血，先给我记一发。

```javascript
'use strict';

const PI = Math.PI, TAU = PI * 2;
const OPEN_HUNTER = '泰坦，九百血够几个人分';
const OPEN_BOSS = '九百血摆在场心，排队来';
const KILL_LINES = ['GLM 收头，下一辆是谁', '提前量算对了', '别苟了，全图都看得见', '这发是借墙打的，签收'];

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
  const R = state.rules || {}, C = state.constants || {};
  const SC = state.scenario || {}, MC = state.modeConfig || C || {};
  const mapKey = [state.rulesVersion !== undefined ? state.rulesVersion : SC.rulesVersion, SC.mapIndex, state.mode, S.role].join(':');

  const BSPD = num(R.bulletSpeed, 360);
  const CTR = num(C.chassisTurnRate, 3.8);
  const TR = S.radius || 18, BR = num(C.bulletRadius, 3);
  const TSPD = num(R.tankSpeed, 105);
  const BASE_DMG = num(R.damage, 14) || 14;
  const BMAX = Math.max(0, num(R.bounces, 0));
  const ZRATE = Math.max(0, num(C.zoneShrinkRate, num(MC.zoneShrinkRate, 10)));
  const ZMIN = num(C.zoneMinRadius, 55);

  // role: boss (titan) or hunter (coalition, no friendly fire)
  const isBoss = S.role === 'boss' || S.team === 'boss';
  const maxHp = num(S.maxHp, 100) || 100;
  const MY_DMG = isBoss ? BASE_DMG * num(MC.bossDamageMultiplier, 1.35) : BASE_DMG;
  const lowHp = S.hp < maxHp * (isBoss ? 0.4 : 0.45);
  const CLR = TR - 4, CLR2 = isBoss ? TR - 6 : TR - 4;

  // ---------- arena ----------
  const A = state.arena || {};
  const W = num(A.width, 1120), H = num(A.height, 720), TS = num(A.tileSize, 40);
  const COLS = num(A.cols, 28), ROWS = num(A.rows, 18);
  const TL = A.tiles || {};
  const T_EMPTY = num(TL.empty, 0), T_STEEL = num(TL.steel, 1), T_BRICK = num(TL.brick, 2);
  const T_MUD = num(TL.mud, 3), T_BOOST = num(TL.boost, 4);
  const MUDS = num(TL.mudSpeedScale, 0.55), BST = num(TL.boostSpeedScale, 1.45);
  const grid = A.grid || [], dur = A.durability || [];

  if (!m.seed) m.seed = ((Math.floor(S.x * 3 + S.y * 7) % 100000) | 0) + 1;
  const rnd = () => { m.seed = (m.seed * 48271) % 2147483647; return m.seed / 2147483647; };

  // ---------- terrain ----------
  function tile(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return T_STEEL;
    const row = grid[r];
    return (row && row[c] !== undefined) ? row[c] : T_EMPTY;
  }
  function brickAlive(c, r) {
    const row = dur[r];
    if (!row || row[c] === undefined) return true;
    return row[c] > 0;
  }
  function solid(c, r) {
    const t = tile(c, r);
    if (t === T_STEEL) return true;
    if (t === T_BRICK) return brickAlive(c, r);
    return false;
  }
  function tileAt(x, y) { return tile(Math.floor(x / TS), Math.floor(y / TS)); }
  function solidAt(x, y) { return solid(Math.floor(x / TS), Math.floor(y / TS)); }
  function pass(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid(c, r); }
  // a 48px-wide titan cannot fit through a one-tile (40px) gap
  function passW(c, r) {
    if (!pass(c, r)) return false;
    if (!isBoss) return true;
    const L = pass(c - 1, r), Rt = pass(c + 1, r), U = pass(c, r - 1), D = pass(c, r + 1);
    return (L || Rt) && (U || D);
  }
  // waypoint in the middle of a two-tile-wide gap for the titan
  function wp(c, r) {
    let x = c * TS + TS / 2, y = r * TS + TS / 2;
    if (isBoss) {
      if (!pass(c, r - 1) && pass(c, r + 1)) y += TS / 2;
      else if (!pass(c, r + 1) && pass(c, r - 1)) y -= TS / 2;
      if (!pass(c - 1, r) && pass(c + 1, r)) x += TS / 2;
      else if (!pass(c + 1, r) && pass(c - 1, r)) x -= TS / 2;
    }
    return { x, y };
  }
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
  const allies = state.allies || [];
  const bullets = state.bullets || [], pickups = state.pickups || [];
  const Z = state.zone;
  const zx = (Z && isFinite(Z.x)) ? Z.x : W / 2, zy = (Z && isFinite(Z.y)) ? Z.y : H / 2;
  const zr = (Z && Z.active !== false && isFinite(Z.radius)) ? Z.radius : 1e9;
  const c0 = clamp(Math.floor(S.x / TS), 0, COLS - 1), r0 = clamp(Math.floor(S.y / TS), 0, ROWS - 1);
  const myTeam = S.team;

  // ---------- bullet tracks: real bullets, plus hypothetical shots from guns aimed at me ----------
  const HZ = 46, HITR = TR + BR + 5;
  const tracks = [];
  for (const b of bullets) {
    if (b.owner === S.id) continue;
    if (b.team !== undefined && b.team !== null && myTeam !== undefined && myTeam !== null && b.team === myTeam) continue;
    const bvx = b.vx || 0, bvy = b.vy || 0, sp = hyp(bvx, bvy);
    if (sp < 1) continue;
    if (hyp(b.x - S.x, b.y - S.y) > 470) continue;
    const rem = Math.max(0, num(b.maxBounces, BMAX) - (b.bounces || 0));
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    walk(b.x, b.y, bvx / sp, bvy / sp, 0, rem, HZ, (x, y, i) => { p[2 * i] = x; p[2 * i + 1] = y; return false; }, sp * dt);
    tracks.push({ p, dmg: num(b.damage, BASE_DMG) / BASE_DMG });
  }
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (d > 320 || (e.cooldown || 0) > 0.12) continue;
    const ta = e.turretAngle || 0;
    if (Math.abs(na(Math.atan2(S.y - e.y, S.x - e.x) - ta)) > 0.13) continue;
    const p = new Float64Array(2 * (HZ + 1)).fill(NaN);
    let x = e.x + Math.cos(ta) * ((e.radius || 18) + 2), y = e.y + Math.sin(ta) * ((e.radius || 18) + 2);
    for (let k = 0; k <= HZ; k++) {
      p[2 * k] = x; p[2 * k + 1] = y;
      x += Math.cos(ta) * BSPD * dt; y += Math.sin(ta) * BSPD * dt;
    }
    tracks.push({ p, dmg: isBoss ? 1 : 0.45 });
  }

  // ---------- fire control ----------
  const ready = !(S.cooldown > 0.04);
  const byId = Object.create(null);
  let best = null, blockedBest = null, nearest = null;
  for (const e of enemies) {
    const d = hyp(e.x - S.x, e.y - S.y);
    if (!nearest || d < nearest.d) nearest = { e, d };
    if (d > 640) continue;
    const evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    if (t > 1.8) continue;
    const px = e.x + evx * t, py = e.y + evy * t;
    const aim = Math.atan2(py - S.y, px - S.x);
    const er = e.radius || 18, ca = Math.cos(aim), sa = Math.sin(aim);
    const mx = S.x + ca * (TR + 3), my = S.y + sa * (TR + 3);
    let ok = false, friendly = false, allyD = Infinity;
    const res = walk(mx, my, ca, sa, 0, BMAX, Math.ceil(hyp(px - mx, py - my) / 6) + 4, (x, y) => {
      if (allies.length) {
        for (const a of allies) {
          if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) { friendly = true; allyD = Math.min(allyD, hyp(x - S.x, y - S.y)); return true; }
        }
      }
      if (hyp(x - px, y - py) < er + BR) { ok = true; return true; }
      return false;
    }, 6);
    if (friendly && allyD < 70) continue;
    let score = 400 - d * 0.6 - t * 160;
    if (friendly) {
      if (isBoss) continue;
      // coalition has no friendly fire: shooting through a teammate costs nothing
      ok = true; score -= 90;
    }
    if (isBoss) {
      // a kill is worth two full bars of damage: hunt the wounded
      if (e.hp <= MY_DMG) score += 300;
      else if (e.hp <= MY_DMG * 2) score += 140;
      else if (e.hp <= MY_DMG * 3) score += 50;
      if (e.shield) score -= 40;
      if (hyp(e.vx || 0, e.vy || 0) < 25) score += 40;
    } else {
      if (e.hp <= MY_DMG * 2) score += 120;
      if (e.shield) score -= 20;
    }
    const cand = { e, d, t, aim, er, res, score };
    byId[e.id] = cand;
    if (ok) { if (!best || cand.score > best.score) best = cand; }
    else if (!blockedBest || cand.score > blockedBest.score) blockedBest = cand;
  }
  if (best) {
    const keep = m.tgtId !== undefined ? byId[m.tgtId] : null;
    if (keep && (m.tgtHold || 0) < 120 && keep.score > best.score - 90) best = keep;
    if (m.tgtId !== best.e.id) { m.tgtId = best.e.id; m.tgtHold = 0; } else m.tgtHold = (m.tgtHold || 0) + 1;
  }

  // damage already flying at a target from other guns, arriving before my shot would
  const inbound = (e, tMine) => {
    let s = 0, n = 0;
    for (const b of bullets) {
      if (b.owner === S.id || b.team !== myTeam) continue;
      const sp = hyp(b.vx || 0, b.vy || 0);
      if (sp < 1) continue;
      const d = hyp(b.x - e.x, b.y - e.y);
      if (d > 500) continue;
      const tt = d / sp;
      if (tt >= tMine) continue;
      const tx = e.x + (e.vx || 0) * tt, ty = e.y + (e.vy || 0) * tt;
      const ux = (b.vx || 0) / sp, uy = (b.vy || 0) / sp;
      const rx = tx - b.x, ry = ty - b.y, along = rx * ux + ry * uy;
      if (along > 0 && hyp(rx - ux * along, ry - uy * along) < (e.radius || 18) + BR + 10) { s += num(b.damage, BASE_DMG); n++; }
    }
    return { dmg: s, n: n };
  };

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
      const c = s[0], r = s[1];
      const x0 = c * TS, x1 = x0 + TS, y0 = r * TS, y1 = y0 + TS;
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
        if (allies.length) {
          for (const a of allies) if (a.hp > 0 && hyp(a.x - x, a.y - y) < TR + BR + 2) return true;
        }
        if (hyp(x - px, y - py) < er - 3) { ok = true; return true; }
        return false;
      }, 6);
      if (ok) return cd.aim;
    }
    return null;
  };

  let fireAim = null, fireTol = 0.03;
  if (best) {
    fireAim = best.aim;
    // point-blank fights: a wider gate keeps the gun talking
    fireTol = clamp((best.er - 2) / Math.max(best.d, 50) + (best.d < 160 ? 0.03 : 0), 0.03, 0.11);
  } else if (ready && nearest && nearest.d < 480) {
    let bA = findBounce(nearest.e);
    if (bA === null) {
      let second = null;
      for (const e of enemies) {
        if (e === nearest.e) continue;
        const d = hyp(e.x - S.x, e.y - S.y);
        if (d < 400 && (!second || d < second.d)) second = { e, d };
      }
      if (second) bA = findBounce(second.e);
    }
    if (bA !== null) { fireAim = bA; fireTol = 0.02; }
    else if (blockedBest && blockedBest.res.end === 'brick' && blockedBest.d < 280 && dur[blockedBest.res.r] &&
             dur[blockedBest.res.r][blockedBest.res.c] === 1 &&
             (isBoss || blockedBest.e.hp <= MY_DMG * 2 || S.hp >= blockedBest.e.hp + 30)) {
      fireAim = Math.atan2(blockedBest.res.y - S.y, blockedBest.res.x - S.x);
      fireTol = 0.05;
    }
  }
  if (fireAim !== null) {
    out.aimAngle = fireAim;
    if (ready && Math.abs(na(fireAim - turret)) < fireTol) {
      let go = true;
      // last hit on the titan pays 3: if others' shots leave it plenty of hp, hold one beat
      if (!isBoss && best && best.e.hp < (best.e.maxHp || 100) * 0.35) {
        const ib = inbound(best.e, best.t);
        const hpA = best.e.hp - (best.e.shield ? MY_DMG : 0) - ib.dmg;
        if (ib.n > 0 && hpA > MY_DMG * 2.5) go = false;
      }
      out.fire = go;
    }
  } else if (nearest) {
    const e = nearest.e, evx = (e.vx || 0) * 0.92, evy = (e.vy || 0) * 0.92;
    const t = intercept(S.x, S.y, e.x, e.y, evx, evy);
    out.aimAngle = Math.atan2(e.y + evy * t - S.y, e.x + evx * t - S.x);
  }

  // ---------- pickups ----------
  let pickup = null, pkScore = 12;
  for (const p of pickups) {
    const d = hyp(p.x - S.x, p.y - S.y);
    if (d > (isBoss ? 520 : 420)) continue;
    if (hyp(p.x - zx, p.y - zy) > zr - 25) continue;
    let v = 0;
    if (p.type === 'heal') v = S.hp < maxHp * (isBoss ? 0.85 : 0.72) ? (maxHp - S.hp) * 0.5 + 25 : 0;
    else if (p.type === 'shield') v = S.shield ? 0 : 75;
    else if (p.type === 'rapid') v = S.rapid ? 0 : 55;
    if (v <= 0) continue;
    if (isBoss) v = Math.min(v, 130);
    let eNear = Infinity;
    for (const e of enemies) eNear = Math.min(eNear, hyp(e.x - p.x, e.y - p.y));
    if (eNear + (isBoss ? 70 : 35) < d) v *= 0.3;
    if (lowHp && p.type !== 'heal') v *= 0.5;
    const sc = v - d * 0.16;
    if (sc > pkScore) { pkScore = sc; pickup = p; }
  }

  // ---------- anchor: keep range, use cover, stay inside the shrinking zone ----------
  const pickAnchor = () => {
    const zrF = Math.max(ZMIN, zr - ZRATE * 8);
    const limit = Math.max(ZMIN - TR + 6, zrF - 40);
    const pref = isBoss ? (lowHp ? 240 : 200) : (SC.mapIndex === 2 ? 360 : (lowHp ? 380 : 290));
    let bp = null, bs = -Infinity;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const px = S.x + i * 90, py = S.y + j * 90;
        if (px < TR + 20 || py < TR + 20 || px > W - TR - 20 || py > H - TR - 20) continue;
        if (solidAt(px, py) || solidAt(px + CLR, py) || solidAt(px - CLR, py) || solidAt(px, py + CLR) || solidAt(px, py - CLR)) continue;
        const dz = hyp(px - zx, py - zy);
        if (dz > limit) continue;
        // the titan owns the middle: the ring only ever closes in on it
        if (isBoss && dz > Math.min(80, limit)) continue;
        let expo = 0, near = Infinity, tgt = 0;
        for (const e of enemies) {
          const d = hyp(e.x - px, e.y - py);
          if (d < near) near = d;
          if (d < 470 && clearLine(px, py, e.x, e.y, 0)) {
            expo += d < 230 ? 1.5 : (d < 380 ? 0.8 : 0.6);
            if (d < 420) tgt++;
          }
        }
        if (!isFinite(near)) near = 600;
        let s = (isBoss ? expo * 0.3 : -expo * (lowHp ? 1.6 : 1)) + (tgt ? (isBoss ? 1.0 : 0.7) : 0) -
               Math.abs(near - pref) / 160 - hyp(px - S.x, py - S.y) / 500;
        if (tileAt(px, py) === T_MUD) s -= 0.5;
        if (m.anchor && hyp(m.anchor.x - px, m.anchor.y - py) < 70) s += 0.6;
        if (clearLine(S.x, S.y, px, py, CLR2)) s += 0.4;
        if (s > bs) { bs = s; bp = { x: px, y: py }; }
      }
    }
    m.anchor = bp || { x: zx, y: zy };
    m.anchorTick = tick;
  };
  if (!m.anchor || tick - num(m.anchorTick, -999) >= 30 || solidAt(m.anchor.x, m.anchor.y) ||
      hyp(m.anchor.x - zx, m.anchor.y - zy) > Math.max(ZMIN - TR - 4, zr - 45)) pickAnchor();

  // ---------- pathfinding ----------
  function dijkstra(gc, gr) {
    if (!passW(gc, gr)) {
      let found = false;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dr = -rad; dr <= rad && !found; dr++) {
          for (let dc = -rad; dc <= rad; dc++) {
            if (passW(gc + dc, gr + dr)) { gc += dc; gr += dr; found = true; break; }
          }
        }
      }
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
          if (!passW(c, r)) continue;
          if (dc && dr && (!passW(bc + dc, br) || !passW(bc, br + dr))) continue;
          const t = tile(c, r);
          let cost = t === T_MUD ? 3.0 : (t === T_BOOST ? 0.6 : 1);
          if (dc && dr) cost *= 1.414;
          const ni = r * COLS + c, nd = bd + cost;
          if (nd < D[ni]) D[ni] = nd;
        }
      }
    }
    return D;
  }
  function nextCell(D, cc, rr, pc, pr) {
    let bc = -1, br = -1, bd = D[rr * COLS + cc];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = cc + dc, r = rr + dr;
        if (!passW(c, r)) continue;
        if (dc && dr && (!passW(cc + dc, rr) || !passW(cc, rr + dr))) continue;
        if (c === pc && r === pr) continue;
        const v = D[r * COLS + c];
        if (v < bd) { bd = v; bc = c; br = r; }
      }
    }
    return (bc >= 0) ? { c: bc, r: br } : null;
  }
  function followPath(gx, gy) {
    if (clearLine(S.x, S.y, gx, gy, CLR2)) return { x: gx, y: gy };
    const gc = clamp(Math.floor(gx / TS), 0, COLS - 1), gr = clamp(Math.floor(gy / TS), 0, ROWS - 1);
    if (!m.plan || tick - m.plan.tick > 20 || m.plan.gc !== gc || m.plan.gr !== gr || m.plan.key !== mapKey) {
      m.plan = { tick, gc, gr, key: mapKey, dist: dijkstra(gc, gr) };
    }
    const D = m.plan.dist;
    if (!isFinite(D[r0 * COLS + c0])) return { x: gx, y: gy };
    if (c0 === gc && r0 === gr) return { x: gx, y: gy };
    const n = nextCell(D, c0, r0, -1, -1);
    if (!n) return { x: gx, y: gy };
    let cc = n.c, rr = n.r, pc = c0, pr = r0;
    for (let k = 0; k < 3; k++) {
      const n2 = nextCell(D, cc, rr, pc, pr);
      if (!n2) break;
      const w2 = wp(n2.c, n2.r);
      if (!clearLine(S.x, S.y, w2.x, w2.y, CLR2)) break;
      pc = cc; pr = rr; cc = n2.c; rr = n2.r;
    }
    return wp(cc, rr);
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
  if (m.flipAt === undefined || tick > m.flipAt) {
    m.strafeDir = rnd() < 0.5 ? -1 : 1;
    m.flipAt = tick + 30 + rnd() * 40;
  }
  let aimed = false;
  if (exposed) {
    const toMe = Math.atan2(S.y - exposed.e.y, S.x - exposed.e.x);
    if (Math.abs(na(toMe - (exposed.e.turretAngle || 0))) < 0.14) aimed = true;
  }
  if (aimed && tick - num(m.aimFlip, -999) > 16) { m.strafeDir = -m.strafeDir; m.aimFlip = tick; }

  const prefD = isBoss ? (lowHp ? 300 : 220) : (SC.mapIndex === 2 ? 360 : (lowHp ? 380 : 290));
  if (pickup) {
    const g = followPath(pickup.x, pickup.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 2.4);
  } else {
    const g = followPath(m.anchor.x, m.anchor.y), gd = hyp(g.x - S.x, g.y - S.y);
    if (gd > 2) add((g.x - S.x) / gd, (g.y - S.y) / gd, 1.3);
  }
  if (exposed) {
    const d = Math.max(exposed.d, 1), ux = (exposed.e.x - S.x) / d, uy = (exposed.e.y - S.y) / d;
    const radial = clamp((d - prefD) / 130, -1, 1);
    add(ux * radial, uy * radial, 1.2);
    let sx = -uy * m.strafeDir, sy = ux * m.strafeDir;
    if (solidAt(S.x + sx * 50, S.y + sy * 50)) { sx = -sx; sy = -sy; }
    add(sx, sy, pickup ? 0.6 : (isBoss ? 1.4 : 1.0));
  } else if (fireAim === null && nearest && nearest.d < 500) {
    // no firing line: slide sideways to open an angle
    const d = Math.max(nearest.d, 1), ux = (nearest.e.x - S.x) / d, uy = (nearest.e.y - S.y) / d;
    add(-uy * m.strafeDir, ux * m.strafeDir, 1.1);
  }
  // hunters: let at least two teammates stand between me and the titan
  if (!isBoss && nearest) {
    let closer = 0;
    for (const a of allies) {
      if (a.hp > 0 && hyp(a.x - nearest.e.x, a.y - nearest.e.y) < nearest.d) closer++;
    }
    if (closer < 2 && nearest.d < 260) {
      const d = Math.max(nearest.d, 1);
      add((S.x - nearest.e.x) / d, (S.y - nearest.e.y) / d, 1.6);
    }
  }
  // walls
  for (let r = r0 - 2; r <= r0 + 2; r++) {
    for (let c = c0 - 2; c <= c0 + 2; c++) {
      if (!solid(c, r)) continue;
      const nx = clamp(S.x, c * TS, c * TS + TS), ny = clamp(S.y, r * TS, r * TS + TS);
      const dx = S.x - nx, dy = S.y - ny, d = hyp(dx, dy);
      if (d > 70 || d < 0.01) continue;
      add(dx / d, dy / d, Math.pow((70 - d) / 70, 2) * 2.5);
    }
  }
  // separation
  const sepR = isBoss ? 110 : 170, sepW = isBoss ? 0.8 : 3.0;
  for (const o of enemies) {
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < sepR && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (sepR - d) / sepR * sepW);
  }
  for (const o of allies) {
    if (!(o.hp > 0)) continue;
    const d = hyp(o.x - S.x, o.y - S.y);
    if (d < 80 && d > 0.01) add((S.x - o.x) / d, (S.y - o.y) / d, (80 - d) / 80 * 1.5);
  }
  const zdist = hyp(S.x - zx, S.y - zy);
  if (zdist > zr - TR - 40 && zdist > 1) {
    const w = Math.min(1 + (zdist - (zr - TR - 40)) / 40, 5) * 1.5;
    add((zx - S.x) / zdist, (zy - S.y) / zdist, w);
  }

  // ---------- base control (reverse has hysteresis so throttle stops flip-flopping) ----------
  const ang = S.angle || 0;
  const spd = hyp(S.vx || 0, S.vy || 0);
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
    const fx = rev ? -1 : 1, look = TR + 8 + Math.min(spd, 105) * 0.2;
    if (solidAt(S.x + Math.cos(ang) * fx * look, S.y + Math.sin(ang) * fx * look)) moveG *= 0.45;
    wx /= wl; wy /= wl;
  }
  out.move = moveG; out.turn = turnG;

  // ---------- dodge: simulate options against bullet tracks; keep last frame's choice unless clearly worse ----------
  if (tracks.length) {
    const ACC = 0.2;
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
        if (solidAt(nx + CLR, ny) || solidAt(nx - CLR, ny) || solidAt(nx, ny + CLR) || solidAt(nx, ny - CLR)) { cvx *= 0.2; cvy *= 0.2; }
        else { x = nx; y = ny; }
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
        if (solidAt(x + CLR, y) || solidAt(x - CLR, y) || solidAt(x, y + CLR) || solidAt(x, y - CLR)) s -= 1.5 * w;
        const zrK = Math.max(ZMIN, zr - ZRATE * k * dt);
        if (hyp(x - zx, y - zy) > zrK - TR - 4) s -= 20 * w;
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
  if (Math.abs(out.move) > 0.4 && spd < 12) m.stuckT = (m.stuckT || 0) + dt;
  else m.stuckT = Math.max(0, (m.stuckT || 0) - dt * 2);
  if (m.stuckT > 0.5) { m.unstick = 0.5; m.unstickTurn = rnd() < 0.5 ? -1 : 1; m.stuckT = 0; }
  if (m.unstick > 0) {
    m.unstick -= dt;
    if (!tracks.length) { out.move = -1; out.turn = m.unstickTurn; }
  }

  // ---------- radio ----------
  if (tick <= 1 && !m.opened) { m.opened = true; out.say = isBoss ? OPEN_BOSS : OPEN_HUNTER; }
  if ((S.kills || 0) > (m.kills || 0)) {
    m.kills = S.kills || 0;
    m.sayUntil = tick + 90;
    m.sayText = KILL_LINES[m.kills % KILL_LINES.length];
  }
  if (m.sayUntil > tick && m.sayText) out.say = m.sayText;
  return out;
}
```