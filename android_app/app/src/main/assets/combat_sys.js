// r148 战斗系统纯逻辑：玩家攻击 CD / 敌人攻击前摇与受击硬直 / 存档事件映射
// 无 DOM、无 THREE 依赖，可被 Node 直接加载跑真单测（对应《小猪奇奇》5.1.1 战斗逻辑）
window.GTA6_COMBAT_SYS = (function () {
  var LIMITS = { score: 1000000, money: 1000000, bag: 999, hits: 1000000, hp: 100 };
  function num(v, def, max) {
    if (typeof v !== 'number' || !isFinite(v) || v < 0) return def;
    return Math.min(Math.floor(v), max);
  }
  function defaults() {
    return { player_atk_cd: 0, enemy_hitstop: 0, enemy_windup: 0,
             enemy_atk_cd: 0, enemy_shot_cd: 0, downed: 0 };
  }
  // 状态推进：返回 { events:[...], state:副本 }；只有事件驱动数值，调用方负责渲染
  function tick(s, dt, cfg) {
    var o = JSON.parse(JSON.stringify(s));
    var ev = [];
    if (typeof dt !== 'number' || !isFinite(dt) || dt < 0) return { events: ev, state: o };
    dt = Math.min(dt, 0.1);
    o.player_atk_cd = Math.max(0, o.player_atk_cd - dt);
    if (o.enemy_hitstop > 0) o.enemy_hitstop = Math.max(0, o.enemy_hitstop - dt);
    return { events: ev, state: o };
  }
  // 敌人攻击：前摇 windup 后才出伤害，硬直期间打不断则命中
  function enemyAttack(s, dt, params) {
    var o = JSON.parse(JSON.stringify(s));
    var windup = params.windup_s, period = params.period_s, dmg = params.damage;
    var dmgEvt = null;
    if (typeof dt !== 'number' || !isFinite(dt) || dt < 0) return { state: o, damage: null };
    dt = Math.min(dt, 0.1);
    // r148：冷却只在本函数内推进（防每帧多次调用导致冷却加速）；攻击段每帧一次
    if (o.enemy_atk_cd > 0) o.enemy_atk_cd = Math.max(0, o.enemy_atk_cd - dt);
    if (o.enemy_hitstop > 0) {
      o.enemy_windup = 0;
      return { state: o, events: [], blocked: true, damage: null };
    } else if (o.enemy_atk_cd <= 0) {
      o.enemy_windup += dt;
      if (o.enemy_windup >= windup) { o.enemy_windup = 0; o.enemy_atk_cd = period; dmgEvt = dmg; } // 前摇满开火
    }
    return { state: o, events: dmgEvt !== null ? ['enemy_attack_fire'] : [], blocked: false, damage: dmgEvt };
  }
  // 玩家近战：CD 内不出手；命中返回事件，击杀返回 kill 事件（掉落由调用方按配置结算）
  function playerMelee(s, dist, range, dmg, hp, hitstop) {
    var o = JSON.parse(JSON.stringify(s));
    if (o.player_atk_cd > 0 || dist > range) return { state: o, hit: false, kill: false, blocked_cd: o.player_atk_cd > 0 };
    o.player_atk_cd = 0.45;
    var nh = Math.max(0, hp - dmg);
    o.enemy_hitstop = hitstop; o.enemy_windup = 0;
    return { state: o, hit: true, kill: nh <= 0, hp: nh };
  }
  // 存档事件映射：与 GameState 的 applyEvent 白名单逐项对齐
  function saveEvents(kind, hit, kill) {
    var ev = [];
    if (kind === 'melee') { if (hit) ev.push(['melee_hit', 15]); if (kill) ev.push(['target_down', 15]); }
    else if (kind === 'game_over') ev.push(['game_over', 0]);
    return ev;
  }
  return { defaults: defaults, tick: tick, enemyAttack: enemyAttack,
           playerMelee: playerMelee, saveEvents: saveEvents, LIMITS: LIMITS };
})();
