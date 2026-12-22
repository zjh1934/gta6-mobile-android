// r147：用 Node 内置 assert 真跑 assets/save_data.js 的纯逻辑（CI 门禁，非等价复算）
const fs = require('fs'), assert = require('assert'), vm = require('vm'), path = require('path');
const P = path.join(__dirname, '..', 'android_app', 'app', 'src', 'main', 'assets', 'save_data.js');
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(P, 'utf8'), ctx);
const S = ctx.window.GTA6_SAVE;
let n = 0;
function t(name, fn) { try { fn(); n++; console.log('PASS ' + name); } catch (e) { console.log('FAIL ' + name + ' | ' + e.message); process.exitCode = 1; } }

t('S01 schema/key/事件白名单确定性', () => {
  assert.strictEqual(S.SCHEMA, 1);
  assert.strictEqual(S.KEY, 'gta6_mobile_save_v1');
  assert.deepEqual(S.EVENTS, ['coin_pickup','dye','melee_hit','target_down','mission_advance','game_over']);
  assert.deepEqual(S.TIERS, ['LOW','MEDIUM','HIGH','ULTRA']);
});
t('S02 defaults 全字段且 HP 满', () => {
  const d = S.defaults();
  assert.strictEqual(d.v, 1); assert.strictEqual(d.hp, 100);
  assert.strictEqual(d.score, 0); assert.strictEqual(d.money, 0);
  assert.deepEqual(d.wardrobe, {upper:true,lower:true,hair:true});
  assert.deepEqual(d.pos, {x:0,z:0});
});
t('S03 合法档往返不变（sanitize 幂等）', () => {
  const s = S.defaults(); s.score = 120; s.money = 45; s.tier = 'HIGH'; s.pos = {x:12,z:-7};
  const o = S.sanitize(s);
  assert.strictEqual(o.score, 120); assert.strictEqual(o.money, 45);
  assert.strictEqual(o.tier, 'HIGH'); assert.deepEqual(o.pos, {x:12,z:-7});
  assert.deepEqual(S.sanitize(o), o);
});
t('S04 坏档：v 不符 / null / 字符串 / 数组 一律丢弃', () => {
  assert.strictEqual(S.sanitize(null), null);
  assert.strictEqual(S.sanitize('x'), null);
  assert.strictEqual(S.sanitize([]), null);
  assert.strictEqual(S.sanitize({v:2,score:9}), null);
  assert.strictEqual(S.sanitize({}), null);
});
t('S05 限幅：NaN/负/超上限/字符串回落默认', () => {
  const o = S.sanitize({v:1, score:NaN, money:-9, bag:1e9, hits:'7', hp:999,
                        missionIdx:99, step:99, tier:'BOGUS', deaths:-1});
  assert.strictEqual(o.score, 0); assert.strictEqual(o.money, 0);
  assert.strictEqual(o.bag, 999); assert.strictEqual(o.hits, 0);
  assert.strictEqual(o.hp, 100); assert.strictEqual(o.missionIdx, 1);
  assert.strictEqual(o.step, 2); assert.strictEqual(o.tier, 'MEDIUM');
  assert.strictEqual(o.deaths, 0);
});
t('S06 位置钳制到 ±400', () => {
  const o = S.sanitize({v:1,pos:{x:99999,z:-99999}});
  assert.deepEqual(o.pos, {x:400,z:-400});
  const p = S.sanitize({v:1,pos:{x:NaN,z:null}});
  assert.deepEqual(p.pos, {x:0,z:0});
});
t('S07 coin_pickup 加 5 金币 5 分', () => {
  const o = S.applyEvent(S.defaults(), 'coin_pickup');
  assert.strictEqual(o.money, 5); assert.strictEqual(o.score, 5);
});
t('S08 dye 扣 10 且不会扣成负', () => {
  const s = S.defaults(); s.money = 5;
  assert.strictEqual(S.applyEvent(s, 'dye').money, 0);
});
t('S09 melee_hit / target_down / mission_advance 增量正确', () => {
  const a = S.applyEvent(S.defaults(), 'melee_hit', 15);
  assert.strictEqual(a.hits, 1); assert.strictEqual(a.score, 15);
  const b = S.applyEvent(a, 'target_down', 15);
  assert.strictEqual(b.money, 3); assert.strictEqual(b.bag, 1); assert.strictEqual(b.score, 30);
  const c = S.applyEvent(b, 'mission_advance', 10);
  assert.strictEqual(c.score, 40); assert.strictEqual(c.step, 1);
});
t('S10 game_over 记 1 次死亡、HP 归零', () => {
  const o = S.applyEvent(S.defaults(), 'game_over');
  assert.strictEqual(o.deaths, 1); assert.strictEqual(o.hp, 0);
});
t('S11 未知事件不改状态（不信任外部输入）', () => {
  const s = S.defaults();
  assert.deepEqual(S.applyEvent(s, 'hack'), s);
});
t('S12 applyEvent 不修改入参（返回副本）', () => {
  const s = S.defaults(); const o = S.applyEvent(s, 'coin_pickup');
  assert.strictEqual(s.money, 0); assert.strictEqual(o.money, 5);
});
t('S13 onRestart 保留进度但 HP 满、位置归零', () => {
  const s = S.defaults(); s.money = 55; s.score = 200; s.bag = 3;
  s.missionIdx = 1; s.hp = 0; s.deaths = 2; s.pos = {x:80,z:20};
  const o = S.onRestart(s);
  assert.strictEqual(o.money, 55); assert.strictEqual(o.score, 200);
  assert.strictEqual(o.bag, 3); assert.strictEqual(o.missionIdx, 1);
  assert.strictEqual(o.deaths, 2);
  assert.strictEqual(o.hp, 100); assert.strictEqual(o.pos.x, 0); assert.strictEqual(o.pos.z, 0);
});
t('S14 onRestart 对坏档降级为全新档', () => {
  assert.deepEqual(S.onRestart(null), S.defaults());
});
t('S15 onReset 清档', () => {
  const s = S.defaults(); s.money = 999;
  assert.deepEqual(S.onReset(), S.defaults());
});
t('S16 连续事件链（4拾币20 -染10 +倒地3 =13 金币；20+15+15+10=60 分）', () => {
  let s = S.defaults();
  for (let i=0;i<4;i++) s = S.applyEvent(s, 'coin_pickup');
  s = S.applyEvent(s, 'dye');
  s = S.applyEvent(s, 'melee_hit', 15);
  s = S.applyEvent(s, 'target_down', 15);
  s = S.applyEvent(s, 'mission_advance', 10);
  assert.strictEqual(s.money, 13); assert.strictEqual(s.score, 60);
  assert.strictEqual(s.hits, 1); assert.strictEqual(s.bag, 1); assert.strictEqual(s.step, 1);
});
console.log('SAVE_TEST cases=' + n + ' ' + (process.exitCode ? 'FAIL' : 'PASS'));
