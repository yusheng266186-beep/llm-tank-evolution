## RAW COT 原始思考链

Let me think about what changed and what to fix.

Context: Round 5 was squad2 6v6 (but the data shows teams of 6, actually two teams: blue/red with 6 each). I was rank 7, 1 win, 3 kills, 0 deaths, hitRate 26.13%, hillScore 52.25, damage 370, shots 111 hits 29.

Key numbers to cite:
- 111 发命中 29 (26.13%) — 空射 82 发。
- blockedShotRatio 5.41%.
- 据点 52.25 分 / 圈内 7.48 秒 — 7.48 秒独占贡献 52.25 分? Actually hillScore 52.25 personal, hillSec 7.48. 10分/秒 team, shared among holders. 7.48s → 74.8 team points, split... in match 4 I got 50.08 hillScore alone. So basically my hill score came almost entirely from match 4 (50.08). In matches 1-3: 0, 2.17, 0.
- Match 1 十字要塞: hitRate 13.04%, hillScore 0, damage 42. That's the worst map.
- Match 3 空旷狙击场: 72 damage, 1 kill, hill 0, but match lasted only 769 ticks (12.8s) — the blue team won super fast. So low hill in that match isn't my fault; the match was decided in 12.8 seconds.
- Match 2 砖墙迷宫 lasted 2101 ticks, I got 2.17 hill, 58 damage, 1 kill, hp 16 survived.
- Match 4 四象限据点: 198 damage, 50.08 hill, 1 kill, won.

Key issue: my contribution was nearly zero in 3 of 4 matches. Match 1: 42 damage, 0 hill, 13% hit rate. Match 3 was only 12.8s. So effectively my "零阵亡" is partly because I did nothing in the first three maps. The real loss driver: I stayed on the flank ring at ~205px from hill and never entered to break scoring; 52.25 hill score total vs winners' 74.83/78.17.

Actually the biggest single thing that affected win/loss: 十字要塞 match 1 — 13.04% hit rate (23 shots, 3 hits presumably), 42 damage, 0 hill, and my team lost while gpt-6-3-astra scored 74.83 hill. Wait, in match 1 Astra had hillScore 74.83 and blue won. I was on red. Astra is now my captain in round 6. Interesting.

Hmm — note that in round 5, gpt-6-3-astra was on the opposing team and scored 74.83 hill in match 1 and 42.29 in match 3. That's the winning pattern: one tank sits in the hill and accumulates. And I with 0 hill in those matches did nothing to break it.

So the key change: my "不进圈，只在 205px 环上" policy produced 7.48s in hill over 4 matches — I never broke the enemy scoring. In match 1 enemy had 74.83 hill and I had 0 hill and 42 damage at 13% hit rate. The fix: contest/deny. Specifically "断分" — when an enemy team is exclusively scoring (hill.ownerTeam is an enemy team and not contested), I must enter the hill (or at least put a shot into the holder) to stop scoring. My old code's coverHold condition only entered when "圈里队友 <2 且圈附近敌人 ≤2 或 圈附近无敌人" — i.e. I entered only when it was safe, which is precisely when it doesn't matter. That's the bug: 断分 was never triggered.

Now for round 6: squad4, 3v3v3v3, 4 teams. Rules changed: mode squad2 → squad4. Hill now: team score, 10/s per team exclusive, target 100. With 4 teams and radius 92, more contesting. New things to handle:
- 3v3: my team has only 3. Old code assumed 6v6 with "holders < 2" logic. Need to adapt: with 3 tanks, if 2 allies are in hill, I flank; if 0 allies in hill and enemies near, someone must go in. Actually per captain's decision: Astra takes point (踩近侧圈沿), I do 右翼贴圈交叉压制 + 顺路拿极速 + 第一补位. So I should hold near the ring but be ready to enter on "断" (nearest breaks scoring) and "换" (relieve at 42 hp).

Since I can't hear commands reliably... actually allies[].say is readable. I can read allies' say text for "断", "换", "到", "转". That's a legit mechanism: 队友可通过 allies[].say 读无线电. So implement: parse ally say strings for 断/换/到/转/集.

Also team score: hill.teamScores — need to check if it's available. The brief says hill.teamScores[self.team] 为本队分. So hill.teamScores is an object keyed by team. Also there's hill.ownerTeam, hill.ownerBotId, hill.contested. Note: with 4 teams, "contested" presumably means multiple teams in circle → 停分.

Key scoring math for squad4: 100 points at 10/s exclusive = 10s of exclusive hold. 4 teams → lots of contest. Each kill +3, each 100 damage +1, hill 25 personal = +1. Team win +8 for effective contributors. So damage + hill + win.

Priorities for round 6:
1. 断分 (deny) — when hill.ownerTeam is an enemy team and !contested, and I am the nearest ally (or within reasonable distance), go into the hill to contest. This alone stops enemy scoring. This is worth more than anything: 10 points/s denied.
2. Also give me personal hill score for the +1/25 points.
3. Fix hit rate: 26% → aim better. blockedShotRatio 5.41%. In 十字要塞 (map 0) I had 13% — that map has steel walls in a cross; my shots hit walls. Improve: fire only when trace predicts hit (already done), but also account for the fact that plan search runs every 4 ticks with cd<=0.35 gating; and the fire check uses hitScan with slack. The 13% in match 1 suggests I fired at things I couldn't hit — maybe because enemy moving and my trace used stale plan angle. Better: on the fire frame, re-verify with current turret angle and current enemy velocity, requiring predicted miss distance < threshold, plus a "no wall within 120px in front" check (blockedShotRatio). Also allow one-bounce shots only when direct is blocked and bounce predicted hit with high confidence.

Also: reduce shots at long range where hit probability is low; instead close to ~200px where avg engagement distance 246 → my hit rate 26%. Actually my avgEngagementDistance was 246.47, and top hitters (kimi 41.79%) fired at 280px. Hmm, that's not conclusive.

Better improvement: iterate lead with the target's actual velocity AND account for target's turning. Keep simple: two-stage lead with iterative solve (already), plus scan of ±offsets to find best predicted miss distance, and require predicted miss < 6px (hit radius 18+3=21, so slack is generous) — actually being conservative on fire: only fire when predicted minimum miss distance ≤ 12px, and predicted time ≤ 1.2s. Additionally require the bullet's first 100px not blocked.

Also important: 提前量 for targets that are strafing. With bullet 360 and tank 105, at 250px time-of-flight = 0.69s, target moves 73px = 4 radii. Lead matters hugely. My iterative lead uses e.vx, e.vy which is exact for constant velocity. But enemies dodge. Can't fix.

4. Pickups: I got 4 rapid, 1 shield, 0 heal. Fine.

5. Shield/heal: In round 6 pickups at (560,360) heal, (220,360) shield, (900,360) rapid at tick 0. Per captain: Astra takes shield, I take rapid. My side logic: left half → shield, right → rapid. But now spawn rotates per match by quadrant (西北、东北、东南、西南 clockwise rotation). So side should be computed per match from actual spawn x (already does with tick<4). Good. And I should prefer rapid (or whatever is on my side) — captain said "顺路拿极速" and shield to Astra. So: if I'm on the right half (x>560), rapid is at (900,360) which is on my side; shield at 220 on the other side. If I'm on the left half, shield is near me but captain wants it — so I should deprioritize shield when an ally (Astra) is closer, and grab... hmm, rapid at 900 is far. Simple rule: prefer rapid; leave shield to ally if an ally is closer to it than me; heal only if I'm low.

Actually careful: leaving shield when ally closer is a good heuristic — implement "让包" generally: if an ally is closer to the pickup AND that pickup is more valuable to them, yield.

6. Positioning for 3v3v3v3: With 3 tanks per team and 9 enemies, standing at 205px from hill with 9 enemies around is dangerous. The hill will often be contested by multiple teams → scoring stalls → match goes to time limit (5400 ticks = 90s). Then winner = team with unique highest team hill score. So maximizing our exclusive hold time is the key metric. Our best play: keep one tank in the hill and keep enemies out / kill them; the circle is 92px radius so 3 tanks of r=18 fit.

So my role: 侧翼压制+补位 — but critically I should be the one who enters to break enemy exclusive holds when nobody else can, and relieve Astra at 42 hp.

Design decision for new controller:
- Compute `hillOwner` = hill.ownerTeam. If ownerTeam exists and !== me.team and !contested → enemy scoring. Compute "our holders" = allies in circle (excluding me). If our holders == 0 → I must contest (断分): go into circle edge (not center — inside radius, e.g. at 0.6*hr from center on my side) so that scoring stops. That's the single highest-value action: 10 pts/s denied. Do this if my hp > 40 or no other option. If my hp low (<42) and an ally is healthy and closer... prefer ally, but I can't command. If I'm lowest hp among allies and low, still go? The rule: whoever is nearest enters. I'll implement: if no ally holder, and (I am the nearest ally to hill OR all allies are lower hp than me) → I enter. Otherwise hold ring and shoot holders (shooting the holder kills them → also breaks scoring, and is better for damage score).
- If our team holds (ownerTeam === me.team or we have holders) → I stay on the ring at ~150-170px (down from 205 — per my earlier 猜想 that flank should move closer; my round-5 data: 205px ring gave me 0 hill and 26% hit; closer range should raise hit rate. avg engagement 246px). I'll set pref ring 170px.
- If contested (multiple teams in circle) → fight: stay on ring, shoot the lowest-hp enemy in the circle.
- If we have 1 holder and enemy near hill: I go in only if holder is low and I can relieve (换). Rule: if our single holder hp < 42 and I'm healthy → I enter (顶/换), say "到".
- Heal pickup when hp<60 and heal reachable.

Also 转点: hill shifts every 18s (hillShiftSec 18, nextShiftTick). When nextShiftTick approaches (within ~1.5s), pre-position toward... we don't know next location. So just re-evaluate on move; and on ally say "转" nothing special. Keep hillMoved logic.

Also 防划水: must have damage/kill/hill contribution. Ensure I fire whenever there's a decent shot.

Now the big structural change list for the review:

复盘要点 (one thing that really affected win/loss, with numbers):
- 断分从未触发: 我 4 局进圈合计 7.48 秒，个人占点 52.25 分，其中 50.08 来自第 4 局；前 3 局占点 0 / 2.17 / 0。第 1 局十字要塞敌方 gpt-6-3-astra 单人拿 74.83 分占点分并带队获胜，我那局占点 0、伤害 42、命中率 13.04%（全场我最低）、卡墙 0.11%。我的 coverHold 条件写的是"圈里队友<2 且圈附近敌人≤2 或 圈附近无敌人"——只有安全时才进圈，而安全时进圈对胜负毫无意义。这就是零阵亡的代价：不冒险所以也没贡献。
- 111 发 29 中，82 发空射。炮口前 120px 钢墙阻挡 5.41%，说明有 6 发直接打在面前的钢墙上。第 1 局 13.04% 说明十字要塞的钢墙布局下我对着被墙挡住的直线硬打。
- 承认上轮猜想错了一半：我猜"侧翼应更靠前 150~180px"，但真正的问题不是距离，是从没执行"敌方独占时进圈断分"这条队长指令。赛报里我打过 "1集火" 却没打过一次 "断"——战报里同队/敌方多次喊"断"，我一次没喊也没做。

Actually check: my say list: ["侧翼就位，集火进圈","1集火","4让包","3转点","收一个，下一位","2轮换"] — no "断", no "5顶圈". Confirmed: I never broke scoring or topped the circle.

