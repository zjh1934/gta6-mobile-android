// r148：Node 内置 assert 真跑 combat_sys.js + save_data.js 事件映射（CI 门禁，非等价复算）
const fs = require('fs'), assert = require('assert'), vm = require('vm'), path = require('path');
const A = path.join(__dirname, '..', 'android_app', 'app', 'src', 'main', 'assets');
const ctx = { window: {}, console, JSON, Math, isFinite }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(A, 'save_data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(A, 'combat_sys.js'), 'utf8'), ctx);
const S = ctx.window.GTA6_SAVE, C = ctx.window.GTA6_COMBAT_SYS;
let n = 0, f = 0;
function t(name, fn) { try { fn(); n++; console.log('PASS ' + name); } catch (e) { f++; console.log('FAIL ' + name + ' | ' + e.message); process.exitCode = 1; } }

t('C01 defaults', () => { const d = C.defaults(); assert.strictEqual(d.player_atk_cd, 0); assert.strictEqual(d.enemy_hitstop, 0); });
t('C02 玩家近战：超程不命中', () => { const r = C.playerMelee(C.defaults(), 3.0, 2.5, 34, 100, 0.25); assert.strictEqual(r.hit, false); assert.strictEqual(r.blocked_cd, false); });
t('C03 玩家近战：命中扣血+硬直+CD', () => { const r = C.playerMelee(C.defaults(), 2.0, 2.5, 34, 100, 0.25); assert.strictEqual(r.hit, true); assert.strictEqual(r.hp, 66); assert.strictEqual(r.state.enemy_hitstop, 0.25); assert.ok(r.state.player_atk_cd > 0); });
t('C04 玩家近战：CD 内再次出手被拦', () => { const a = C.playerMelee(C.defaults(), 2.0, 2.5, 34, 100, 0.25); const b = C.playerMelee(a.state, 2.0, 2.5, 34, 100, 0.25); assert.strictEqual(b.hit, false); assert.strictEqual(b.blocked_cd, true); });
t('C05 玩家近战：CD 走完后可再命中', () => { let s = C.playerMelee(C.defaults(), 2.0, 2.5, 34, 100, 0.25).state; for (let i = 0; i < 20; i++) s = C.tick(s, 0.05, {}).state; const r = C.playerMelee(s, 2.0, 2.5, 34, 100, 0.25); assert.strictEqual(r.hit, true); });
t('C06 击杀：hp 归零 kill=true', () => { const r = C.playerMelee(C.defaults(), 1.0, 2.5, 34, 20, 0.25); assert.strictEqual(r.kill, true); assert.strictEqual(r.hp, 0); });
t('C07 敌人攻击：前摇未到不出伤害', () => { let s = C.defaults(); let dmg = 0; for (let i = 0; i < 3; i++) { const r = C.enemyAttack(s, 0.05, { windup_s: 0.3, period_s: 1.0, damage: 8 }); s = r.state; if (r.damage) dmg += r.damage; } assert.strictEqual(dmg, 0); assert.ok(s.enemy_windup > 0); });
t('C08 敌人攻击：前摇满出伤害并进 CD', () => { let s = C.defaults(); let dmg = 0; for (let i = 0; i < 20; i++) { const r = C.enemyAttack(s, 0.05, { windup_s: 0.3, period_s: 1.0, damage: 8 }); s = r.state; if (r.damage) dmg += r.damage; } assert.strictEqual(dmg, 8); assert.ok(s.enemy_atk_cd > 0); });
t('C09 硬直打断前摇且不出伤害', () => { let s = C.defaults(); for (let i = 0; i < 4; i++) s = C.enemyAttack(s, 0.05, { windup_s: 0.3, period_s: 1.0, damage: 8 }).state; s.enemy_hitstop = 0.25; const r = C.enemyAttack(s, 0.05, { windup_s: 0.3, period_s: 1.0, damage: 8 }); assert.strictEqual(r.damage, null); assert.strictEqual(r.state.enemy_windup, 0); });
t('C10 tick: dt 非数值时状态不变（NaN 不污染状态）', () => { const s = C.tick(C.defaults(), NaN, {}).state; assert.strictEqual(C.tick({...C.defaults(),player_atk_cd:0.2},NaN,{}).state.player_atk_cd,0.2); const s2 = C.tick({ ...C.defaults(), enemy_hitstop: 0.1 }, 5, {}).state; assert.strictEqual(s2.enemy_hitstop, 0); });
t('C11 saveEvents 与 SAVE 白名单逐项一致', () => {
  assert.deepEqual(C.saveEvents('melee', true, false), [['melee_hit', 15]]);
  assert.deepEqual(C.saveEvents('melee', true, true), [['melee_hit', 15], ['target_down', 15]]);
  assert.deepEqual(C.saveEvents('game_over', false, false), [['game_over', 0]]);
  C.saveEvents('melee', true, true).concat(C.saveEvents('game_over', 0, 0)).forEach(([e]) => assert.ok(S.EVENTS.indexOf(e) >= 0, e));
  assert.deepEqual(C.saveEvents('other', true, true), []);
});
t('C12 存档事件真实写入并限幅', () => {
  let st = S.defaults();
  st = S.applyEvent(st, 'melee_hit', 15); st = S.applyEvent(st, 'target_down', 15);
  assert.strictEqual(st.hits, 1); assert.strictEqual(st.bag, 1); assert.strictEqual(st.score, 30);
  // 金币不足染色仍扣到 0 不为负
  st = S.applyEvent(S.defaults(), 'dye'); assert.strictEqual(st.money, 0);
  for (let i = 0; i < 100000; i++) st = S.applyEvent(st, 'melee_hit', 1e9);
  assert.ok(st.hits <= C.LIMITS.hits && st.score <= C.LIMITS.score);
});
t('C13 纯函数无副作用（输入不被修改）', () => { const s = C.defaults(); C.playerMelee(s, 1, 2.5, 34, 100, 0.25); C.enemyAttack(s, 0.1, { windup_s: 0.2, period_s: 1, damage: 8 }); assert.deepEqual(s, C.defaults()); });
console.log(`r148 combat: ${n} passed, ${f} failed`);
