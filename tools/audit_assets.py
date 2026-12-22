#!/usr/bin/env python3
# r146 冗余资源审计：对应《小猪奇奇》7.2.3「清理冗余脚本和冗余代码」、
# angelica-wardrobe 的 check_glb.py / check_wardrobe.py / prune_wardrobe.py 审计思路。
# 只核对不删除、不 import 出包器；从仓库实读，纯 stdlib。
import base64, json, os, re, struct, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'android_app', 'app', 'src', 'main', 'assets')
ck = []
def t(name, cond, extra=''):
    ck.append((name, bool(cond), extra))
    print(('PASS ' if cond else 'FAIL ') + name + (' | ' + str(extra) if extra else ''))

html = open(os.path.join(A, 'index.html'), encoding='utf-8').read()
srcs = re.findall(r'<script src="([^"]+)"', html)
js = sorted(f for f in os.listdir(A) if f.endswith('.js'))
t('A01 index.html 引用 12 个内嵌 js 且全部存在于 assets',
  len(srcs) == 12 and all(os.path.isfile(os.path.join(A, s)) for s in srcs),
  str([s for s in srcs if not os.path.isfile(os.path.join(A, s))]))
t('A02 assets 下每个 js 都被 index.html 引用（无冗余脚本）',
  sorted(srcs) == js, 'srcs=%d js=%d' % (len(srcs), len(js)))
t('A03 无 Godot 工程中间文件混入 assets',
  not [f for f in os.listdir(A) if f.endswith(('.gd', '.tscn', '.tres', '.import'))] and
  not any('.godot' in f for f in os.listdir(A)))
t('A04 SkeletonUtils 与 GLTFLoader 都导出到 THREE 命名空间',
  'THREE.SkeletonUtils = SkeletonUtils' in open(os.path.join(A,'SkeletonUtils.js'),encoding='utf-8').read() and
  'THREE.GLTFLoader' in open(os.path.join(A,'GLTFLoader.js'),encoding='utf-8').read())

def glb_of(f, var):
    s = open(os.path.join(A, f), encoding='utf-8').read()
    m = re.search(r'window\.' + var + r'="([A-Za-z0-9+/=]+)"', s)
    assert m, var + ' 未找到 base64'
    b = base64.b64decode(m.group(1))
    magic, ver, ln = struct.unpack_from('<4sII', b)
    assert magic == b'glTF' and ver == 2 and ln == len(b), f
    jl, jt = struct.unpack_from('<I4s', b, 12)
    g = json.loads(b[20:20 + jl])
    return g, b

# 按资产类型写死规格：载具本来就不该有 skin，把「无 skins」当正向断言而非放宽
fails = []
SPECS = [
    ('model.js', 'MODEL_B64', 4, True, 34, 8),   # r102 装配体：4 mesh / 1 skin / 34 morph / 8 动画
    ('vehicle.js', 'VEHICLE_B64', 1, False, 0, 0), # 载具：无蒙皮、无动画
    ('enemy.js', 'ENEMY_B64', 1, True, 0, 1),     # CesiumMan：1 mesh / 1 skin / 1 段 57 通道动画
]
for f, var, meshes, skinned, morphs, anims in SPECS:
    try:
        g, b = glb_of(f, var)
        # r102 合规拆 mesh：4 mesh 各 1 primitive，只有 body 带 34 个 morph，不做 meshes[0] 假设
        # glTF 2.0：morph targets 在 meshes[].primitives[].targets，不在 meshes[] 上
        per = sorted(sum(len(p.get('targets', [])) for p in m.get('primitives', [])) for m in g['meshes'])
        n_morph = max(per) if per else 0
        ok = (len(g['meshes']) == meshes and ('skins' in g) == skinned and
              len(g.get('animations', [])) == anims and n_morph == morphs and
              (f != 'model.js' or per == [0, 0, 0, 34]))
        t('A05 GLB 规格 %s' % f, ok,
          'meshes=%d skin=%s morph=%s anims=%d %dB' % (len(g['meshes']), 'skins' in g, per,
                                                       len(g.get('animations', [])), len(b)))
    except Exception as e:
        fails.append(str(e)); t('A05 GLB 规格 %s' % f, False, str(e))

for f, pref in [('world_data.js','window.WORLD='), ('wardrobe_data.js','window.WARDROBE='),
                ('combat_data.js','window.COMBAT='), ('fx_data.js','window.FX='),
                ('save_data.js','window.GTA6_SAVE'),
                ('morph_names.js','window.MORPH'), ('three.min.js','')]:
    p = os.path.join(A, f)
    txt = open(p, encoding='utf-8', errors='replace').read() if os.path.isfile(p) else ''
    ok = os.path.isfile(p) and (not pref or txt.startswith(pref))
    if f == 'save_data.js':
        # 存档模块带文件头注释，改用更强判据：导出纯逻辑且不碰 DOM / localStorage
        ok = ('window.GTA6_SAVE =' in txt and 'localStorage' not in txt and
              'document.' not in txt and 'function sanitize' in txt)
    t('A06 数据 js 前缀/纯度 %s' % f, ok)

t('A08 存档契约与页面自检标记',
  'window.GTA6_SAVE' in open(os.path.join(A,'save_data.js'),encoding='utf-8').read() and
  all(k in html for k in ['R147_SAVE','R147_GAMEOVER','R147_RESTART','R147_PAUSE','R147_READY','R147_START']) and
  'localStorage.setItem' in html and 'SAVE.sanitize' in html and 'setDomStorageEnabled' in
  open(os.path.join(ROOT,'android_app','app','src','main','java','com','yuanbao','gta6','MainActivity.java'),encoding='utf-8').read())
t('A07 fx 契约 5 态 timeScale 与 combat FSM 对齐',
  'window.FX=' in open(os.path.join(A,'fx_data.js'),encoding='utf-8').read() and
  json.loads(open(os.path.join(A,'fx_data.js'),encoding='utf-8').read().split('=',1)[1].rstrip().rstrip(';'))['anim']['state_time_scale'].keys() ==
  set(json.loads(open(os.path.join(A,'combat_data.js'),encoding='utf-8').read().split('=',1)[1].rstrip().rstrip(';'))['fsm_states']))

p = sum(1 for _, c, _ in ck if c); f = len(ck) - p
print('ASSET_AUDIT checks=%d passed=%d failed=%d' % (len(ck), p, f))
print('ASSET_AUDIT ' + ('PASS' if f == 0 else 'FAIL'))
sys.exit(1 if f else 0)