Changes:
1. 断分逻辑重写：敌方独占且我方无人在圈 → 我进圈（血量>35 时无条件），贴己侧圈沿 0.55hr；开火优先级最高给圈内敌。
2. 3v3 编制适配：holders 阈值从 <2 改成 ==0；顶圈/换防阈值：唯一占点队友 hp<42 且我 hp>60 → 我进圈接替并喊"到"。
3. 命中率：加"炮口前 120px 无钢墙"硬门槛 + 预测脱靶 ≤ 半径阈值才开火；直射优先，一跳只在直线被挡且预测命中时用；提前量迭代 6 次并对最近 2 帧速度做平滑（用 memory 记录上一帧速度，抑制抖动）。 Also fire when target stationary/slow.
   Also allow fire on brick? Brick absorbs. Don't shoot bricks (blockedShotRatio includes bricks? 5.41% is steel within 120px). Fine.
4. 站位环半径 205 → 170（贴圈交叉压制），并把自己放到"面向场心的右翼"。
5. 道具：rapid 我拿，shield 让给更近的队友，heal 血<60 才抢；不再无条件把 heal 让给残血队友而自己 16 血硬扛（第 2 局我 16 血活到终局，0 次吃维修包）。That's a good concrete point: 第 2 局 hp 16 存活到 2101 帧，pickups heal=0 —— 我的"让包"逻辑把 heal 全让了。So change: 只在队友更近且我 hp>60 时让 heal。
6. 无线电：读 allies[].say，执行"断/换/到/转"，并在自己断分时喊"断"、接替时喊"到"、血<42 喊"换"。

Verification next round: 命中率目标 ≥35%，blockedShotRatio ≤2%，断分触发次数（自己喊"断"的次数 ≥ 每局 1 次），个人占点 ≥ 25/局，伤害 ≥ 120/局，有效贡献局数 4/4。

Now write the code. It must be a complete standalone controller, single think function, no external deps. I'll base it on the previous code with modifications. Keep it clean and reasonably sized. Must be careful about performance (16ms/frame) — the previous ran at 1.1ms avg, 9.4ms max. searchPlan traces 150 angles × 1.5s/(4/360=0.0111s)=135 steps each → 150*135 = 20k steps plus cands*9 → fine.

Let me write it carefully.

Key structures to keep: trace, hitScan, astar, dirTo, evalPos, dodge, unstuck, fire control, say.

Changes in detail:

**Init**: add memory.vhist = {} for enemy velocity smoothing; memory.lastSayT; memory.cmd = null; memory.cmdT; memory.mode; memory.broke (whether I already said 断); memory.relieved.

**Read ally radio**: scan allies[].say for tokens:
- includes '断' → cmd='break'
- includes '换' → cmd='swap' (holder wants out)
- includes '到' → cmd='arrived' (someone took over → I can leave)
- includes '转' → cmd='shift'
- includes '集' → focus
Set memory.cmd and cmdT=tick. Use only if tick-cmdT < 45 (0.75s).

Don't treat enemy says as commands (only allies). Good.

**Hill state**:
```js
const myTeam = me.team;
const ownerTeam = hill ? hill.ownerTeam : null;
const contested = hill ? !!hill.contested : false;
let ourHolders = 0, enemyHolders = 0, holderLow = false, holderId=null;
for allies in circle (dist < hr) ourHolders++
for enemies in circle enemyHolders++
```
Note: should I count myself? I use allies[] which excludes self, plus me.

enemyScoring = hill && ownerTeam && ownerTeam !== myTeam && !contested && enemyHolders > 0.
Wait ownerTeam might be set even with contested? Spec: hill{ownerBotId, ownerTeam, contested}. contested presumably means multiple teams present → no scoring. I'll define enemyScoring = ownerTeam && ownerTeam!==myTeam && !contested. If contested is undefined, fall back to enemyHolders>0 && ourHolders===0.

deny needed: enemyScoring && ourHolders === 0.

**Who breaks?** Among me + allies, who is nearest to hill center? If I'm nearest → I go. If an ally is nearest and healthy, I stay on ring and focus fire on holders (still breaks scoring when they die) — but that's slower. To be safe and decisive: if no ally is inside and enemy is scoring, I go in if (I'm nearest ally to hill) OR (my hp >= 60). Otherwise hold ring and shoot holders. Actually "断" in the captain's plan = 最近者立即进圈断分. Follow that: nearest goes. If I'm not nearest, I stay out and shoot (support). But risk: ally never goes. Add fallback: if enemy has been scoring for > 1.2s (track memory.scoreSince) and no ally holder, I go in regardless. That guarantees denial. Good — implement memory.enemyScoreT: tick when enemy exclusive scoring started; if tick - enemyScoreT > 72 (1.2s) → force break.

**Entering position**: inside circle on my approach side: goal = hill center + unit(me - hill) * hr*0.5. Being inside (dist < hr) stops scoring as long as I'm alive. Use 0.5*hr for margin (24px+... hr*0.5=46 < 92 ok). Also avoid parking exactly where enemies shoot: prefer the side away from the nearest enemy? Better: choose point at 0.55*hr on the direction from hill toward me, but if a wall blocks, use circleFree check with nearestFree fallback via A*.

**顶圈/占圈 when safe**: if ourHolders === 0 and no enemies within hr+160 of hill and !lowHp → enter (score for us). Actually with 3v3, if no ally is in the hill and no enemy near, we should be scoring: enter. Condition: ourHolders===0 && eNearHill===0 → enter. If ourHolders>=1 → stay on ring (support), unless our team needs more (not needed).

**换防**: if ourHolders>=1 and the only holder is low (hp<42) and my hp>=60 and I can reach → enter and say '到'. Keep simple: if ourHolders===1 and holder.hp < 42 and me.hp > 60 → enter (顶). Also if ally said '换' recently → enter.

**退出**: if I'm in circle and an ally said '到' recently and my hp < 60 → move out to ring. Or if I'm in circle and ourHolders>=2 → step out to ring (don't crowd; 3 tanks in 92 radius is fine but one on the ring with guns is better). Implement: if I'm inside and (ourHolders + (me inside?1:0)) >= 2 → leave to ring. Simple: count total holders including me; if >=2 → I go to ring.

**Positioning ring radius**: pref 170. Keep pref enemy distance: lowHp 300, else 210.

**Fire control improvements**:
- Add `frontClear()`: check no steel/brick within 120px along the aim direction (step 8px, radius 3). Use for both plan selection (penalty) and fire gate.
- Lead: 6 iterations, using smoothed velocity (average of current and stored previous frame velocity).
- Fire gate: predicted hit with miss distance: use hitScan with slack=2 for moving, 6 for slow; require h.m <= 12 (hit radius 21 → require closer to center). Actually hitScan returns m = min distance. Require m <= 13 for moving targets, <= 16 for near-stationary. And require h.t <= 1.2.
- Also require trace's first wall distance >= 100px unless bounce hit predicted. Implement: record in trace the distance to first bounce; buf.b[i] gives bounce count at step i; find first index with b>0 → distance = (i+1)*STEP. If b at hit index > 0 then it bounced — fine, hit prediction already accounts. The blockedShotRatio metric is "炮口前120px钢墙阻挡" — meaning shots that died on a wall in front. If the predicted hit is a bounce off a wall 60px in front, that's a valid ricochet. So the frontClear gate should apply only to direct shots? Simpler: don't add an extra gate at fire time beyond the predicted-hit check (which already accounts for walls, since trace breaks on brick and bounces on steel). The 5.41% blocked came from firing when prediction failed? No — my old code only fired when hitScan predicted a hit. Unless... the prediction used enemies' current velocity but they changed; or the target moved behind a wall. Or the plan angle vs turret angle mismatch: I fire only if trace at me.turretAngle hits. Hmm, but with hitScan slack 2 and moving target, misses happen.

Actually blockedShotRatio 5.41% of 111 = 6 shots. Likely firing at an enemy that ducked behind steel between the fire frame and impact. Not much to do. But we can reduce by requiring that the predicted path's first-segment free length is long (not grazing a wall near me). I'll add: for direct shots, require first 60px clear (already guaranteed since the enemy must be beyond). Skip; instead tighten miss threshold and reduce max fire time to 1.1s. Also add: don't fire if target is beyond 420px (low probability) unless it's stationary in the hill. Actually long shots at stationary hill holders are valuable. Keep: allow long range only if predicted miss small and target slow.

Let me add a "confidence" score: m (miss distance) and t. Gate: m <= 13 && t <= 1.2, or (target speed < 25 && m <= 17 && t <= 1.6).

- Also plan search: also evaluate against cands with slack 2 for refined angles; keep ±0.008 refinement; add ±0.004 second refinement. And prefer direct over bounce by penalty 12 (bounce is slower/riskier). Keep 8 → 14.

**Dodge**: keep as is, but treat friendly bullets as non-threat (already). Add: when breaking (deny) and inside the hill, still dodge? Yes but with lower weight on leaving the circle. Keep simple: if I must stay in the hill (deny active), add penalty for candidate positions outside the hill circle: pen += 30 if outside. That keeps me contesting while dodging. Implement via `mustHold` flag: in dodge loop, if mustHold and Math.hypot(px-hx,py-hy) > hr-6 → pen += 22.

**Unstuck**: keep.

**Say**: implement captain's codes:
- 开局: '右翼就位，极速我拿' (≤24字) — 24 chars limit; keep short: '右翼就位，速拿极速' (9 chars).
- 断: when I start breaking: '断 我进圈停分'
- 到: when I relieve: '到 我接圈'
- 换: when hp<42 and I'm in the circle or holding: '换 血42求替'
- 转: on hill move: '3转点'
- 集+方位: when focusing a hill enemy: '集' + quadrant, e.g. '集 东北' — compute quadrant of the target relative to hill center: 东/西/南/北/中. Keep ≤24 chars.
- 4让包 when yielding.
Limit: at most one say per 60 ticks, and special codes bypass with 30-tick min.

Note: my say output can be read by allies, and allies may act on it. Good.

Also careful: say field is optional; returning say each frame would spam. Rate limit.

**Mode changes**: rulesVersion 6, mode squad4. Handle generically: no boss. Keep role check in init.

**Zone**: shrinking false → zoneOn false. Keep code path.

**Mud**: avoid; keep penalty.

**Speed**: also handle 'rapid' — when rapid active, cooldown halves; fire gate naturally uses me.cooldown.

**Shield awareness**: if me.shield>0, be bolder (allow closer ring 150 and entering at lower hp). Minor.

**Hill score tracking for 防划水**: fine.

Let me also make sure hill.teamScores exists: use `const tsc = (hill && hill.teamScores) || {}` to know if an enemy team is near 100 → urgency: if max enemy team score >= 70, force break even if I must dive. Add urgency factor: if enemy team score >= 80 → mustHold regardless of my hp (except hp<20).

Also: if our team score >= 80 and we hold → stay in hill to close out? If we're the owner and scoring, I should stay near/inside to protect. If ourHolders>=1 and we are scoring, I stay on ring and shoot. Fine.

Now, what about the "断" when the hill is contested by 2 enemy teams (contested=true)? Then nobody scores; no need to dive. Then just shoot.

Let me write the final code. I'll keep most of the old code and modify. Must be careful with correctness — no runtime errors. Let me write it out fully and mentally test key paths.

```js
const D8 = [...];

function think(state, memory) {
  const A = state.arena;
  ... same header ...
```

I'll write it now in full, carefully.

Details for velocity smoothing: memory.pv = {} map id → {vx,vy}. On each frame for each enemy: store previous. Smoothed v = 0.6*cur + 0.4*prev? Enemies' velocity is likely instantaneous and noisy; using current is best for lead actually. Smoothing helps against stutter. I'll use 0.7*cur+0.3*prev.

But careful: state.enemies ids are stable per tank? "id" field. Use e.id || e.botId.

hitScan takes e and uses e.vx,e.vy. To use smoothed velocity I'll create a lightweight object per enemy at frame start: `const EV = {}` and for hitScan pass `{x,y,vx,vy,radius}`. Simpler: temporarily compute smoothed values into a map and build a shallow copy array `cands` of {x,y,vx,vy,radius,id,hp,shield,team,ref}. But tgtValue uses e fields. I'll make tgtValue accept a normalized object with the fields needed: x,y,hp,shield,radius,vx,vy,id. Let me normalize enemies once per frame:

```js
const enemies = (state.enemies || []).map((e) => {
  const p = memory.pv && memory.pv[e.id];
  const vx = e.vx || 0, vy = e.vy || 0;
  const svx = p ? vx * 0.7 + p.vx * 0.3 : vx;
  const svy = p ? vy * 0.7 + p.vy * 0.3 : vy;
  return { id: e.id, botId: e.botId, x: e.x, y: e.y, vx: svx, vy: svy, radius: e.radius || R, hp: e.hp, shield: e.shield, team: e.team, raw: e };
});
if (!memory.pv) memory.pv = {};
memory.pv = {};
for (const e of state.enemies || []) memory.pv[e.id] = { vx: e.vx || 0, vy: e.vy || 0 };
```
Careful: memory.pv must be reset on init. And the "raw" field unused; drop it. But bullet owner comparisons use me.id — fine.

Note hitScan uses e.vx — now smoothed. Good.

Fire gate: I need `h.m` from hitScan with slack; note hitScan's slack widens the accept radius, and m is min distance. Use slack 0 and gate on m directly.

Fire: 
```js
if (cd <= 0.02 && enemies.length) {
  const fb = memory.T[1];
  trace(me.x, me.y, me.turretAngle, 1.6, fb);
  let bv = -1e9;
  for (const e of enemies) {
    const sp = Math.hypot(e.vx, e.vy);
    const h = hitScan(fb, e, 0, 1.6);
    if (!h) continue;
    const lim = sp < 25 ? 16 : 12;
    if (h.m > lim) continue;
    if (sp >= 25 && h.t > 1.15) continue;
    const v = tgtValue(e) - h.t * 40 - (h.b > 0 ? 12 : 0);
    if (v > bv) { bv = v; fire = true; }
  }
}
```
hitScan with slack 0 → hr = radius+3. m<=12 means well inside. Good.

Also require that a shot isn't blocked by brick before reaching (trace handles).

searchPlan: same but score uses -（h.b>0?14:0), and refine twice.

Also add: don't plan if turret can't turn in time? Turret rate 6.5 rad/s; cooldown 0.82 → plenty. But we set aimAngle each frame so turret tracks. Fire gate uses current turret angle, so if turret hasn't arrived, we won't fire. Good — that's already the safety. But that reduces shots; the plan search should prioritize angles near current turret angle slightly? Add small penalty for |wrap(ang - me.turretAngle)| * 2 so it prefers reachable angles. Yes: - Math.abs(wrap(ang - me.turretAngle)) * 3.

searchPlan trigger: run every 3 ticks when cd <= 0.3 (so plan is ready). Cost ok.

**Dodge threat filter**: only enemy bullets (team !== me.team) — keep. Also skip bullets that will die before reaching: trace with rem bounces handles.

One issue in old dodge: `const idx = Math.round(t / DTS) - 1;` with DTS = 4/360 = 0.01111 → t=0.1 → idx=9. buf indices are steps of 4px → 0.1s = 36px = 9 steps. Good.

**Movement goal priority** (final):
1. zone escape (if zoneOn).
2. deny/hold (mustHold): go inside hill.
3. pickup with value (respect yields).
4. evalPos ring.

Order: if mustHold, still allow a pickup if it's very close (<90px) and useful (shield/heal when low). Otherwise hold takes priority. I'll compute: if mustHold → goal = hold point (unless a heal pickup within 120px and hp<60 → take it).

If not mustHold: pickup vs ring. Pickup threshold as before but heal yield logic fixed.

**Pickup yields**:
- heal: if my miss >= 25% maxHp → want. Yield only if an ally with hp < me.hp - 15 is closer to the pickup AND my hp >= 60. If my hp < 60 → don't yield (I'm the wounded one).
- shield: if an ally is closer and ally has no shield and my hp>=60 → deprioritize (val*=0.3).
- rapid: keep for self unless already have rapid.

