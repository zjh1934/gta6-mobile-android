// r147 存档纯逻辑：无 DOM 依赖，可被 Node 直接 require 式加载并真跑单测
// 对应《小猪奇奇》5.2.2 背包逻辑 / 7.1.2 金币系统逻辑最终版 / 7.1.1 界面最终版
window.GTA6_SAVE = (function () {
  var SCHEMA = 1;
  var KEY = 'gta6_mobile_save_v1';
  var LIMITS = { score: 1000000, money: 1000000, bag: 999, hits: 1000000,
                 hp: 100, missionIdx: 1, step: 2, pos: 400, dye: 5 };
  var TIERS = ['LOW', 'MEDIUM', 'HIGH', 'ULTRA'];
  var EVENTS = ['coin_pickup', 'dye', 'melee_hit', 'target_down', 'mission_advance', 'game_over'];
  function defaults() {
    return { v: SCHEMA, score: 0, money: 0, bag: 0, hits: 0, hp: LIMITS.hp,
             missionIdx: 0, step: 0, tier: 'MEDIUM',
             wardrobe: { upper: true, lower: true, hair: true },
             dyes: { upper: 0, lower: 0, hair: 0 }, pos: { x: 0, z: 0 },
             deaths: 0, savedAt: 0 };
  }
  // 限幅：非有限数/负/越界一律回落默认；v 不符视为坏档返回 null（丢弃而非信任）
  function num(v, def, max) {
    if (typeof v !== 'number' || !isFinite(v) || v < 0) return def;
    return Math.min(Math.floor(v), max);
  }
  function sanitize(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== SCHEMA) return null;
    var d = defaults(), o = {};
    o.v = SCHEMA;
    o.score = num(raw.score, 0, LIMITS.score);
    o.money = num(raw.money, 0, LIMITS.money);
    o.bag = num(raw.bag, 0, LIMITS.bag);
    o.hits = num(raw.hits, 0, LIMITS.hits);
    o.deaths = num(raw.deaths, 0, LIMITS.bag);
    o.hp = num(raw.hp, d.hp, LIMITS.hp);
    o.missionIdx = num(raw.missionIdx, 0, LIMITS.missionIdx);
    o.step = num(raw.step, 0, LIMITS.step);
    o.tier = TIERS.indexOf(raw.tier) >= 0 ? raw.tier : d.tier;
    o.wardrobe = {}; o.dyes = {};
    ['upper', 'lower', 'hair'].forEach(function (k) {
      o.wardrobe[k] = !!(raw.wardrobe && raw.wardrobe[k]);
      o.dyes[k] = num(raw.dyes && raw.dyes[k], 0, LIMITS.dye);
    });
    o.pos = { x: clampPos(raw.pos && raw.pos.x), z: clampPos(raw.pos && raw.pos.z) };
    o.savedAt = num(raw.savedAt, 0, 9999999999);
    return o;
  }
  function clampPos(v) {
    if (typeof v !== 'number' || !isFinite(v)) return 0;
    return Math.max(-LIMITS.pos, Math.min(LIMITS.pos, v));
  }
  // 事件驱动：仅认白名单事件，幂等边界由调用方保证；返回新的状态副本
  function applyEvent(s, ev, n) {
    if (EVENTS.indexOf(ev) < 0) return s;
    var o = JSON.parse(JSON.stringify(s)), k = num(n, 0, LIMITS.score);
    if (ev === 'coin_pickup') { o.money += 5; o.score += 5; }
    else if (ev === 'dye') { o.money = Math.max(0, o.money - 10); }
    else if (ev === 'melee_hit') { o.hits += 1; o.score += k; }
    else if (ev === 'target_down') { o.money += 3; o.bag += 1; o.score += k; }
    else if (ev === 'mission_advance') { o.score += k; o.step += 1; }
    else if (ev === 'game_over') { o.deaths += 1; o.hp = 0; }
    return sanitize(o) || defaults();
  }
  // 重开：保留金币/分数/背包/衣橱/任务进度，HP 回满、位置回出生点（不清档）
  function onRestart(s) {
    var o = sanitize(s) || defaults();
    o.hp = LIMITS.hp; o.pos = { x: 0, z: 0 };
    return o;
  }
  function onReset() { return defaults(); }
  return { SCHEMA: SCHEMA, KEY: KEY, LIMITS: LIMITS, TIERS: TIERS, EVENTS: EVENTS,
           defaults: defaults, sanitize: sanitize, applyEvent: applyEvent,
           onRestart: onRestart, onReset: onReset };
})();
