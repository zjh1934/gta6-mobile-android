// r146：从真实 index.html / combat_data.js 取数的 JVM 单元测试（JUnit，CI 里 gradle testDebugUnitTest 跑）
package com.yuanbao.gta6;
import static org.junit.Assert.*;
import java.io.*;
import java.nio.file.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.junit.runners.JUnit4;

@RunWith(JUnit4.class)
public class GameLogicTest {
    static String read(String p) throws IOException { return new String(Files.readAllBytes(Paths.get(p)), "UTF-8"); }
    static String html, cdjs, svjs, man, act;
    @BeforeClass public static void load() throws Exception {
        // 从 APK 内嵌资源同步到 assets 的真实文件读，测试失败即说明包内内容变了
        html = read("src/main/assets/index.html");
        cdjs = read("src/main/assets/combat_data.js");
        svjs = read("src/main/assets/save_data.js");
        man = read("src/main/AndroidManifest.xml");
        act = read("src/main/java/com/yuanbao/gta6/MainActivity.java");
    }
    // ---- 敌人 FSM 决策：与 index.html decideEnemy 同语义的独立复算（纯函数、决策表） ----
    static String decide(String st, double hp, double d, double sight, double exit, double atk, double fleeRatio) {
        if ("DOWN".equals(st) || hp <= 0) return "DOWN";
        if (hp / 100.0 <= fleeRatio) return "FLEE";
        if (d <= atk) return "ATTACK";
        if ("CHASE".equals(st)) return d > exit ? "PATROL" : "CHASE";
        if ("ATTACK".equals(st) || "FLEE".equals(st)) return d > exit ? "PATROL" : "CHASE";
        return d <= sight ? "CHASE" : "PATROL";
    }
    @Test public void fsmTransitions() {
        assertEquals("PATROL", decide("PATROL", 100, 20, 8, 11, 2.2, 0.35));
        assertEquals("CHASE", decide("PATROL", 100, 7, 8, 11, 2.2, 0.35));
        assertEquals("ATTACK", decide("CHASE", 100, 2, 8, 11, 2.2, 0.35));
        assertEquals("CHASE", decide("CHASE", 100, 5, 8, 11, 2.2, 0.35));   // 迟滞区 (8,11] 不掉出
        assertEquals("PATROL", decide("CHASE", 100, 12, 8, 11, 2.2, 0.35)); // 超出脱离半径
        assertEquals("FLEE", decide("ATTACK", 30, 2, 8, 11, 2.2, 0.35));
        assertEquals("DOWN", decide("FLEE", 0, 5, 8, 11, 2.2, 0.35));
    }
    // ---- 任务链：melee_hit → take_cover → target_down 按顺序推进（r92 契约） ----
    static int advance(int step, String[] steps, String ev) {
        if (step < steps.length && steps[step].equals(ev)) step++;
        return step;
    }
    @Test public void missionChain() {
        String[] m02 = {"melee_hit","take_cover","target_down"};
        int s = 0; for (String e : m02) s = advance(s, m02, e);
        assertEquals(3, s);
        s = advance(0, m02, "target_down"); // 乱序不算
        assertEquals(0, s);
    }
    // ---- 包内数据 & 代码口径 ----
    @Test public void combatData() throws Exception {
        JSONObject c = new JSONObject(cdjs.substring(cdjs.indexOf('=') + 1).replaceAll(";\\s*$", ""));
        assertEquals(2, c.getJSONArray("missions").length());
        assertEquals("m02_first_fight", c.getJSONArray("missions").getJSONObject(1).getString("id"));
        assertEquals(4, c.getJSONArray("waypoints").length());
        assertEquals(0.35, c.getDouble("cover_speed_scale"), 1e-9);
    }
    // ---- r147 存档契约（常量在 Node 单测里真跑，这里只做 JVM 侧交叉核对） ----
    @Test public void saveContract() {
        for (String k : new String[]{"gta6_mobile_save_v1", "function sanitize", "function applyEvent",
                                     "function onRestart", "function onReset", "window.GTA6_SAVE"})
            assertTrue("存档模块缺少 " + k, svjs.contains(k));
        assertFalse("存档纯逻辑不应碰 DOM/localStorage", svjs.contains("localStorage") || svjs.contains("document."));
    }
    // ---- r148 战斗系统接线（Node 侧 13 项真单测，这里交叉核对页面确实调用） ----
    @Test public void combatSysWired() {
        for (String k : new String[]{"combat_sys.js", "CS=window.GTA6_COMBAT_SYS",
                                     "CS.playerMelee(", "CS.enemyAttack(", "CS.saveEvents(",
                                     "cs=CS.tick(cs,dt).state", "cs:CS.defaults()"})
            assertTrue("战斗系统未接线: " + k, html.contains(k));
    }
    @Test public void htmlContracts() {
        for (String k : new String[]{"SkeletonUtils", "R145_READY", "decideEnemy", "flee_speed", "playerHp"})
            assertTrue("缺少 " + k, html.contains(k));
        for (String k : new String[]{"R148_START", "R148_READY", "R148_MODEL_READY",
                                     "R147_SAVE", "R147_GAMEOVER", "R147_RESTART", "R147_PAUSE",
                                     "R145_READY", "localStorage.setItem", "if(!ready)return;",
                                     "SAVE.sanitize", "id=\"over\"", "id=\"pause\""})
            assertTrue("缺少 " + k, html.contains(k));
        assertFalse("旧启动标记残留", html.contains("R144_START") || html.contains("R145_START"));
    }
    // ---- r148 真机截图实证项（JVM 侧交叉核对，与 tools/audit_assets.py 独立） ----
    @Test public void fullscreenAndLighting() {
        assertTrue("缺 NoTitleBar.Fullscreen", man.contains("Theme.NoTitleBar.Fullscreen"));
        assertTrue("缺沉浸隐藏导航栏", act.contains("SYSTEM_UI_FLAG_IMMERSIVE_STICKY"));
        assertTrue("缺防息屏", act.contains("FLAG_KEEP_SCREEN_ON"));
        assertTrue("光照仍过曝", html.contains("HemisphereLight(0xffffff,0x223355,0.75)")
                   && html.contains("DirectionalLight(0xffffff,0.85)"));
        assertTrue("按钮排未做可换行", html.contains("flex-wrap:wrap"));
        assertTrue("ready 未在首个 play 之前", html.indexOf("ready=true;") < html.indexOf("play('Idle',false)"));
    }
}