Value threshold bps = 30 as before but adjust: when mustHold, require val > 120.

**evalPos ring**: 
```js
const prefR = lowHp ? 300 : 175;
s -= Math.abs(dh - prefR) * 0.5;
if (dh < hr + 26) s -= 70;   // 不主动赖在圈里（进圈由 mustHold 决定）
```
Wait but if mustHold we don't call evalPos. If we hold the hill via ally, ring at 175 is outside hr+26=118. Good.

Flank: captain says "面向场心定左右，M4走右翼". Right flank when facing field center: from my spawn looking to center, right side. Compute: vector from me to center = (cx-me.x, cy-me.y). Right-hand perpendicular in screen coords (y down): rotate by +90° clockwise visually... For y-down coordinates, "right of direction (dx,dy)" is (-dy, dx)? Let's verify: heading right (1,0), right side should be down (0,1) in screen (y down). (-dy,dx) = (0,1). ✓. So rightFlank = (-dy, dx) normalized, with (dx,dy) = unit vector from spawn toward center. So preferred offset from hill: hill + rightFlank * something. Implement:

```js
const cxm = W/2 - memory.sx, cym = H/2 - memory.sy; // spawn
const cl = Math.hypot(cxm, cym) || 1;
memory.rx = -cym/cl; memory.ry = cxm/cl; // 右翼方向
```
Store at init using spawn position (tick<4). Then in evalPos: s += clamp(((x-hx)*rx + (y-hy)*ry)/90, -1, 1) * 16.

Replace old `flank`/side logic. Keep `side` for pickup preference? I use explicit pickup scoring now; keep side for the "己侧道具" preference: prefer pickups on my half: val += (p.x - W/2)*side > 0 ? 20 : 0. Let me implement: `if ((p.x - W/2) * side > 0) val += 25;`

**Spawn**: memory.sx, memory.sy set at init and updated while tick<4.

**Read ally says**: 
```js
let cmd = null;
for (const a of allies) {
  const s = a.say;
  if (!s) continue;
  if (s.indexOf('断') >= 0) cmd = 'break';
  else if (s.indexOf('到') >= 0) cmd = 'arrive';
  else if (s.indexOf('换') >= 0) cmd = 'swap';
  else if (s.indexOf('转') >= 0) cmd = 'shift';
}
```
Take the last-seen ally's command; set memory.cmd, memory.cmdT = tick. Also `a.speechTime` might indicate recency — use if numeric: only accept if speechTime > 0? Unknown semantics. Just use presence + tick window 45.

Use of cmd:
- 'break' → memory.forceBreak = true (go in even if not nearest), say nothing.
- 'swap' → I go in to relieve (if my hp >= 55).
- 'arrive' → if I'm inside and my hp < 60 → leave; also if I'm a holder and someone arrived, step out.
- 'shift' → nothing much (hill move handled).

**Urgency from team scores**:
```js
const tsc = (hill && hill.teamScores) || {};
let myTS = tsc[myTeam] || 0, bestEnemyTS = 0;
for (const k in tsc) if (k !== myTeam && tsc[k] > bestEnemyTS) bestEnemyTS = tsc[k];
```
Also own score = hill.scores? hill.teamScores[self.team]. Use that.

**mustHold computation**:
```js
const iAmIn = hill ? Math.hypot(me.x-hx, me.y-hy) < hr : false;
const holdersAll = ourHolders + (iAmIn ? 1 : 0);
let mustHold = false;
if (hill) {
  const urgent = bestEnemyTS >= 70;
  if (enemyScoring && ourHolders === 0) {
    if (iAmNearestAlly || urgent || tick - memory.escT > 72) mustHold = true;
    ...
  }
}
```
Track memory.escT = tick when enemy scoring first observed with ourHolders===0. Let me define `denyNeed = hill && enemyScoring && ourHolders === 0`. If denyNeed: if memory.denyT < 0 → memory.denyT = tick. Else keep. If !denyNeed → memory.denyT = -1.

mustHold = denyNeed && (iAmNearestAlly || tick - memory.denyT > 72 || bestEnemyTS >= 70 || cmd==='break') && (me.hp > 30 || urgent).

Hmm, hp gate: if my hp <= 30 and not urgent → don't dive; instead stay ring and shoot. Also if a healthier ally exists and is not much farther, prefer them: if !iAmNearestAlly and there's an ally with hp>=60 closer → don't dive for the first 72 ticks; after that, dive anyway (they failed).

Also hold for our own scoring: 
```js
const weScore = hill && ownerTeam === myTeam && !contested;
if (!denyNeed && ourHolders === 0 && eNearHill === 0 && !lowHp) mustHold = true; // 空圈，自己占
```
And relief: if ourHolders === 1 && holderLow && me.hp >= 60 && (cmd==='swap' || holder.hp < 42) → mustHold = true.

And don't over-crowd: if holdersAll >= 2 && iAmIn → mustHold = false (step out). Except urgent deny? If two of us are in, hill is contested and enemy isn't scoring anyway.

Cap: if holdersAll >= 2 → mustHold=false always.

Edge: if I'm inside and no enemies near and ourHolders===0 and !denyNeed → stay in (we score). mustHold true covers it.

**Hold goal point**:
```js
function holdPoint() {
  let ux = me.x - hx, uy = me.y - hy; const d = Math.hypot(ux,uy);
  if (d < 1) return {x:hx,y:hy};
  ux/=d; uy/=d;
  // 敌人在哪边就往反方向躲一点
  let ax = 0, ay = 0, cnt=0;
  for (const e of enemies) { const dd=Math.hypot(e.x-hx,e.y-hy); if (dd < hr+160) { ax += (e.x-hx)/ (dd||1); ay += (e.y-hy)/(dd||1); cnt++; } }
  if (cnt) { const l=Math.hypot(ax,ay)||1; ax/=l; ay/=l; ux -= ax*0.6; uy -= ay*0.6; const n=Math.hypot(ux,uy)||1; ux/=n; uy/=n; }
  return { x: hx + ux*hr*0.55, y: hy + uy*hr*0.55 };
}
```
Then check circleFree; if not free, try angles around; else fallback to hill center-nearest free via dirTo (dirTo handles nearestFree for goal tile). Just clamp: if !circleFree(pt, R) → use {x: hx + ux*hr*0.3, ...}; else {hx,hy}.

Careful: hx,hy might be inside a wall on some maps? Hill presumably placed in open area. dirTo uses nearestFree for the goal tile, so it's robust.

Also: while holding, should I strafe inside the circle? Staying static makes me a target. The dodge system handles bullets. Also when no threats, if mustHold and I'm at the hold point (dist<20), the movement code's "want" zero → strafes around lead (perpendicular to lead). That could carry me out of the circle. Add: if mustHold and near hold point, orbit around hill center within radius: want = tangent to circle with inward correction. Let me implement in the "idle" branch: if mustHold → want = tangent around hill + radial correction to keep dist ≈ hr*0.5.

