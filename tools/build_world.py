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
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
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
# 観客：ゲームの人物モデルを読みこみ、服の色と姿勢を変えて並べる
import json
from PIL import ImageOps
INFO = json.load(open(f'{OUT}/people.json')); BN = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw'] + [b + s_ for s_ in 'LR' for b in ('clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot')]
def model(nm, pose):
    q = INFO[nm]; n_, raw = q['n'], open(f'{OUT}/{nm}.bin', 'rb').read(); o = 0
    def rd(t, k):
        nonlocal o; a = np.frombuffer(raw, t, n_ * k, o).reshape(n_, k); o += a.nbytes; return a
    P, uv, _, bi, bw, _ = rd('<i2', 3) / 32767 * 2, rd('<u2', 2) / 65535, rd('i1', 3), rd('u1', 4), rd('u1', 4) / 255, rd('i1', 3); ix = np.frombuffer(raw, '<u2', q['i'], o).reshape(-1, 3); J = {k: np.array(v) for k, v in q['joints'].items()}; P = P.copy()
    wt = lambda names: sum((bw * (bi == BN.index(b))).sum(1) for b in names)
    def turn(names, c, ax, ang):
        nonlocal P; w_ = wt(names)[:, None]; d = P - c; ax = np.array(ax, float); ax /= np.linalg.norm(ax); R = d * cos(ang) + np.cross(ax, d) * sin(ang) + np.outer(d @ ax, ax) * (1 - cos(ang)); P = P * (1 - w_) + (c + R) * w_
        for k in list(J):
            if k in names: d1 = J[k] - c; J[k] = c + d1 * cos(ang) + np.cross(ax, d1) * sin(ang) + ax * (d1 @ ax) * (1 - cos(ang))
    for s_, e in (('L', 1), ('R', -1)):
        up, fa = pose[0 if e > 0 else 1]; turn(['uarm' + s_, 'farm' + s_, 'hand' + s_], J['uarm' + s_], (0, 0, 1), e * up); turn(['farm' + s_, 'hand' + s_], J['farm' + s_], (1, 0, 0) if up < .5 else (0, 0, 1), -fa if up < .5 else e * fa)
    return P, uv, ix
POSES = [((-.55, .3), (-.55, .2)), ((1.9, .5), (1.9, .4)), ((-.5, 1.5), (1.8, .6)), ((-.5, 1.7), (-.5, 1.7))]
TINT = [((.80, .80, .78), (.10, .13, .22), (.80, .78, .74)), ((.12, .22, .45), (.35, .33, .30), (.16, .25, .50)), ((.55, .12, .10), (.12, .13, .16), (.55, .12, .10)), ((.20, .34, .22), (.40, .34, .25), (.70, .68, .60)), ((.70, .56, .22), (.14, .17, .28), (.65, .52, .20)), ((.50, .52, .58), (.08, .08, .10), (.12, .12, .14))]
crowd = []
for t_, nm in enumerate([f'{a_}{b_}' for a_ in ('own', 'foe') for b_ in (1, 2, 3, 4)]):
    tex = np.array(Image.open(f'{OUT}/{nm}.jpg').resize((512, 512))).astype(float) / 255; tex = np.where(tex <= .04045, tex / 12.92, ((tex + .055) / 1.055) ** 2.4)
    for v_ in range(3):
        A_, B_, C_ = (np.array(c_) for c_ in TINT[(t_ + v_ * 2 + v_ // 2) % 6]); im = tex.copy(); R_, G_ = tex[:, 256:, :1], tex[:, 256:, 1:2]; im[:, 256:] = R_ * (B_ * (1 - G_) + A_ * G_); im[:130, 256:341] = tex[:130, 256:341]; im[:130, 341:] = tex[:130, 341:, :1] * C_
        bi_ = bpy.data.images.new('p', 512, 512); bi_.colorspace_settings.name = 'Non-Color'; bi_.pixels.foreach_set(np.dstack([im[::-1], np.ones((512, 512))]).astype('f').ravel()); m = mat('pp', (1, 1, 1), .85); tn = m.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = bi_; m.node_tree.links.new(tn.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        P, uv, ix = model(nm, POSES[(t_ + v_) % 4]); me = bpy.data.meshes.new('p'); me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], ix.tolist()); ul = me.uv_layers.new(); ul.data.foreach_set('uv', np.column_stack([uv[ix.ravel(), 0], uv[ix.ravel(), 1]]).astype('f').ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(ix), bool)); me.materials.append(m); crowd.append(me)
def stand(a, d, scale=1.):
    o = bpy.data.objects.new('p', crowd[rng.integers(len(crowd))]); o.location = (cos(a) * d, sin(a) * d, 0); o.rotation_euler[2] = a - pi / 2 + rng.uniform(-.35, .35); o.scale = (scale,) * 3; sc.collection.objects.link(o)
for lo_, hi_, n_ in ((1.80, 2.92, 62), (-.52, .62, 52), (3.52, 4.78, 62), (.62, 1.80, 26), (2.95, 3.5, 12), (4.8, 5.75, 26)):
    for k in range(n_): stand(lo_ + (hi_ - lo_) * (k + rng.uniform(.1, .9)) / n_, rng.choice([19.6, 20.6, 21.8, 24.6]) + rng.uniform(-.3, .3), rng.choice([1, 1, 1, .97, .76, .68]))
# 三角の旗をつないだ飾りと、見物の線の縄
FL = [mat('fl', c_, .8) for c_ in ((.62, .05, .04), (.80, .60, .05), (.05, .20, .50), (.75, .75, .73), (.06, .34, .14))]
for k in range(14):
    a0, a1 = k / 14 * 2 * pi, (k + 1) / 14 * 2 * pi; p0, p1 = np.array([cos(a0) * 18.6, sin(a0) * 18.6]), np.array([cos(a1) * 18.6, sin(a1) * 18.6]); box(*p0, 0, .07, .07, 4.7, pole)
    for i_ in range(26):
        t0_, t1_ = (i_ + .1) / 26, (i_ + .85) / 26; zz = lambda t: 4.6 - 1.0 * 4 * t * (1 - t); q0, q1 = p0 + (p1 - p0) * t0_, p0 + (p1 - p0) * t1_; qm = (q0 + q1) / 2
        obj('fl', [(*q0, zz(t0_)), (*q1, zz(t1_)), (qm[0] + rng.uniform(-.05, .05), qm[1] + rng.uniform(-.05, .05), zz((t0_ + t1_) / 2) - .34)], [(0, 1, 2)], FL[i_ % 5])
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
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 4096, 456, int(os.environ.get('PCT', 100)); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
sc.render.filepath = '/tmp/pano.png'; bpy.ops.render.render(write_still=True)
a = np.array(Image.open('/tmp/pano.png').convert('RGB')).astype(float) / 255; a = gf(a, (.55, .55, 0), mode=('nearest', 'wrap', 'nearest')); sv(a, 'field.jpg', 82); print('OK world', a.shape)
