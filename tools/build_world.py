"""背景（校庭のまわり360度）と、土・綱の模様を作って assets/ へ書き出す。 python tools/build_world.py（bpy, scipy, pillow が要る）"""
import os, bpy, numpy as np
from math import pi, sin, cos
from PIL import Image
from scipy.ndimage import gaussian_filter as gf
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); rng = np.random.default_rng(3)
sv = lambda a, n, q=84: Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(f'{OUT}/{n}', quality=q, optimize=True)
def fbm(n, *layers): return sum(w * (lambda x: (x - x.mean()) / x.std())(gf(rng.standard_normal((n, n)), s, mode='wrap')) for s, w in layers)
def nmap(h, k): return np.dstack([-(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k * .5 + .5, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k * .5 + .5, np.ones_like(h)])

# 土：細かい砂、小石、踏み荒れ
n = 1024; fine = fbm(n, (.6, 1), (1.5, .6)); mid = fbm(n, (9, 1), (22, .7)); big = fbm(n, (70, 1)); h = fine * .10 + mid * .55
peb = np.zeros((n, n)); yy, xx = np.mgrid[-9:10, -9:10]
for _ in range(1500):
    x, y, r = rng.integers(0, n), rng.integers(0, n), rng.uniform(1.2, 4.2) ** 1.0; d = np.clip(1 - (xx ** 2 / r ** 2 + yy ** 2 / (r * rng.uniform(.6, 1)) ** 2), 0, 1) ** .5
    iy, ix = (y + yy) % n, (x + xx) % n; peb[iy, ix] = np.maximum(peb[iy, ix], d)
b = .5 + fine * .045 + mid * .028 + big * .025 - np.clip(gf(peb, 2, mode='wrap') - peb, 0, 1) * .18 + peb * .10
sv(np.dstack([b * 1.44, b * 1.22, b * .96]), 'sand.jpg'); sv(np.array(Image.fromarray((nmap(h + peb * 1.8, .30) * 255).clip(0, 255).astype('u1')).resize((512, 512), 1)) / 255., 'sand_n.jpg', 80)

# 綱：3本よりの縄。横が周、縦が長さ
w, l = 128, 256; Y, X = np.mgrid[0:l, 0:w]; ph = (X / w * 3 - Y / l * 2) % 1; H = np.sin(ph * pi) ** .55; fib = gf(rng.standard_normal((l, w)), (.6, 2.2), mode='wrap'); fib /= fib.std()
c = .30 + .62 * H + fib * .055; sv(np.dstack([c * 1.02, c * .90, c * .68]), 'rope.jpg'); hh = H * 5 + fib * .25
sv(np.dstack([-(np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) * .5 + .5, (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) * .5 + .5, np.ones_like(H)]), 'rope_n.jpg')

# 360度の背景
if os.environ.get('TEX'): raise SystemExit('OK tex')
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True
def mat(nm, col, rough=.9, var=0, trans=0):
    m = bpy.data.materials.new(nm); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough
    if var:
        o = nt.nodes.new('ShaderNodeNewGeometry'); r = nt.nodes.new('ShaderNodeHueSaturation'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value = 1 - var; mr.inputs[4].default_value = 1 + var
        nt.links.new(o.outputs['Random Per Island'], mr.inputs[0]); nt.links.new(mr.outputs[0], r.inputs['Value']); r.inputs['Color'].default_value = (*col, 1); nt.links.new(r.outputs[0], p.inputs['Base Color'])
    return m
def obj(nm, v, f, m, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(nm); me.from_pydata(v, [], f); me.materials.append(m); o = bpy.data.objects.new(nm, me); o.location = loc; sc.collection.objects.link(o); return o
def box(x, y, z, sx, sy, sz, m, rot=0):
    c_, s_ = cos(rot), sin(rot); v = [(x + (a * sx * c_ - b_ * sy * s_) / 2, y + (a * sx * s_ + b_ * sy * c_) / 2, z + d * sz) for d in (0, 1) for a, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return obj('b', v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)
def cyl(p, q, r0, r1, k=8):
    p, q = np.array(p, float), np.array(q, float); d = (q - p) / np.linalg.norm(q - p); a = np.cross(d, [1, .3, 0]); a /= np.linalg.norm(a); b_ = np.cross(d, a)
    return [tuple(c_ + (a * cos(t) + b_ * sin(t)) * r) for c_, r in ((p, r0), (q, r1)) for t in np.arange(k) * 2 * pi / k], [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]
bark = mat('bark', (.10, .07, .05)); trees = []
for t in range(4):
    leaf = mat(f'leaf{t}', [(.075, .15, .03), (.055, .125, .03), (.10, .17, .035), (.045, .10, .03)][t], .6, .45); V, Fc = [], []
    def put(v, f): b0 = len(V); V.extend(v); Fc.extend([tuple(i + b0 for i in q) for q in f])
    put(*cyl((0, 0, 0), (0, 0, 3), .24, .15)); blobs = [(0, 0, 5.6, 1.9)]
    for k in range(9):
        a = k * 2.4 + t; e = (cos(a) * rng.uniform(1.2, 2.3), sin(a) * rng.uniform(1.2, 2.3), rng.uniform(3.4, 6.3)); put(*cyl((0, 0, rng.uniform(2, 3)), e, .10, .03, 6)); blobs.append((*e, rng.uniform(.9, 1.5)))
    tr = obj('tr', V, Fc, bark); LV, LF = [], []
    for x, y, z, r in blobs:
        for _ in range(int(1500 * r)):
            d = rng.standard_normal(3); d /= np.linalg.norm(d); p = np.array([x, y, z]) + d * r * rng.uniform(.55, 1.08) * [1, 1, .8]; a = rng.standard_normal(3); a /= np.linalg.norm(a); b_ = np.cross(a, d + rng.standard_normal(3) * .6); b_ /= np.linalg.norm(b_) + 1e-6; s_ = rng.uniform(.07, .13); i = len(LV)
            LV += [tuple(p - a * s_), tuple(p + b_ * s_ * .6), tuple(p + a * s_), tuple(p - b_ * s_ * .6)]; LF.append((i, i + 1, i + 2, i + 3))
    trees.append((tr.data, obj('lf', LV, LF, leaf).data))
for o in list(sc.collection.objects): bpy.data.objects.remove(o)
def tree(x, y, s_):
    t = trees[rng.integers(4)]; r = rng.uniform(0, 6.3)
    for d in t: o = bpy.data.objects.new('t', d); o.location = (x, y, 0); o.rotation_euler[2] = r; o.scale = (s_, s_, s_ * rng.uniform(.9, 1.15)); sc.collection.objects.link(o)
# 方角：ゲームの -z（相手の側）が +y
for i in range(74):
    a = i / 74 * 2 * pi + rng.uniform(-.03, .03); d = rng.uniform(33, 39)
    if -.62 < ((a - pi / 2 + pi) % (2 * pi)) - pi < .10: d += 16                  # 校舎の後ろへ
    tree(cos(a) * d, sin(a) * d, rng.uniform(.85, 1.35))
wall, slab, glass, frame = mat('w', (.72, .66, .55)), mat('s', (.50, .46, .40)), mat('g', (.06, .10, .13), .08), mat('f', (.75, .75, .73))
B = (-2, 38); W_ = 34   # 3階建ての校舎
box(B[0] + 12, B[1] + 5, 0, W_, 9, 11.2, wall)
for fl in range(3):
    z = fl * 3.6; box(B[0] + 12, B[1] + .35, z + 3.35, W_ + .5, .9, .28, slab)
    for k in range(15):
        x = B[0] + 12 - W_ / 2 + 1.7 + k * 2.19
        box(x, B[1] + .47, z + .95, 1.7, .1, 2.0, glass)
        for q in (-.85, 0, .85): box(x + q, B[1] + .40, z + .95, .07, .1, 2.0, frame)
        box(x, B[1] + .40, z + 1.55, 1.7, .1, .05, frame)
box(B[0] + 12, B[1] + 5, 11.2, W_ + .6, 9.6, .5, slab); box(B[0] + 12, B[1] + 5, 11.7, 5, 5, 3, wall)
box(B[0] + 12, B[1] + 2.45, 12.4, 1.5, .1, 1.5, frame)
cloth, pole = mat('c', (.86, .86, .84)), mat('p', (.55, .56, .58), .4)          # テント
for a in list(np.linspace(1.95, 2.75, 5)) + list(np.linspace(-.35, .45, 4)) + list(np.linspace(3.7, 4.6, 5)):
    x, y = cos(a) * 25, sin(a) * 25; c_, s_ = cos(a), sin(a); P = lambda u, v, z: (x + u * -s_ + v * c_, y + u * c_ + v * s_, z)
    v = [P(-2.6, -1.8, 2.2), P(2.6, -1.8, 2.2), P(2.6, 1.8, 2.2), P(-2.6, 1.8, 2.2), P(-2.6, 0, 3.1), P(2.6, 0, 3.1), P(-2.6, -1.8, 1.95), P(2.6, -1.8, 1.95)]
    obj('tent', v, [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5), (0, 6, 7, 1)], cloth)
    for u in (-2.6, 0, 2.6):
        for w_ in (-1.8, 1.8): q = P(u, w_, 0); box(q[0], q[1], 0, .06, .06, 2.2, pole)
    for u in (-1.6, .2, 1.7): q = P(u, .3, 0); box(q[0], q[1], .68, 1.5, .5, .05, frame, a + pi / 2)
    for k in range(9):                                                            # 見ている人たち（遠くてぼける）
        u, w_ = rng.uniform(-2.4, 2.4), rng.uniform(-1.9, 1.4); q = P(u, w_, 0); hh = rng.uniform(1.0, 1.25); m = mat('pp', tuple(rng.choice([(.65, .65, .63), (.10, .16, .34), (.45, .08, .07), (.16, .17, .18), (.62, .50, .16)])))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=1, location=(q[0], q[1], hh * .62)); o = bpy.context.object; o.scale = (.21, .17, hh * .62); o.data.materials.append(m)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=.115, location=(q[0], q[1], hh * 1.24 + .1)); bpy.context.object.data.materials.append(mat('hd', (.45, .27, .18) if k % 3 else (.03, .025, .02)))
gm = mat('ground', (.56, .37, .20)); obj('g', [(-90, -90, 0), (90, -90, 0), (90, 90, 0), (-90, 90, 0)], [(0, 1, 2, 3)], gm)
hedge = mat('h', (.05, .10, .03), .7, .4)
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; sk = nt.nodes.new('ShaderNodeTexSky')
sk.sky_type = 'MULTIPLE_SCATTERING' if 'MULTIPLE_SCATTERING' in [e.identifier for e in sk.bl_rna.properties['sky_type'].enum_items] else 'NISHITA'
sk.sun_disc = False; sk.sun_elevation = .85; sk.sun_rotation = 2.5
# 雲
tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 3.2); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.3; nz.inputs['Detail'].default_value = 9; nz.inputs['Roughness'].default_value = .58
cr = nt.nodes.new('ShaderNodeMapRange'); cr.interpolation_type = 'SMOOTHSTEP'; cr.inputs[1].default_value = .52; cr.inputs[2].default_value = .72; cr.inputs[4].default_value = .85; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[7].default_value = (11, 11, 11.5, 1)
L = nt.links.new; L(tc.outputs['Generated'], mp.inputs[0]); L(mp.outputs[0], nz.inputs['Vector']); L(nz.outputs[0], cr.inputs[0]); L(cr.outputs[0], mx.inputs[0]); L(sk.outputs[0], mx.inputs[6]); L(mx.outputs[2], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = .11
su = bpy.data.lights.new('s', 'SUN'); su.energy = 3.6; su.angle = .01; su.color = (1, .93, .82); so = bpy.data.objects.new('s', su); so.rotation_euler = (.72, 0, .55); sc.collection.objects.link(so)
ca = bpy.data.cameras.new('c'); ca.type = 'PANO'; co = bpy.data.objects.new('c', ca); co.location = (0, 0, 2.6); co.rotation_euler = (pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
ca.panorama_type = 'EQUIRECTANGULAR'; ca.latitude_min, ca.latitude_max = -.14, .56; ca.longitude_min, ca.longitude_max = -pi, pi
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 3072, 342, int(os.environ.get('PCT', 100)); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
sc.render.filepath = '/tmp/pano.png'; bpy.ops.render.render(write_still=True)
a = np.array(Image.open('/tmp/pano.png').convert('RGB')).astype(float) / 255; a = gf(a, (.9, .9, 0), mode=('nearest', 'wrap', 'nearest')); sv(a, 'field.jpg', 84); print('OK world', a.shape)