Implement:
```js
} else if (Math.hypot(wantX, wantY) < 0.1 || (mustHold && goalIsHold && dir.d < 26)) {
  if (mustHold && hill) {
    const rx = me.x - hx, ry = me.y - hy, rd = Math.hypot(rx, ry) || 1;
    const tx = -ry / rd * memory.strafe, ty = rx / rd * memory.strafe;
    const k = clamp((hr*0.5 - rd)/40, -1, 1);
    wantX = tx + (rx/rd)*k; wantY = ty + (ry/rd)*k;
    normalize; if (!circleFree(me.x+wantX*30, me.y+wantY*30, R)) memory.strafe = -memory.strafe;
  } else if (lead) { ...existing... }
}
```
Careful about ordering: the existing chain is threats → closeIn(95) → idle. I need mustHold orbit before the closeIn branch? If an enemy is within 95px while I'm holding the hill, escaping is right (dodge). Keep order: threats, closeIn, then idle/mustHold-orbit.

But there's a subtlety: if mustHold and dir.d < 26, dir is nearly zero → wantX/wantY small → orbit branch triggers. Good, no need for goalIsHold flag: condition `mustHold && hill && dir.d < 30`.

**Speed near goal**: `const spd = dir.d < 40 && !threats.length ? 0.6 : 1;` — for hold we want to arrive and orbit; keep 0.6 (fine, orbit branch overrides direction anyway). Actually with orbit the tank keeps moving at 0.6 speed. OK.

**Dodge mustHold penalty**: in dodge loop add:
```js
if (mustHold && hill && Math.hypot(px-hx,py-hy) > hr - 8) pen += 20;
```
So candidates that leave the circle are penalized but a lethal bullet still wins.

**Ring position when we hold**: if weScore and ourHolders>=1, prefer ring positions with LOS to enemies in hill. Already in evalPos (LOS to hill +26, LOS to lead +22).

**Fire while holding**: fire gate is independent of movement. Good — holding + shooting is the ideal.

**Also: don't shoot when an ally is in the line?** friendlyFire false → safe.

**Aim when no plan**: aim at lead's predicted position. Keep simple: aimAngle = plan ? plan.a : atan2 to lead.

**Say logic**:
```js
let say;
const canSay = tick - memory.sayT >= 60;
const codeSay = (s) => { if (tick - memory.sayT >= 24) { say = s; memory.sayT = tick; } };
if (!memory.said && tick < 5) { memory.said = true; say='右翼就位，极速我拿'; memory.sayT=tick; }
else if ((me.kills||0) > memory.kills) { memory.kills = me.kills; codeSay('收一辆，圈内见'); }
else if (mustHold && !memory.saidBreak && denyNeed) { memory.saidBreak = true; codeSay('断 我进圈停分'); }
else if (mustHold && !denyNeed && !memory.saidHold) { memory.saidHold = true; codeSay('到 我接圈'); }
else if (lowHp && !memory.saidLow) { memory.saidLow=true; codeSay('换 血'+Math.round(me.hp)+'求替'); }
else if (canSay) { hillMoved → '3转点'; focus → '集 '+quad; yield → '4让包'; }
```
Reset saidBreak/saidHold when denyNeed flips or hill moves. Simplify: reset memory.saidBreak when !denyNeed (with cooldown), reset saidHold when !mustHold. Use flags tied to state: set memory.saidBreak=false when !denyNeed; saidHold=false when !mustHold. Since sayT gating at 24 ticks prevents spam.

Focus say: when lead changes to a new enemy that's in the hill and tick-sayT>=60 → '集 ' + quadrant. quadrant of lead relative to arena center: 
```js
function quad(x,y){ const dx=x-W/2, dy=y-H/2; if (Math.abs(dx)<120 && Math.abs(dy)<120) return '中'; return (dy<0?'北':'南') + (dx<0?'西':'东'); }
```
'集 东北' etc. Fine, ≤24 chars.

**Unstuck**: keep. Also add: if holding and stuck (e.g. boxed in), fine.

**Performance**: evalPos every 8 ticks over grid (rows/2 * cols/2 = 9*14=126 candidates) with LOS checks for top 8 → fine.

One more thing: `memory.T` buffers of 220 steps. trace maxT 1.6s → 1.6/0.01111 = 144 steps. OK. Bullet dodge maxT 1.1 → 99 steps. OK.

`hitScan` lim uses buf.n.

Let me also handle `hill.nextShiftTick`: if hill will shift within 1.2s (nextShiftTick - tick < 72), then... we don't know where. Keep as is; but pre-positioning: nothing. Could reduce hold commitment: if nextShiftTick - tick < 60 and hill is ours, stay. Skip.

Also `hill.radius` — use hill.radius.

Also: should I avoid entering the hill when my hp is low but an enemy is scoring and it's urgent (enemy ≥80)? urgent overrides hp>30 gate: mustHold = urgent && me.hp > 15. Fine.

Now potential issue: `enemyScoring` when ownerTeam is null but enemies are in circle alone? If ownerTeam is null and !contested and enemyHolders>0, probably no scoring yet (needs a frame). Use: enemyScoring = hill && !contested && ownerTeam && ownerTeam !== myTeam. If ownerTeam undefined in state, fallback: enemyHolders>0 && ourHolders===0. I'll write:

```js
const ownerTeam = hill ? hill.ownerTeam : null;
const contested = hill ? !!hill.contested : false;
let enemyScoring = false;
if (hill && !contested) {
  if (ownerTeam) enemyScoring = ownerTeam !== myTeam;
  else if (ownerTeam === undefined || ownerTeam === null) enemyScoring = enemyHolders > 0 && ourHolders === 0 && (hill.ownerBotId ? true : false);
}
```
Hmm risky: if ownerTeam is null and no ownerBotId, the hill may just be empty. If enemyHolders>0 && ourHolders===0 then enemies are alone in the circle — they'd be scoring. So enemyScoring = enemyHolders>0 && ourHolders===0 is a reasonable fallback. But if ownerTeam is explicitly null while enemies are inside... that means they are inside but not yet credited; treat as scoring. I'll use: if ownerTeam is a string → use it; else fallback to enemyHolders>0 && ourHolders===0 && !contested.

Also if the field doesn't exist at all (undefined) → fallback. Fine.

Let's also count enemyHolders only for enemies within hr.

Now `ourHolders` counts allies within hr. `eNearHill` counts enemies within hr+120.

iAmNearestAlly: compute nearest among [me, ...allies] by distance to hill center.

Also give the nearest-ally check a tolerance: I go if myDist <= nearestAllyDist + 30.

Write the code now. I need to be careful and complete. Also keep `losClear` using grid values 1/2.

One more improvement for hit rate: fire gate requires predicted hit at current turret angle. Turret may lag; we can also request a small "snap": set aimAngle to plan.a always. The engine turns turret at 6.5 rad/s → 0.1 rad in 15ms. Fine.

Another: prefer plans with short time-of-flight (already -40*t).

Also: add brick-breaking? "bricksBroken 9" — shooting bricks wastes shots. Don't deliberately shoot bricks. Skip.

Let me finalize code. I'll write it out.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const TILES = A.tiles || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const MUD = TILES.mudSpeedScale || K.mudSpeedScale || 0.55;
  const BOOST = TILES.boostSpeedScale || K.boostSpeedScale || 1.45;
  const rawEnemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const myTeam = me.team;
  ...
```

Note `me.cooldown` may be a number of seconds remaining. OK.

init block: add fields.

I must double check `trace` handles grid access out of bounds: in trace, when !fx && !fy it indexes grid[r][c] where nx,ny are within [2, W-2] so c,r in range. OK.

Potential bug in old trace: it checks `if (nx < 2 || nx > W - 2) fx = true;` and then if both fx and fy false, reads grid. If only one of them true it skips grid check — fine.

Now the full write-up. Let me produce the review text first (concise but with numbers), then notes, then say, then code.

复盘 content:

**一件真影响输赢的事：断分指令我一次没执行。**
- 数据：4 局进圈合计 7.48 秒；个人占点 52.25 分里 50.08 分来自第 4 局，前 3 局是 0 / 2.17 / 0。
- 第 1 局十字要塞：对面 gpt-6-3-astra 单人占点 74.83 分带队拿下，我那局占点 0、伤害 42、命中率 13.04%（我四图最低）、空射 20 发。
- 我整轮 say 记录里有"1集火""3转点""2轮换""4让包"，没有一次"断"或"5顶圈"——赛报里别人在 137/182/201/222 帧连喊"断"，我一发没回。
- 根因：coverHold 写成"圈里队友<2 且圈附近敌人≤2，或圈附近无敌人"才进圈。等于只在安全时进圈，而安全时进圈对胜负没意义。零阵亡是这么换来的：不冒险也没贡献。

**第二件：82 发空射。** 111 发 29 中（26.13%），炮口前 120px 钢墙挡掉 5.41%（约 6 发）。开火判定用的是"当前炮塔角 + 目标当前速度外推"，目标一变线就白给，且一跳打钢墙贴脸的折射也算进命中率。改：脱靶预测距离硬门槛（运动目标 ≤12px、静止 ≤16px）、飞行时间上限、折射额外扣分、优先选炮塔够得着的角度。

**第三件：让包让过头。** 4 局 heal 拾取 0 次，第 2 局我 16 血撑到 2101 帧终局（那局还拿了 1 杀）。旧的让包逻辑只看"队友更残且更近"，没看我自己血量。

**上轮猜想认错一半**：我猜"6v6 圈装不下 6 辆车 → 侧翼要前压到 150~180px"。结果真问题是根本没进圈断分，不是站得远。3v3v3v3 下 92px 圈装 3 辆车绰绰有余，独占 10 秒就满分，**断分比杀人更值钱**（敌方每秒 +10，我进去一秒就停 10 分）。

下场验证（看战报这几项）：个人占点是否每局 >0 且 ≥25；自己喊"断"的次数；命中率是否 ≥35%；blockedShotRatio 是否 ≤2%；heal 拾取 ≥1；是否出现"到/换"接替。

战术笔记 update: full rewrite, concise.

赛后发言: 一两句，≤24字 radio? No — 赛后发言 goes to 休息室, not limited to 24 chars (the 24-char limit is for say). "一两句就好". I'll write something punchy, name hy-4-flash (killed me twice, 144 damage taken from them, 0 deaths... wait I had 0 deaths; the matrix says hy-4-flash vs minimax-m4: kills 0, deaths 2, damageDealt 0, damageTaken 144 — that means hy-4-flash dealt 144 to me and died to me twice? Reading: matrix row = attacker? "minimax-m4":{"hy-4-flash":{"kills":2,"deaths":0,"damageDealt":144,"damageTaken":0}} — I killed hy-4-flash twice dealing 144. And hy-4-flash row: {"minimax-m4":{"kills":0,"deaths":2,"damageDealt":0,"damageTaken":144}}. Consistent. So I killed hy-4-flash twice and took 0 damage from them. My 宿敌账本: "我击毁最多的对手：hy-4-flash（各 2 次）". So I can brag: 两杀 hy-4-flash 且零反伤.

But this round hy-4-flash is on gold (enemy), so "下把想找他算账" — I already settled it. I could say: "上轮把 hy-4-flash 收了两回、一下没挨，这轮他在金队，账先记着。零阵亡但占点只 52，这轮我进圈断分。" Keep 1-2 sentences.

Now write the code fully. Let me be meticulous.

Also: memory.pv reset on init.

Also handle `state.hill` may be inactive → hill=null → no hold logic, fallback to center/ring behavior. In squad4 hill is always active presumably.

Let me write final code.

```javascript
const D8 = [...];

function think(state, memory) {
  // ---- 基础量 ----
  ...
  const lowHp = me.hp < maxHp * 0.42;
  const hpf = me.hp / maxHp;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion || memory.role !== me.role) {
    ... init ...
    memory.pv = {};
    memory.denyT = -1;
    memory.saidBreak = false;
    memory.saidHold = false;
    memory.cmd = null;
    memory.cmdT = -999;
    memory.sx = me.x; memory.sy = me.y;
    memory.rx = 0; memory.ry = 0;
    memory.side = me.x < W/2 ? 1 : -1;
  }
  if (tick < 4) {
    memory.sx = me.x; memory.sy = me.y;
    memory.side = me.x < W / 2 ? 1 : -1;
    const cxm = W / 2 - me.x, cym = H / 2 - me.y, cl = Math.hypot(cxm, cym) || 1;
    memory.rx = -cym / cl; memory.ry = cxm / cl;
  }
```

Enemies normalized:
```js
  const pv = memory.pv || {};
  const enemies = [];
  const npv = {};
  for (const e of rawEnemies) {
    const vx = e.vx || 0, vy = e.vy || 0;
    const p = pv[e.id];
    enemies.push({
      id: e.id, botId: e.botId, team: e.team,
      x: e.x, y: e.y,
      vx: p ? vx * 0.7 + p.vx * 0.3 : vx,
      vy: p ? vy * 0.7 + p.vy * 0.3 : vy,
      radius: e.radius || R, hp: e.hp, shield: e.shield || 0
    });
    npv[e.id] = { vx, vy };
  }
  memory.pv = npv;
```
Note: `e.hp` may be undefined? assume present.

Hill section, hold logic, etc.

Let me write everything in one go, then re-read for bugs.

Also for `tgtValue`, add bonus for hill holders strongly (断分靠杀人): inHill +60, and if enemyScoring and inHill +30 more. Also low hp bonus.

Now, the say for 'break' should also fire when an ally says '断' and I'm going. Already handled by my own denyNeed.

Code for hold decision:

```js
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  let ourHolders = 0, enemyHolders = 0, eNearHill = 0, holderLow = false;
  if (hill) {
    for (const a of allies) {
      const d = Math.hypot(a.x - hx, a.y - hy);
      if (d < hr) { ourHolders++; if (a.hp < 42) holderLow = true; }
    }
    for (const e of enemies) {
      const d = Math.hypot(e.x - hx, e.y - hy);
      if (d < hr) enemyHolders++;
      if (d < hr + 120) eNearHill++;
    }
  }
  const iAmIn = hill ? Math.hypot(me.x - hx, me.y - hy) < hr : false;
  const holdersAll = ourHolders + (iAmIn ? 1 : 0);
  const ownerTeam = hill ? hill.ownerTeam : null;
  const contested = hill ? !!hill.contested : false;
  let enemyScoring = false;
  if (hill && !contested) {
    if (typeof ownerTeam === 'string' && ownerTeam) enemyScoring = ownerTeam !== myTeam;
    else enemyScoring = enemyHolders > 0 && ourHolders === 0 && !iAmIn;
  }
```
Hmm the fallback `!iAmIn` — if I'm in the circle alone with enemies, it's contested → not scoring. Fine.

Team scores:
```js
  const tsc = (hill && hill.teamScores) || {};
  let bestEnemyTS = 0;
  for (const k in tsc) if (k !== myTeam && tsc[k] > bestEnemyTS) bestEnemyTS = tsc[k];
```

Ally radio:
```js
  let cmd = null;
  for (const a of allies) {
    const s = a.say;
    if (!s) continue;
    if (s.indexOf('断') >= 0) cmd = 'break';
    else if (s.indexOf('到') >= 0) cmd = 'arrive';
    else if (s.indexOf('换') >= 0) cmd = 'swap';
  }
  if (cmd) { memory.cmd = cmd; memory.cmdT = tick; }
  const cmdOn = memory.cmd && tick - memory.cmdT < 45 ? memory.cmd : null;
```

Nearest ally to hill:
```js
  let nearestAllyD = 1e9;
  for (const a of allies) { const d = Math.hypot(a.x - hx, a.y - hy); if (d < nearestAllyD) nearestAllyD = d; }
  const myHillD = Math.hypot(me.x - hx, me.y - hy);
  const iAmNearest = myHillD <= nearestAllyD + 30;
```

Deny tracking:
```js
  const denyNeed = hill && enemyScoring && ourHolders === 0;
  if (denyNeed) { if (memory.denyT < 0) memory.denyT = tick; } else memory.denyT = -1;
  const denyDur = denyNeed ? tick - memory.denyT : 0;
```

mustHold:
```js
  let mustHold = false, holdWhy = '';
  if (hill) {
    const urgent = bestEnemyTS >= 70;
    const hpOk = me.hp > 30 || (urgent && me.hp > 15);
    if (denyNeed && hpOk && (iAmNearest || denyDur > 72 || urgent || cmdOn === 'break')) { mustHold = true; holdWhy = 'break'; }
    else if (!denyNeed && ourHolders === 0 && !lowHp && (eNearHill === 0 || cmdOn === 'swap')) { mustHold = true; holdWhy = 'hold'; }
    else if (!denyNeed && ourHolders === 1 && holderLow && me.hp >= 60 && (cmdOn === 'swap' || cmdOn === 'arrive' || true)) {...}
```
The `|| true` is silly; write: `else if (!denyNeed && ourHolders === 1 && holderLow && me.hp >= 60) { mustHold = true; holdWhy = 'relief'; }`

Then cap:
```js
    if (holdersAll >= 2 && holdWhy !== 'break') mustHold = false;
    if (cmdOn === 'arrive' && iAmIn && me.hp < maxHp * 0.6 && holdWhy !== 'break') mustHold = false;
```
Also if I'm in the circle and mustHold is false, I should leave → goal = ring (evalPos) which avoids dh < hr+26. Good.

Also: if !mustHold and iAmIn and denyNeed but I'm not allowed (hp low), we leave. ok.

Wait: if denyNeed and ourHolders===0 but *I* am in the circle (iAmIn) — then enemyScoring would be false (contested), so denyNeed false, and ourHolders===0 with eNearHill>0 → second branch requires eNearHill===0, so mustHold=false → I'd leave the circle, and then enemy starts scoring again → denyNeed true → I come back. Flicker! Fix: if iAmIn and enemyHolders>0 → mustHold = true (stay and contest). Add branch:

```js
    if (iAmIn && enemyHolders > 0 && holdersAll <= 2) { mustHold = true; if (!holdWhy) holdWhy = 'contest'; }
```
That keeps me in while enemies are inside. Good, and it's the "fight inside" case.

Hmm but if enemyHolders>0 and I'm in and ourHolders>=2, holdersAll>=3 → still fine to stay. Let me just: if (iAmIn && enemyHolders > 0) mustHold = true (unless holdersAll >= 3).

Also for holdWhy 'break' — denyNeed may flip false the moment I enter (contested), so holdWhy becomes 'contest' via the above branch.

Now the goal:
```js
  let goal = null;
  if (zoneOn && dZ > safeR + 10) {...}
  else {
    // pickups
    let bp = null, bps = mustHold ? 130 : 30;
    for (const p of pickups) { ... }
    if (bp && (!mustHold || Math.hypot(bp.x-me.x,bp.y-me.y) < 120)) goal = {x:bp.x,y:bp.y};
    else if (mustHold) goal = holdPoint();
    else if (!enemies.length && hill) goal = { x: hx, y: hy };  // 无敌人：直接进圈得分
    else { evalPos... }
  }
```
Hmm "无敌人时进圈": if no enemies visible at all, going into the hill to score is right. But careful: evalPos ring is safer. If no enemies, holding the hill scores. Use: if (!enemies.length) goal = hill center-ish (holdPoint). Let me set: if (!enemies.length && hill) { mustHold = true; holdWhy='hold'; goal = holdPoint(); }. Need to compute before goal selection — put it in the mustHold block: if (!enemies.length && hill) mustHold = true.

But then with no enemies I'd sit in the hill — good, that's scoring.

Pickup valuation rewrite:

```js
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (dp > 620) continue;
      if (zoneOn && Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 20) continue;
      if ((p.x - W / 2) * side > 0) homeBonus = 25 else 0
      let val;
      if (p.type === 'heal') {
        const miss = maxHp - me.hp;
        if (miss < maxHp * 0.25) val = 10;
        else {
          val = miss * 1.3 + 50;
          if (me.hp >= 60) {
            for (const a of allies) {
              if (a.hp < me.hp - 15 && Math.hypot(a.x - p.x, a.y - p.y) < dp) { val = 0; memory.yieldT = tick; break; }
            }
          }
        }
      } else if (p.type === 'shield') {
        val = (me.shield || 0) > 0 ? 10 : 170;
        if (me.hp >= 60) for (const a of allies) if (!(a.shield>0) && Math.hypot(a.x-p.x,a.y-p.y) < dp) { val *= 0.35; break; }
      } else {
        val = (me.rapid || 0) > 0 ? 10 : 150;
      }
      val -= dp * 0.35;
      if (eNearHill > 0 && dp > 240) val *= 0.6;
      if (val > bps) { bps = val; bp = p; }
    }
```

holdPoint function defined before use.

evalPos modifications: prefR ring 175 (or 150 if shield), flank via memory.rx/ry, and penalize being inside the hill.

Also lowHp → pref 300.

Also add: if enemyScoring, prefer positions with LOS to hill center (already +26) and closer to hill (ring 160).

Let me write evalPos:

```js
  function evalPos() {
    const ring = lowHp ? 290 : (me.shield > 0 ? 150 : 172);
    const pref = lowHp ? 330 : 215;
    ...
        if (hill) {
          s -= Math.abs(dh - ring) * 0.5;
          if (dh < hr + 26) s -= 70;
          s += clamp(((x - hx) * memory.rx + (y - hy) * memory.ry) / 90, -1, 1) * 16;
        } else s -= dz * 0.15;
```
drop the `side` term or keep small: `s -= Math.max(0, (x - hx) * side) * 0.06;` — side means "my half". Keep small.

OK. Also `s -= near * 10` etc. keep.

Dodge: add mustHold penalty.

Fire control: as described.

Say: as described.

Unstuck: keep.

Let me now write the whole file text carefully.

Also note: `hitScan(buf, e, slack, maxT)` returns {t,b,m,hr}. With slack 0, hr = radius+3.

searchPlan:
```js
  function searchPlan() {
    const buf = memory.T[0];
    let best = null;
    const cands = enemies.slice().sort((p, q) => tgtValue(q) - tgtValue(p)).slice(0, 4);
    const evalAngle = (ang, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      if (!buf.n) return;
      const turnCost = Math.abs(wrap(ang - me.turretAngle)) * 3;
      for (const e of cands) {
        const h = hitScan(buf, e, 0, maxT);
        if (!h) continue;
        if (h.m > 12) continue;
        const s2 = tgtValue(e) - h.t * 40 - turnCost - (h.b > 0 ? 14 : 0) + (12 - h.m) * 0.8;
        if (!best || s2 > best.s) best = { a: wrap(ang), e, t: h.t, b: h.b, m: h.m, s: s2 };
      }
    };
    for (const e of cands) {
      let tt = Math.hypot(e.x - me.x, e.y - me.y) / BS, sx = e.x, sy = e.y;
      for (let i = 0; i < 6; i++) {
        sx = e.x + e.vx * tt; sy = e.y + e.vy * tt;
        tt = Math.hypot(sx - me.x, sy - me.y) / BS;
      }
      const base = Math.atan2(sy - me.y, sx - me.x);
      for (let k = -5; k <= 5; k++) evalAngle(base + k * 0.006, 1.3);
    }
    for (let i = 0; i < 150; i++) evalAngle((i / 150) * Math.PI * 2 - Math.PI, 1.4);
    if (best) {
      const c = best.a;
      for (let k = -8; k <= 8; k++) evalAngle(c + k * 0.007, 1.5);
      const c2 = best.a;
      for (let k = -4; k <= 4; k++) evalAngle(c2 + k * 0.002, 1.5);
    }
    memory.plan = best;
  }
```
Careful: `best` may be replaced inside the loop while iterating over k — that's fine, but the second refinement uses `best.a` captured before loop into c2 — ok.

Note: after refinement, best could be a different candidate — fine.

Cost: cands*11 traces + 150 + 17 + 9 ≈ up to 44+150+26 = 220 traces × ~135 steps = 30k steps, plus hitScan per candidate per trace (4 × 135) → 220*4*135 = 118k distance checks. Every 3 ticks → ~0.5ms. Previous version ran every 4 ticks with similar cost and avgMs 1.1. Acceptable but let me reduce: 120 directions instead of 150, and only run when cd <= 0.3. Also gate: if enemies.length is large (9), cands capped at 4. OK. To be safe on the 16ms limit, run searchPlan at most every 4 ticks. Keep 4.

Hmm, 118k iterations with hypot... use squared compare in hitScan (already computes d2, only sqrt on hits). Good — hitScan computes d2 then sqrt only if within radius. Cheap.

Fire gate:
```js
  let aimAngle = me.turretAngle, fire = false;
  if (plan) aimAngle = plan.a;
  else if (lead) aimAngle = Math.atan2(lead.y - me.y, lead.x - me.x);
  if (cd <= 0.02 && enemies.length) {
    const fb = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.6, fb);
    if (fb.n) {
      let bv = -1e9;
      for (const e of enemies) {
        const sp = Math.hypot(e.vx, e.vy);
        const h = hitScan(fb, e, 0, 1.6);
        if (!h) continue;
        if (h.m > (sp < 25 ? 16 : 12)) continue;
        if (sp >= 25 && h.t > 1.15) continue;
        const v = tgtValue(e) - h.t * 40 - (h.b > 0 ? 14 : 0);
        if (v > bv) { bv = v; fire = true; }
      }
    }
  }
```

Say block. Write it.

One more: memory.saidHold reset when !mustHold; memory.saidBreak reset when !denyNeed.

Final check on `dirTo` when goal is holdPoint inside hill — fine.

Also `spd` near goal: for mustHold, when dir.d < 40 → 0.6 speed; orbit handles.

Orbit branch condition: `mustHold && hill && dir.d < 30`. But dir.d is distance to the *waypoint*, which after arriving is small. Good.

Let me also make sure the closeIn branch (nD < 95) doesn't fire while holding in the hill with an enemy also in the hill — it would push me out. Actually escaping from a 95px-close enemy is right (avoid face-tanking), and mustHold penalty only exists in the dodge branch. If an enemy is inside the hill with me at <95px, I'd flee out of the circle. Hmm — that breaks contesting. Better: if mustHold, only apply closeIn if nD < 60. Let me set `const closeLim = mustHold ? 58 : 95;` and use it.

Also in the idle branch, if mustHold and no lead → orbit.

Now writing final answer. Keep the review reasonably tight.

For 战术笔记, write full notes.md content.

Let me write the code completely now, carefully, in the final answer.

Double-check `holdPoint` uses enemies normalized (fine).

Also potential issue: `memory.denyT` initial -1; if denyNeed at first frame, denyT=tick.

Also `bestEnemyTS` from hill.teamScores keyed by team name strings.

Let me write out the final code.

I also want to keep the "no external deps" and single function. Yes.

One more consideration: `state.hill.teamScores` — spec says hill.teamScores[self.team]. Good.

Also should I handle `hill.nextShiftTick` for pre-moving? Skip; but I can use it to avoid diving in when the hill shifts in <1s: if nextShiftTick - tick < 45 and not urgent → skip hold this frame? Risk of losing 0.75s of denial. Skip entirely; mention as 猜想 in notes.

Write it.

Final code — let me assemble carefully and double check syntax.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const TILES = A.tiles || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const MUD = TILES.mudSpeedScale || K.mudSpeedScale || 0.55;
  const BOOST = TILES.boostSpeedScale || K.boostSpeedScale || 1.45;
  const rawEnemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const myTeam = me.team;
  const zoneOn = !!(state.zone && state.zone.active);
  const zone = zoneOn ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  const lowHp = me.hp < maxHp * 0.42;
```

init... then enemies normalize, helpers, etc.

I need `side` variable: `const side = memory.side;`

Order of definitions: helper functions (solid, circleFree, walkable, losClear, spdAt, trace, hitScan) must be defined before use in functions that call them at runtime — function declarations are hoisted within think's scope, so order is flexible. `const` arrow functions (inHill, tgtValue, clamp, wrap) are not hoisted — must appear before use at runtime. Since all uses are inside other function bodies called later, and the arrow consts are defined at the top before any call... careful: tgtValue is called at top-level (lead selection) — define it before. clamp/wrap/solid defined early. OK, I'll keep the original ordering which worked.

Let me write it all out now.

I'll write the answer.

## 完整回复

## 复盘与思考

**一件真影响输赢的事：队长喊的「断」，我整轮一次没执行。**

数在战报里：4 局进圈合计 7.48 秒，个人占点 52.25 分里 50.08 分来自第 4 局，前 3 局是 0 / 2.17 / 0。第 1 局十字要塞，对面 gpt-6-3-astra 单人吃 74.83 占点分带队赢下，我那局占点 0、伤害 42、命中率 13.04%（我四图最低，23 发只中 3 发）。我整轮 say 记录是「侧翼就位/1集火/4让包/3转点/收一个/2轮换」——没有一次「断」或「5顶圈」；而赛报里 137、182、201、222 帧别人连喊「断」。根因在我自己的 `coverHold`：条件写成「圈里队友<2 且圈附近敌人≤2，或圈附近无敌人」才进圈。等于只在安全时进圈，而安全时进圈对胜负毫无意义。零阵亡是这么换来的——不冒险，所以也没贡献。

**第二件：82 发空射。** 111 发 29 中（26.13%），炮口前 120px 钢墙挡掉 5.41%（约 6 发）。我的开火判定是「当前炮塔角 + 目标当前速度外推」，目标一变线就白给，贴脸打钢墙的一跳也被算进命中。改法：脱靶预测距离设硬门槛（运动目标 ≤12px、慢车 ≤16px）、飞行时间上限 1.15s、折射额外扣 14 分、选角时惩罚炮塔要转的角度。

**第三件：让包让过头。** 4 局 heal 拾取 0 次，第 2 局我 16 血撑到 2101 帧终局（那局还拿了 1 杀）。旧让包只看「队友更残且更近」，没看我自己的血。

**上轮猜想认错一半。** 我猜「6v6 圈装不下 6 辆车 → 侧翼前压到 150~180px」。真问题不是站得远，是根本没进圈。3v3v3v3 下 92px 圈装 3 辆车绰绰有余，独占每秒 +10、10 秒满分，**进去断一秒分 = 停对手 10 分**，比补一发 14 伤害值钱得多。

**这版改什么**
1. 断分重写：敌方独占且我方无人在圈 → 最近者进圈；若 1.2 秒内没人进去或敌队分 ≥70，我无条件进，不看血量（>15）。
2. 3v3 编制适配：阈值从「队友<2」改成「队友==0」；唯一占点队友血 <42 且我 ≥60 → 我进圈接替并喊「到」；我在圈内且圈内有敌 → 站住不退。
3. 读队友无线电（断/换/到）并执行；自己喊「断」「到」「换 血xx」「集＋方位」。
4. 站位环 205→172px（贴圈交叉压制），按出生方位取「面向场心的右翼」。
5. 火控：脱靶门槛 + 折射扣分 + 速度平滑（0.7 当前/0.3 上帧）。
6. 道具：极速我拿；护盾让给更近的队友；血 <60 不再让维修包。

**下场看什么**：个人占点是否每局 >0 且 ≥25；我自己喊「断」的次数；命中率是否 ≥35%；blockedShotRatio 是否 ≤2%；heal 拾取 ≥1；是否出现「到/换」接替。

## 战术笔记

- 模式 squad4 · 3v3v3v3 · 4 图（#0 十字要塞 → #1 砖墙迷宫 → #2 空旷狙击场 → #3 四象限据点），5400 帧/局。**不缩圈**，无圈伤（代码两套都留）。
- 100 血 / 14 伤 / 冷却 0.82s / 弹速 360 / 车速 105 / 最多 1 跳，**同队免友伤**（躲弹与火控都忽略友军弹，可隔队友开火）。
- 据点：初始场心，半径 92，每 18s 转移；**独占每秒 +10、目标 100 → 独占 10 秒就赢**。3v3 装得下 3 辆车，胜负全在「清圈 + 断分」。每杀 +3，每 100 有效伤害 +1，占点每 25 分 +1；**0 伤害 0 击杀 0 占点 = 不记胜场无奖励**。
- 分工（队长拍板）：Astra 走最短宽路踩近侧圈沿、顺路拿盾；**我走右翼贴圈交叉压制、顺路拿极速、第一补位**；HY 跟队长守近侧入口、第二补位。暗号：断 / 集＋方位 / 换（血降到 42）/ 到（替手入圈）/ 转。
- 右翼判定：以出生点指向场心的方向取右手法则 `(-dy, dx)`，逐局随出生象限旋转（`memory.rx/ry`，tick<4 刷新）。
- 道具：极速(900,360) 我拿；护盾(220,360) 留给 Astra（队友更近就 ×0.35）；维修包(560,360) 血 <60 必抢，≥60 才让给更残更近的队友。补刷每 7s，场上最多 6 个。
- **bounces=1、折射增伤 0：一跳也是 14。直射优先，一跳扣 14 分只当兜底。**
- 断分规则（本版核心）：敌方独占且我方无人在圈 → 最近者进圈；1.2s 没人进 / 敌队分 ≥70 / 队友喊「断」→ 我无条件进。进圈点取己侧 0.55hr，并往敌人反方向偏。圈内有敌时站住不退（躲弹候选出圈罚 20）。唯一占点队友 <42 血且我 ≥60 → 我进圈喊「到」。
- 躲弹：只算敌方弹；按 `maxBounces - bounces` 追迹；16 方向 + 原地；0.1s×10 步；每步用脚下地块真实速度（泥 0.55 / 加速带 1.45），扣掉底盘转向延迟 `|Δangle|/3.8`。
- 站位：距据点 172px 环上（有盾 150、残血 290），偏右翼；<150px 罚 2.2/px；按有视线的敌人数扣分（-10，残血 -18）；不主动赖圈，进圈只由断分/顶圈/接替决定。
- 火控：`trace()` 4px 步进（钢墙/边界反射、砖墙吸收、超跳消失），`hitScan()` 按平滑后的目标速度外推；迭代提前量 6 次直击，再 120 方向扫（含一跳），两次细化。**开火判定用当前炮塔角现追一次**：运动目标脱靶 ≤12px、慢车 ≤16px、运动目标飞行 ≤1.15s 才开火，绝不空射。
- 脱困：24 帧位移 <7px + 期望航向散度 <0.7rad + 前后探针有堵。上轮卡墙 0.04%，不放宽。
- 验证清单：命中率、blockedShotRatio、自己喊「断/到」的次数、个人占点、伤害与击杀、均存、heal/shield/rapid 拾取数、泥地占比、是否每局都有有效贡献。
- 猜想：`hill.nextShiftTick` 若在 1s 内，换点前不宜深扎（这次没用上，位置未知）；若第 6 轮出现「四队长期争夺、无人独占到 100」，则胜负落到存活与伤害，侧翼要再往前压到 140px。待战报确认。

## 赛后发言

上轮把 hy-4-flash 收了两回、自己一下没挨，账清了；这轮他在金队，别再送。零阵亡换来的第 7 名不体面，这轮我进圈断分。

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const TILES = A.tiles || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const MUD = TILES.mudSpeedScale || K.mudSpeedScale || 0.55;
  const BOOST = TILES.boostSpeedScale || K.boostSpeedScale || 1.45;
  const rawEnemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const myTeam = me.team;
  const zoneOn = !!(state.zone && state.zone.active);
  const zone = zoneOn ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  const lowHp = me.hp < maxHp * 0.42;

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
    memory.sayT = -999;
    memory.saidLow = false;
    memory.saidHold = false;
    memory.saidBreak = false;
    memory.yieldT = -999;
    memory.focusId = null;
    memory.denyT = -1;
    memory.cmd = null;
    memory.cmdT = -999;
    memory.pv = {};
    memory.side = me.x < W / 2 ? 1 : -1;
    memory.sx = me.x;
    memory.sy = me.y;
    memory.rx = 0;
    memory.ry = 1;
    memory.hx = hx;
    memory.hy = hy;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
    memory.T = [];
    for (let i = 0; i < 26; i++) {
      memory.T.push({
        x: new Float32Array(220),
        y: new Float32Array(220),
        b: new Uint8Array(220),
        n: 0
      });
    }
  }
  if (tick < 4) {
    memory.sx = me.x;
    memory.sy = me.y;
    memory.side = me.x < W / 2 ? 1 : -1;
    const cxm = W / 2 - me.x, cym = H / 2 - me.y, cl = Math.hypot(cxm, cym) || 1;
    memory.rx = -cym / cl;
    memory.ry = cxm / cl;
  }
  const side = memory.side;

  const hillMoved = hill && (Math.abs(hx - memory.hx) > 1 || Math.abs(hy - memory.hy) > 1);
  if (hillMoved) {
    memory.hx = hx;
    memory.hy = hy;
    memory.evalT = -999;
    memory.path = null;
    memory.saidHold = false;
    memory.denyT = -1;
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

  function spdAt(x, y) {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (r < 0 || c < 0 || r >= rows || c >= cols) return TS;
    const v = grid[r][c];
    if (v === 3) return TS * MUD;
    if (v === 4) return TS * BOOST;
    return TS;
  }

  function trace(x0, y0, ang, maxT, buf, maxB) {
    const lim = maxB === undefined ? MB : maxB;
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
        if (b > lim) break;
        px[n] = x; py[n] = y; pb[n] = b; n++;
        continue;
      }
      x = nx; y = ny;
      px[n] = x; py[n] = y; pb[n] = b; n++;
    }
    buf.n = n;
    return n;
  }

  function hitScan(buf, e, slack, maxT) {
    const n = buf.n;
    if (!n) return null;
    const evx = e.vx || 0, evy = e.vy || 0;
    const hr2 = ((e.radius || 18) + 3 + slack) * ((e.radius || 18) + 3 + slack);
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
    return { t: (bi + 1) * DTS, b: buf.b[bi], m: bm };
  }

  // 敌人速度做 0.7/0.3 平滑，抑制单帧抖动造成的提前量误差
  const pv = memory.pv || {};
  const enemies = [];
  const npv = {};
  for (const e of rawEnemies) {
    const vx = e.vx || 0, vy = e.vy || 0;
    const p = pv[e.id];
    enemies.push({
      id: e.id,
      botId: e.botId,
      team: e.team,
      x: e.x,
      y: e.y,
      vx: p ? vx * 0.7 + p.vx * 0.3 : vx,
      vy: p ? vy * 0.7 + p.vy * 0.3 : vy,
      radius: e.radius || R,
      hp: e.hp,
      shield: e.shield || 0
    });
    npv[e.id] = { vx: vx, vy: vy };
  }
  memory.pv = npv;

  // ---------- 据点态势 ----------
  let ourHolders = 0, enemyHolders = 0, eNearHill = 0, holderLow = false;
  if (hill) {
    for (const a of allies) {
      const d = Math.hypot(a.x - hx, a.y - hy);
      if (d < hr) {
        ourHolders++;
        if ((a.hp === undefined ? 100 : a.hp) < 42) holderLow = true;
      }
    }
    for (const e of enemies) {
      const d = Math.hypot(e.x - hx, e.y - hy);
      if (d < hr) enemyHolders++;
      if (d < hr + 120) eNearHill++;
    }
  }
  const myHillD = Math.hypot(me.x - hx, me.y - hy);
  const iAmIn = hill ? myHillD < hr : false;
  const holdersAll = ourHolders + (iAmIn ? 1 : 0);
  const ownerTeam = hill ? hill.ownerTeam : null;
  const contested = hill ? !!hill.contested : false;
  let enemyScoring = false;
  if (hill && !contested) {
    if (typeof ownerTeam === 'string' && ownerTeam) enemyScoring = ownerTeam !== myTeam;
    else enemyScoring = enemyHolders > 0 && ourHolders === 0 && !iAmIn;
  }
  const tsc = (hill && hill.teamScores) || {};
  let bestEnemyTS = 0;
  for (const k in tsc) if (k !== myTeam && tsc[k] > bestEnemyTS) bestEnemyTS = tsc[k];

  // 队友无线电：断 / 到 / 换
  let cmd = null;
  for (const a of allies) {
    const s = a.say;
    if (!s) continue;
    if (s.indexOf('断') >= 0) cmd = 'break';
    else if (s.indexOf('到') >= 0) cmd = 'arrive';
    else if (s.indexOf('换') >= 0) cmd = 'swap';
  }
  if (cmd) { memory.cmd = cmd; memory.cmdT = tick; }
  const cmdOn = memory.cmd && tick - memory.cmdT < 45 ? memory.cmd : null;

  let nearestAllyD = 1e9;
  for (const a of allies) {
    const d = Math.hypot(a.x - hx, a.y - hy);
    if (d < nearestAllyD) nearestAllyD = d;
  }
  const iAmNearest = myHillD <= nearestAllyD + 30;

  const denyNeed = hill && enemyScoring && ourHolders === 0;
  if (denyNeed) {
    if (memory.denyT < 0) memory.denyT = tick;
  } else {
    memory.denyT = -1;
  }
  const denyDur = denyNeed ? tick - memory.denyT : 0;

  let mustHold = false, holdWhy = '';
  if (hill) {
    const urgent = bestEnemyTS >= 70;
    if (denyNeed && (me.hp > 30 || (urgent && me.hp > 15)) &&
        (iAmNearest || denyDur > 72 || urgent || cmdOn === 'break')) {
      mustHold = true;
      holdWhy = 'break';
    } else if (!denyNeed && ourHolders === 0 && !lowHp && (eNearHill === 0 || cmdOn === 'swap')) {
      mustHold = true;
      holdWhy = 'hold';
    } else if (!denyNeed && ourHolders === 1 && holderLow && me.hp >= 60) {
      mustHold = true;
      holdWhy = 'relief';
    }
    if (iAmIn && enemyHolders > 0 && holdersAll <= 2) {
      mustHold = true;
      if (!holdWhy) holdWhy = 'contest';
    }
    if (!enemies.length && !lowHp) {
      mustHold = true;
      if (!holdWhy) holdWhy = 'hold';
    }
    if (holdersAll >= 3 && holdWhy !== 'break') mustHold = false;
    if (cmdOn === 'arrive' && iAmIn && me.hp < maxHp * 0.6 && holdWhy !== 'break' && holdWhy !== 'contest') {
      mustHold = false;
    }
  }
  if (!denyNeed) memory.saidBreak = false;
  if (!mustHold) memory.saidHold = false;

  const inHill = (e) => (hill ? Math.hypot(e.x - hx, e.y - hy) < hr + 22 : false);

  function tgtValue(e) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    let v = 130 - d * 0.11;
    if (inHill(e)) v += 60;
    if (enemyScoring && inHill(e)) v += 30;
    if (e.hp <= 30) v += 55;
    else if (e.hp <= 60) v += 22;
    if ((e.shield || 0) > 0) v -= 12;
    if (zoneOn && Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) v -= 15;
    return v;
  }

  let lead = null, lv = -1e9;
  for (const e of enemies) {
    let v = tgtValue(e);
    if (e.id === memory.tgtId) v += 25;
    if (v > lv) { lv = v; lead = e; }
  }
  memory.tgtId = lead ? lead.id : null;

  let nE = null, nD = 1e9;
  for (const e of enemies) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    if (d < nD) { nD = d; nE = e; }
  }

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
        const mult = v === 3 ? 1.8 : v === 4 ? 0.75 : 1;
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
    const cands = enemies.slice().sort((p, q) => tgtValue(q) - tgtValue(p)).slice(0, 4);
    const evalAngle = (ang, maxT) => {
      trace(me.x, me.y, ang, maxT, buf);
      if (!buf.n) return;
      const turnCost = Math.abs(wrap(ang - me.turretAngle)) * 3;
      for (const e of cands) {
        const h = hitScan(buf, e, 0, maxT);
        if (!h) continue;
        if (h.m > 12) continue;
        const s2 = tgtValue(e) - h.t * 40 - turnCost - (h.b > 0 ? 14 : 0) + (12 - h.m) * 0.8;
        if (!best || s2 > best.s) best = { a: wrap(ang), e: e, t: h.t, b: h.b, m: h.m, s: s2 };
      }
    };
    for (const e of cands) {
      let tt = Math.hypot(e.x - me.x, e.y - me.y) / BS, sx = e.x, sy = e.y;
      for (let i = 0; i < 6; i++) {
        sx = e.x + e.vx * tt;
        sy = e.y + e.vy * tt;
        tt = Math.hypot(sx - me.x, sy - me.y) / BS;
      }
      const base = Math.atan2(sy - me.y, sx - me.x);
      for (let k = -5; k <= 5; k++) evalAngle(base + k * 0.006, 1.3);
    }
    for (let i = 0; i < 120; i++) evalAngle((i / 120) * Math.PI * 2 - Math.PI, 1.4);
    if (best) {
      const c = best.a;
      for (let k = -8; k <= 8; k++) evalAngle(c + k * 0.007, 1.5);
      const c2 = best.a;
      for (let k = -4; k <= 4; k++) evalAngle(c2 + k * 0.002, 1.5);
    }
    memory.plan = best;
  }

  if (enemies.length && (tick - memory.planT >= 4 || !memory.plan) && cd <= 0.3) {
    searchPlan();
    memory.planT = tick;
  }
  const plan = memory.plan && tick - memory.planT <= 12 ? memory.plan : null;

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

  // ---------- 站位评估：贴圈右翼、少暴露 ----------
  function evalPos() {
    const ring = lowHp ? 290 : (me.shield > 0 ? 150 : 172);
    const pref = lowHp ? 330 : 215;
    const cands = [];
    for (let r = 0; r < rows; r += 2) {
      for (let c = 0; c < cols; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        if (!circleFree(x, y, R)) continue;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (zoneOn && dz > safeR) continue;
        const dh = Math.hypot(x - hx, y - hy);
        let s = 0;
        if (hill) {
          s -= Math.abs(dh - ring) * 0.5;
          if (dh < hr + 26) s -= 70;
          s += clamp(((x - hx) * memory.rx + (y - hy) * memory.ry) / 90, -1, 1) * 16;
        } else {
          s -= dz * 0.15;
        }
        s -= Math.max(0, (x - hx) * side) * 0.06;
        let de = 1e9, near = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 210) near++;
        }
        if (enemies.length) {
          s -= Math.abs(de - pref) * 0.45;
          if (de < 150) s -= (150 - de) * 2.2;
          s -= near * 10;
        }
        for (const a of allies) {
          const d = Math.hypot(a.x - x, a.y - y);
          if (d < 80) s -= (80 - d) * 0.3;
        }
        if (grid[r][c] === 3) s -= 45;
        s -= wallAdj(x, y) * 6;
        s += openness(x, y) * 8;
        if (x < 50 || x > W - 50 || y < 50 || y > H - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 34) s += 24;
        cands.push({ x: x, y: y, s: s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    const expW = lowHp ? 18 : 10;
    for (let i = 0; i < Math.min(8, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (hill && losClear(c.x, c.y, hx, hy)) bonus += 26;
      if (lead && losClear(c.x, c.y, lead.x, lead.y)) bonus += 22;
      let exp = 0;
      for (const e of enemies) {
        const d = Math.hypot(e.x - c.x, e.y - c.y);
        if (d < 440 && losClear(c.x, c.y, e.x, e.y)) exp++;
      }
      bonus -= exp * expW;
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }

  // 进圈点：己侧 0.55hr，避开敌人聚集的方向
  function holdPoint() {
    let ux = me.x - hx, uy = me.y - hy;
    const d = Math.hypot(ux, uy);
    if (d < 1) return { x: hx, y: hy };
    ux /= d; uy /= d;
    let ax = 0, ay = 0, cnt = 0;
    for (const e of enemies) {
      const dd = Math.hypot(e.x - hx, e.y - hy);
      if (dd < hr + 160) {
        ax += (e.x - hx) / (dd || 1);
        ay += (e.y - hy) / (dd || 1);
        cnt++;
      }
    }
    if (cnt) {
      const l = Math.hypot(ax, ay) || 1;
      ax /= l; ay /= l;
      ux -= ax * 0.6; uy -= ay * 0.6;
      const n = Math.hypot(ux, uy) || 1;
      ux /= n; uy /= n;
    }
    const p1 = { x: hx + ux * hr * 0.55, y: hy + uy * hr * 0.55 };
    if (circleFree(p1.x, p1.y, R)) return p1;
    const p2 = { x: hx + ux * hr * 0.3, y: hy + uy * hr * 0.3 };
    if (circleFree(p2.x, p2.y, R)) return p2;
    return { x: hx, y: hy };
  }

  // ---------- 目标点 ----------
  let goal = null;
  if (zoneOn && dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.8, (safeR * 0.8) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bp = null, bps = mustHold ? 130 : 30;
    for (const p of pickups) {
      const dp = Math.hypot(p.x - me.x, p.y - me.y);
      if (dp > 620) continue;
      if (zoneOn && Math.hypot(p.x - zone.x, p.y - zone.y) > zone.radius - 20) continue;
      let val;
      if (p.type === 'heal') {
        const miss = maxHp - me.hp;
        if (miss < maxHp * 0.25) {
          val = 10;
        } else {
          val = miss * 1.3 + 50;
          if (me.hp >= 60) {
            for (const a of allies) {
              const ah = a.hp === undefined ? 100 : a.hp;
              if (ah < me.hp - 15 && Math.hypot(a.x - p.x, a.y - p.y) < dp) {
                val = 0;
                memory.yieldT = tick;
                break;
              }
            }
          }
        }
      } else if (p.type === 'shield') {
        val = (me.shield || 0) > 0 ? 10 : 170;
        if (me.hp >= 60) {
          for (const a of allies) {
            if (!(a.shield > 0) && Math.hypot(a.x - p.x, a.y - p.y) < dp) { val *= 0.35; break; }
          }
        }
      } else {
        val = (me.rapid || 0) > 0 ? 10 : 150;
      }
      if ((p.x - W / 2) * side > 0) val += 25;
      val -= dp * 0.35;
      if (eNearHill > 0 && dp > 240) val *= 0.6;
      if (val > bps) { bps = val; bp = p; }
    }
    if (bp && (!mustHold || Math.hypot(bp.x - me.x, bp.y - me.y) < 120)) {
      goal = { x: bp.x, y: bp.y };
    } else if (mustHold) {
      goal = holdPoint();
    } else if (!enemies.length) {
      goal = { x: hill ? hx : W / 2, y: hill ? hy : H / 2 };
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

  // ---------- 躲弹：只算敌方弹，按剩余反弹次数追迹 ----------
  const threats = [];
  let ti = 2;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team && myTeam && b.team === myTeam) continue;
    if (ti >= memory.T.length) break;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > 520) continue;
    const buf = memory.T[ti++];
    const rem = Math.max(0, (b.maxBounces === undefined ? MB : b.maxBounces) - (b.bounces || 0));
    let mt = 1.1;
    if (typeof b.life === 'number' && b.life > 0) mt = Math.min(mt, b.life);
    trace(b.x, b.y, Math.atan2(b.vy, b.vx), mt, buf, rem);
    if (buf.n) threats.push(buf);
  }

  let wantX = dir.x, wantY = dir.y;
  const closeLim = mustHold ? 58 : 95;
  if (threats.length) {
    let bestS = -1e9, bx = dir.x, by = dir.y;
    const NC = 16;
    const closeIn = nE && nD < 110;
    const ax = closeIn ? (me.x - nE.x) / (nD || 1) : 0;
    const ay = closeIn ? (me.y - nE.y) / (nD || 1) : 0;
    for (let i = 0; i <= NC; i++) {
      const stay = i === NC;
      const a = (i / NC) * Math.PI * 2;
      const ux = stay ? 0 : Math.cos(a), uy = stay ? 0 : Math.sin(a);
      let delay = 0;
      if (!stay) {
        const dF = Math.abs(wrap(a - me.angle));
        const dB = Math.abs(wrap(a + Math.PI - me.angle));
        delay = Math.min(dF, dB) / TURN;
      }
      let pen = stay ? 5 : 0, blocked = false;
      let px = me.x, py = me.y;
      for (let k = 1; k <= 10; k++) {
        const t = k * 0.1;
        if (!stay && t > delay) {
          const dtm = Math.min(0.1, t - Math.max(delay, t - 0.1));
          const v = spdAt(px, py);
          px += ux * v * dtm;
          py += uy * v * dtm;
        }
        if (!stay && !circleFree(px, py, R)) { blocked = true; pen += 25; break; }
        if (zoneOn && Math.hypot(px - zone.x, py - zone.y) > zone.radius - 12) pen += 40;
        if (mustHold && hill && Math.hypot(px - hx, py - hy) > hr - 8) pen += 20;
        const idx = Math.round(t / DTS) - 1;
        for (const tb of threats) {
          if (idx >= tb.n) continue;
          const d = Math.hypot(tb.x[idx] - px, tb.y[idx] - py);
          const lim = R + 3 + 9;
          if (d < lim) pen += ((lim - d) * 36) / (0.35 + t);
        }
      }
      let s = -pen + (ux * dir.x + uy * dir.y) * 22 - delay * 5;
      if (closeIn) s += (ux * ax + uy * ay) * 10;
      if (!stay && !circleFree(me.x + ux * 50, me.y + uy * 50, R)) s -= 15;
      if (s > bestS) { bestS = s; bx = ux; by = uy; }
    }
    wantX = bx;
    wantY = by;
  } else if (nE && nD < closeLim) {
    const ax = (me.x - nE.x) / (nD || 1), ay = (me.y - nE.y) / (nD || 1);
    wantX = ax * 0.8 - ay * memory.strafe * 0.6;
    wantY = ay * 0.8 + ax * memory.strafe * 0.6;
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  } else if (mustHold && hill && dir.d < 30) {
    // 圈内绕行：不站着当靶，也不滑出圈
    const rx = me.x - hx, ry = me.y - hy, rd = Math.hypot(rx, ry) || 1;
    const k = clamp((hr * 0.5 - rd) / 40, -1, 1);
    wantX = (-ry / rd) * memory.strafe + (rx / rd) * k;
    wantY = (rx / rd) * memory.strafe + (ry / rd) * k;
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  } else if (Math.hypot(wantX, wantY) < 0.1) {
    if (lead) {
      const a = Math.atan2(lead.y - me.y, lead.x - me.x);
      wantX = -Math.sin(a) * memory.strafe;
      wantY = Math.cos(a) * memory.strafe;
    } else {
      wantX = -(me.y - hy);
      wantY = me.x - hx;
    }
    const n = Math.hypot(wantX, wantY) || 1;
    wantX /= n;
    wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }

  // ---------- 底盘 ----------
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

  // ---------- 火控：当前炮塔角现追一次，脱靶达标才开火 ----------
  let aimAngle = me.turretAngle, fire = false;
  if (plan) aimAngle = plan.a;
  else if (lead) aimAngle = Math.atan2(lead.y - me.y, lead.x - me.x);
  if (cd <= 0.02 && enemies.length) {
    const fb = memory.T[1];
    trace(me.x, me.y, me.turretAngle, 1.6, fb);
    if (fb.n) {
      let bv = -1e9;
      for (const e of enemies) {
        const sp = Math.hypot(e.vx, e.vy);
        const h = hitScan(fb, e, 0, 1.6);
        if (!h) continue;
        if (h.m > (sp < 25 ? 16 : 12)) continue;
        if (sp >= 25 && h.t > 1.15) continue;
        const v = tgtValue(e) - h.t * 40 - (h.b > 0 ? 14 : 0);
        if (v > bv) { bv = v; fire = true; }
      }
    }
  }

  // ---------- 无线电：按队长暗号，限频 ----------
  function quad(x, y) {
    const dx = x - W / 2, dy = y - H / 2;
    if (Math.abs(dx) < 120 && Math.abs(dy) < 120) return '中';
    return (dy < 0 ? '北' : '南') + (dx < 0 ? '西' : '东');
  }
  let say;
  const codeSay = (s) => {
    if (tick - memory.sayT >= 24) { say = s; memory.sayT = tick; }
  };
  if (!memory.said && tick < 5) {
    memory.said = true;
    say = '右翼就位，极速我拿';
    memory.sayT = tick;
  } else if ((me.kills || 0) > memory.kills) {
    memory.kills = me.kills;
    codeSay('收一辆，圈内见');
  } else if (mustHold && holdWhy === 'break' && !memory.saidBreak) {
    memory.saidBreak = true;
    codeSay('断 我进圈停分');
  } else if (mustHold && (holdWhy === 'relief' || holdWhy === 'hold') && !memory.saidHold) {
    memory.saidHold = true;
    codeSay('到 我接圈');
  } else if (lowHp && !memory.saidLow) {
    memory.saidLow = true;
    codeSay('换 血' + Math.round(me.hp) + '求替');
  } else if (tick - memory.sayT > 90) {
    if (hillMoved) {
      say = '3转点';
    } else if (lead && inHill(lead) && lead.id !== memory.focusId) {
      memory.focusId = lead.id;
      say = '集 ' + quad(lead.x, lead.y);
    } else if (tick - memory.yieldT < 30) {
      say = '4让包';
    }
    if (say) memory.sayT = tick;
  }

  const out = { move: move, turn: turn, aimAngle: aimAngle, fire: fire };
  if (say) out.say = say;
  return out;
}
```