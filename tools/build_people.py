"""人物モデルを作る。MakeHuman の人体データ（CC0）に服・髪をかぶせ、軽くして assets/ へ書き出す。
使い方: python tools/build_people.py <makehuman/data の場所> [作る人物…]   （bpy, scipy, pillow が要る）"""
import json, sys, os, numpy as np, scipy.sparse as sp, bpy, bmesh
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from PIL import Image
from scipy.spatial import ConvexHull
DATA, OUT = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'assets')
os.makedirs(OUT, exist_ok=True)
nrm = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
sst = lambda a, b, x: 1 - sst(b, a, x) if a > b else (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# (性別・年齢・筋肉・体重・ほかの顔立ちを混ぜる割合・肌・髪・服, 身長m, 三角形の数)
PEOPLE = {
  'own1': dict(sex='male', age='young', mus='average', wt='average', mix=('caucasian', .15), skin=(.80, .56, .42), hair=(.035, .025, .02), wear='tee', h=1.72, tail=0),
  'own2': dict(sex='female', age='young', mus='average', wt='average', mix=('caucasian', .2), skin=(.86, .63, .50), hair=(.05, .03, .022), wear='tee', h=1.62, tail=1),
  'own3': dict(sex='male', age='old', mus='average', wt='average', mix=('caucasian', .1), skin=(.74, .50, .36), hair=(.30, .29, .28), wear='tee', h=1.68, tail=0),
  'own4': dict(sex='male', age='young', mus='max', wt='max', mix=('african', .15), skin=(.78, .54, .40), hair=(.03, .022, .02), wear='tee', h=1.84, tail=0),
  'foe1': dict(sex='male', age='young', mus='max', wt='average', mix=('african', .12), skin=(.76, .51, .37), hair=(.035, .025, .02), wear='happi', h=1.74, tail=0),
  'foe2': dict(sex='female', age='young', mus='average', wt='average', mix=('african', .15), skin=(.84, .60, .46), hair=(.045, .028, .02), wear='happi', h=1.63, tail=1),
  'foe3': dict(sex='male', age='old', mus='average', wt='max', mix=('caucasian', .2), skin=(.74, .49, .35), hair=(.42, .41, .40), wear='happi', h=1.69, tail=0),
  'foe4': dict(sex='male', age='young', mus='max', wt='max', mix=('caucasian', .1), skin=(.79, .55, .41), hair=(.03, .022, .02), wear='happi', h=1.86, tail=0),
}

# ---- 元データ ----
V0, VT, F, FT, G = [], [], [], [], []; g = None
for l in open(f'{DATA}/3dobjs/base.obj'):
    s = l.split()
    if not s: continue
    if s[0] == 'v': V0.append([float(x) for x in s[1:4]])
    elif s[0] == 'vt': VT.append([float(x) for x in s[1:3]])
    elif s[0] == 'g': g = s[1]
    elif s[0] == 'f':
        q = [c.split('/') for c in s[1:]]; a = [int(c[0]) - 1 for c in q]; b = [int(c[1]) - 1 for c in q]
        while len(a) < 4: a.append(a[-1]); b.append(b[-1])
        F.append(a); FT.append(b); G.append(g)
V0, VT, F, FT, G = map(np.array, (V0, VT, F, FT, G))
SK = json.load(open(f'{DATA}/rigs/default.mhskel')); WT = json.load(open(f'{DATA}/rigs/default_weights.mhw'))['weights']
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw'] + [b + s for s in 'LR' for b in ('clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot')]
TOP = {'root': 'hips', 'pelvis.L': 'hips', 'pelvis.R': 'hips', 'spine05': 'hips', 'spine04': 'spine', 'spine03': 'spine', 'spine02': 'chest', 'spine01': 'chest', 'neck01': 'neck', 'head': 'head', 'jaw': 'jaw'}
for s in 'LR': TOP.update({f'clavicle.{s}': 'clav' + s, f'upperarm01.{s}': 'uarm' + s, f'lowerarm01.{s}': 'farm' + s, f'wrist.{s}': 'hand' + s, f'upperleg01.{s}': 'thigh' + s, f'lowerleg01.{s}': 'shin' + s, f'foot.{s}': 'foot' + s})
def owner(b):
    while b not in TOP: b = SK['bones'][b]['parent']
    return BONES.index(TOP[b])
W0 = np.zeros((len(V0), len(BONES)))
for b, lst in WT.items():
    a = np.array(lst); W0[a[:, 0].astype(int), owner(b)] += a[:, 1]
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-9)

def target(name):
    d = np.zeros_like(V0)
    for l in open(f'{DATA}/targets/macrodetails/{name}.target'):
        s = l.split()
        if len(s) == 4 and s[0].isdigit(): d[int(s[0])] = [float(x) for x in s[1:]]
    return d

# 力んだ顔：眉を寄せ、目を細め、口を横に引く（MakeHuman の表情データの足し合わせ）
STRAIN = sum(k * target('../expression/units/asian/' + n) for n, k in [('eyebrows-left-down', .9), ('eyebrows-right-down', .9), ('eye-left-slit', .4), ('eye-right-slit', .4), ('nose-left-elevation', .7), ('nose-right-elevation', .7), ('mouth-retraction', .7), ('mouth-depression-retraction', .5), ('nose-compression', .4)])

def laplace(P, faces, n, keep=0.0):
    e = np.vstack([faces[:, [i, (i + 1) % 4]] for i in range(4)]); e = e[e[:, 0] != e[:, 1]]
    A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(P), len(P))).tocsr(); A = ((A + A.T) > 0).astype(float)
    D = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)); Q = P.copy()
    for _ in range(n): Q = Q * .4 + (D @ A @ Q) * .6
    return Q * (1 - keep) + P * keep
def normals(P, faces):
    n = np.cross(P[faces[:, 1]] - P[faces[:, 0]], P[faces[:, 2]] - P[faces[:, 0]]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, faces[:, i], n)
    return nrm(N)

def faces_of(me): return [tuple(p.vertices) for p in me.polygons]
def drape(pc, bodyP, bodyF, pin, loose, cuts, frames=26):
    """服を体に着せて、重さで落とす。しわは、少し大きめの布がたるんでできる"""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; T = lambda P: [(p[0], -p[2], p[1]) for p in P]
    bm = bpy.data.meshes.new('b'); bm.from_pydata(T(bodyP), [], [list(dict.fromkeys(map(int, f))) for f in bodyF]); bo = bpy.data.objects.new('b', bm); sc.collection.objects.link(bo)
    c = bo.modifiers.new('c', 'COLLISION'); bo.collision.thickness_outer = .005; bo.collision.cloth_friction = 12
    ob, _ = mesh([pc], 'cloth'); pg = ob.vertex_groups.new(name='pin')
    for i in np.nonzero(pin > .01)[0]: pg.add([int(i)], float(pin[i]), 'REPLACE')
    # 裾と袖口は、平らな面でまっすぐ切る
    bm_ = bmesh.new(); bm_.from_mesh(ob.data); lay = bm_.verts.layers.float_vector['A']
    for co, no, pick in cuts:
        fs = [f for f in bm_.faces if all(pick(v.co, v[lay]) for v in f.verts)]; es = {e for f in fs for e in f.edges}; vs = {v for f in fs for v in f.verts}
        bmesh.ops.bisect_plane(bm_, geom=[*vs, *es, *fs], plane_co=Vector((co[0], -co[2], co[1])), plane_no=Vector((no[0], -no[2], no[1])), clear_outer=True, dist=1e-5)
    bmesh.ops.triangulate(bm_, faces=[f for f in bm_.faces if len(f.verts) > 4]); bm_.to_mesh(ob.data); bm_.free()
    m = ob.modifiers.new('s', 'SUBSURF'); m.levels = 1; bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.modifier_apply(modifier='s')
    c = ob.modifiers.new('cl', 'CLOTH'); q = c.settings; q.quality = 7; q.mass = .18; q.tension_stiffness = q.compression_stiffness = 14; q.shear_stiffness = 5; q.bending_stiffness = .25; q.air_damping = 2; q.vertex_group_mass = 'pin'; q.shrink_min = -loose
    c.collision_settings.distance_min = .004; c.collision_settings.collision_quality = 3; c.point_cache.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; P = np.array([(v.co.x, v.co.z, -v.co.y) for v in ev.vertices]); names = [g.name for g in ob.vertex_groups]
    W = np.zeros((len(P), len(BONES)))
    for v in ob.data.vertices:
        for g_ in v.groups:
            if names[g_.group] in BONES: W[v.index, BONES.index(names[g_.group])] = g_.weight
    A = np.zeros(len(P) * 3, 'f'); ob.data.attributes['A'].data.foreach_get('vector', A); u = np.zeros(len(ob.data.loops) * 2, 'f'); ob.data.uv_layers['uv'].data.foreach_get('uv', u); u = u.reshape(-1, 2)
    fs = np.array([list(p.vertices) for p in ob.data.polygons]); uv = np.array([[u[i] for i in p.loop_indices] for p in ob.data.polygons])
    P = P + normals(P, fs) * .003
    return Piece(P, fs, uv, W / np.maximum(W.sum(1, keepdims=True), 1e-6), pc.kind, A.reshape(-1, 3))

class Piece:   # 頂点・面・面ごとのUV・骨の重み・塗り分け番号・塗り分け用の値(3つ)
    def __init__(s, P, faces, uv, W, kind, A): s.P, s.F, s.uv, s.W, s.kind, s.A = P, faces, uv, W, kind, A; s.B = s.R = s.S = s.M = s.E = None
def sub(P, mask_f, uvf, kind, A=None):
    f = F[mask_f]; ids, inv = np.unique(f, return_inverse=True)
    return ids, Piece(P[ids], inv.reshape(f.shape), uvf(VT[FT[mask_f]]), W0[ids], kind, np.zeros((len(ids), 3)) if A is None else A[ids])
def grid(P, u0, v0, u1, v1, bone, kind, closed=False, A=None):  # 行×列の格子から面を作る
    r, c = P.shape[:2]; f, uv = [], []
    for i in range(r - 1):
        for j in range(c if closed else c - 1):
            k = (j + 1) % c; f.append([i * c + j, i * c + k, (i + 1) * c + k, (i + 1) * c + j])
            U = lambda a, b: [u0 + (u1 - u0) * b / (c if closed else c - 1), v0 + (v1 - v0) * a / (r - 1)]
            uv.append([U(i, j), U(i, j + 1), U(i + 1, j + 1), U(i + 1, j)])
    W = np.zeros((r * c, len(BONES))); W[:, BONES.index(bone)] = 1
    return Piece(P.reshape(-1, 3), np.array(f), np.array(uv), W, kind, np.zeros((r * c, 3)) if A is None else A.reshape(-1, 3))

def build(name, o):
    race = lambda r: target(f"{r}-{o['sex']}-{o['age']}")
    P = V0 + race('asian') * (1 - o['mix'][1]) + race(o['mix'][0]) * o['mix'][1]
    m, w = o['mus'], o['wt']; P = P + target(f"universal-{o['sex']}-{o['age']}-{m}muscle-{w}weight")
    J = lambda n: P[SK['joints'][n]].mean(0)
    # 指を握らせる
    for s in 'LR':
        wr = J(f'wrist.{s}____head'); k2, k5 = J(f'finger2-1.{s}____head'), J(f'finger5-1.{s}____head')
        pal = nrm(np.cross(k2 - wr, k5 - wr)); pal = pal * -np.sign(pal[0] * np.sign(wr[0]) if abs(pal[0]) > .3 else pal[1])
        for fi in range(1, 6):
            kids = [b for b in WT if b.startswith(f'finger{fi}-') and b.endswith(s)]
            for ph in range(1, 4):
                h = J(f'finger{fi}-{ph}.{s}____head'); d = nrm(J(f'finger{fi}-{ph}.{s}____tail') - h); ax = nrm(np.cross(d, pal))
                a = np.radians((46, 66, 48)[ph - 1] if fi > 1 else (30, 38, 45)[ph - 1]); c, si = np.cos(a), np.sin(a)
                wv = np.zeros(len(P))
                for b in kids:
                    if int(b[8]) >= ph: q = np.array(WT[b]); wv[q[:, 0].astype(int)] += q[:, 1]
                for v in {v for b in kids if int(b[8]) >= ph for e in ('head', 'tail') if not (int(b[8]) == ph and e == 'head') for v in SK['joints'][f'{b}____{e}']}: wv[v] = 1
                i = np.nonzero(wv)[0]; q = P[i] - h
                rot = q * c + np.cross(ax, q) * si + np.outer(q @ ax, ax) * (1 - c)
                P[i] += (rot - q) * np.minimum(wv[i], 1)[:, None]
    body = G == 'body'; lo = P[np.unique(F[body])][:, 1].min(); hi = P[np.unique(F[body])][:, 1].max()
    k = o['h'] / (hi - lo); P = (P - [0, lo, 0]) * k
    j = {}
    for b in BONES:
        mh = [x for x, y in TOP.items() if y == b][0]; j[b] = J(mh + '____head')
    j['hips'] = (j['thighL'] + j['thighR']) / 2 + [0, .02, 0]; j['spine'] = J('spine04____head'); j['chest'] = J('spine02____head'); j['toeL'], j['toeR'] = J('foot.L____tail'), J('foot.R____tail')
    j['knuL'], j['knuR'] = J('finger3-1.L____head'), J('finger3-1.R____head')
    eyeL, eyeR = J('eye.L____head'), J('eye.R____head'); ec = (eyeL + eyeR) / 2; ed = np.linalg.norm(eyeL - eyeR)
    N = normals(P, F[body]); bones = {b: i for i, b in enumerate(BONES)}
    # --- 体の場所を表す値 ---
    armT = np.full(len(P), -1.); side = np.where(P[:, 0] > 0, 0, 1)
    for i, s in enumerate('LR'):
        a, b = j['uarm' + s], j['farm' + s]; own = W0[:, [bones[x + s] for x in ('uarm', 'farm', 'hand')]].sum(1) > .5
        t = ((P - a) @ (b - a)) / ((b - a) @ (b - a)); armT = np.where(own, t, armT)
    arm = armT > -1; legs = W0[:, [bones[x + s] for s in 'LR' for x in ('thigh', 'shin', 'foot')]].sum(1) > .5
    y = P[:, 1]; hipY, kneeY, ankY, neckP = j['hips'][1], j['shinL'][1], j['footL'][1], j['neck']
    head = W0[:, [bones['head'], bones['jaw']]].sum(1) > .5
    happi = o['wear'] == 'happi'
    collar = (P - neckP) @ nrm(np.array([0, 1., .5])) < (.012 if happi else .022)
    top = collar & ~head & np.where(arm, armT < (1.12 if happi else .82), (y > hipY - (.20 if happi else .18)))
    bot = ~arm & ~head & (y < hipY + (-.04 if happi else -.02)) & (y > (ankY - .02 if happi else kneeY + .0))
    foot = ~arm & (y < ankY + (.10 if happi else .025)) & (W0[:, [bones['footL'], bones['footR'], bones['shinL'], bones['shinR']]].sum(1) > .5) & (y < ankY + .012)
    FM = lambda v, n=4: body & (v[F].sum(1) >= n)
    L = lambda uv: uv * [.5, 1]; RT = lambda uv: uv * [.5, .616] + [.5, .124]; RB = lambda uv: uv * [.5, .616] + [.5, 0]   # 上着と、下・靴
    pieces = []
    # 肌：服の下に完全に隠れる面は捨てる
    deep = (~head & np.where(arm, armT < (.78 if happi else .52), (y > hipY) & ((P - neckP) @ nrm(np.array([0, 1., .5])) < -.008))) | (~arm & ~head & (y < hipY + .05) & (y > (ankY + .06 if happi else kneeY + .13))) | (foot & (y < ankY + (.05 if happi else .0)))
    eyeA = np.zeros_like(P); eyeA[:, 0] = (np.abs(P[:, 0]) - abs(eyeL[0])) / ed; eyeA[:, 1] = (P[:, 1] - ec[1]) / ed; eyeA[:, 2] = (P[:, 2] - ec[2]) / ed
    uc = VT[FT].mean(1); cave = body & (uc[:, 0] > .74) & (uc[:, 0] < .95) & (uc[:, 1] < .15) & head[F].all(1)
    msk = body & ~deep[F].all(1); ids, pc = sub(P, msk, L, 0, eyeA); pc.kind = np.where(cave[msk], 11, 0); pc.S = (STRAIN * k)[ids]; pieces.append(pc)
    # 赤みの出る所：鼻、耳、ひじ、ひざ、指の節
    red_ = np.zeros(len(P)); gs = lambda c, r, w: w * np.exp(-((P - c) ** 2).sum(1) / r ** 2); hv_ = P[np.unique(F[body])]; hv_ = hv_[(hv_[:, 1] > ec[1] - .06) & (hv_[:, 1] < ec[1]) & (np.abs(hv_[:, 0]) < .02)]; nose = hv_[hv_[:, 2].argmax()]
    red_ += gs(nose, .020, .85) + np.where(head & (np.abs(P[:, 0]) > .074), .7, 0)
    for q in 'LR':
        red_ += gs(j['farm' + q], .055, .5) + gs(j['shin' + q], .075, .55)
        for fi in range(2, 6): red_ += gs(J(f'finger{fi}-1.{q}____head') , .014, .5) + gs(J(f'finger{fi}-3.{q}____tail'), .014, .6)
    pc.R = np.clip(red_, 0, 1)[ids]
    # 唇（口のふちからの距離）と、まぶたのふち（目玉に触れている所）
    rim_ = np.intersect1d(np.unique(F[cave]), np.unique(F[body & ~cave])); rim_ = rim_[(P[rim_, 2] > ec[2] - .02) & (np.abs(P[rim_, 0]) < .035)]; dl = np.min(np.linalg.norm(P[ids][:, None] - P[rim_][None], axis=2), 1); my = P[rim_, 1].mean(); lh = np.where(P[ids, 1] > my, .0075, .0095) * np.clip(1.15 - (np.abs(P[ids, 0]) / .030) ** 2, .15, 1)
    pc.M = np.clip(1.5 - dl / lh, 0, 1); pc.E = np.zeros(len(ids))
    for c, g_ in ((eyeL, 'helper-l-eye'), (eyeR, 'helper-r-eye')):
        er = np.linalg.norm(P[np.unique(F[G == g_])] - c, axis=1).max(); d_ = np.linalg.norm(P[ids] - c, axis=1) - er; pc.E = np.maximum(pc.E, sst(.0032, .0008, d_) * (P[ids, 2] > c[2]) * np.where(P[ids, 1] > c[1], 1., .45))
    # 顔の正面だけ、画像の空いている広い場所へ移して細かく描く
    th = np.arctan2(P[:, 0], P[:, 2] - (ec[2] - .075)); fn = nrm(np.cross(P[F[msk]][:, 1] - P[F[msk]][:, 0], P[F[msk]][:, 2] - P[F[msk]][:, 0])); cen = P[F[msk]].mean(1); rad = nrm((cen - [0, 0, ec[2] - .075]) * [1, 0, 1])
    fv = (np.abs(th) < 1.0) & (P[:, 1] > ec[1] - .125) & (P[:, 1] < ec[1] + .062) & (P[:, 2] > ec[2] - .055) & head; fm = fv[F[msk]].all(1) & ~cave[msk] & ((fn * rad).sum(1) > .12)
    use_ = body | np.isin(G, ['helper-l-eye', 'helper-r-eye']); bv_ = BVHTree.FromPolygons([tuple(v) for v in P], [tuple(int(i) for i in t) for t in F[use_]])
    for i in np.nonzero(fm)[0]: fm[i] = bv_.ray_cast(Vector(cen[i] + rad[i] * .0012), Vector(rad[i]), .25)[0] is None      # まぶたの裏など、外から見えない面は入れない
    q_ = F[msk][fm]; pc.uv[fm] = np.stack([(202.5 + th[q_] / 1.0 * 109) / 1024, 1 - (592 - (P[q_, 1] - ec[1] + .125) / .187 * 322) / 1024], 2); pc.face = np.zeros(len(ids), bool); pc.face[np.unique(pc.F[fm])] = True
    for e, c in (('helper-l-eye', eyeL), ('helper-r-eye', eyeR)):
        A = (P - c) / (np.abs(P[np.unique(F[G == e])] - c).max()); ids, pc = sub(P, G == e, L, 1, A); pc.uv = (pc.A[pc.F][..., :2] * .48 + .5) * .055 + [.1675, .7456]; pc.W[:] = 0; pc.W[:, bones['head']] = 1; pieces.append(pc)
    # のどの奥をふさぐ板（口を大きく開けた時に、頭の裏側が透けないように）
    tp = P[np.unique(F[np.isin(G, ['helper-upper-teeth', 'helper-lower-teeth'])])]; gx, gy = np.meshgrid(np.linspace(-.034, .034, 3), tp[:, 1].mean() + np.linspace(-.040, .028, 3)); pl = grid(np.stack([gx, gy, np.full((3, 3), tp[:, 2].min() + .004)], 2), .420, .080, .424, .084, 'head', 11); pl.face = np.ones(9, bool); pieces.append(pl)
    for g_, bn in (('helper-upper-teeth', 'head'), ('helper-lower-teeth', 'jaw')): tz = P[F].mean(1)[:, 2]; ids, pc = sub(P, (G == g_) & (tz > tz[G == g_].max() - .016), L, 2); pc.uv = (pc.uv - .25) * .004 + [.483, .043]; pc.W[:] = 0; pc.W[:, bones[bn]] = 1; pc.face = np.ones(len(ids), bool); pieces.append(pc)

    def cloth(mask, off, smooth, kind, attr, cuts=()):
        ids, pc = sub(P, FM(mask, 4), RT if kind == 3 else RB, kind, attr); base = laplace(pc.P, pc.F, smooth); n = normals(base, pc.F)
        need = np.einsum('ij,ij->i', pc.P - base, n); o_ = off[ids] + np.maximum(need, 0) * (1. if kind == 5 else .8)
        pc.P = laplace(base + n * laplace(np.repeat(o_[:, None], 3, 1), pc.F, 3)[:, :1], pc.F, 16 if kind == 5 else 2)
        e = np.sort(np.vstack([pc.F[:, [i, (i + 1) % 4]] for i in range(4)]), 1); e = e[e[:, 0] != e[:, 1]]; u, c = np.unique(e, axis=0, return_counts=True); edge = np.unique(u[c == 1])
        # 袖は腕だけに、ズボンの筒は足だけについていく
        for i, s in enumerate('LR'):
            t = (sst(-.10, .22, armT[ids]) if kind == 3 else sst(hipY - .02, hipY - .13, y[ids]) * (y[ids] > kneeY + .06) if kind == 4 else np.zeros(len(ids))) * (side[ids] == i)
            one = np.zeros(len(BONES)); one[bones[('uarm' if kind == 3 else 'thigh') + s]] = 1; pc.W = pc.W * (1 - t[:, None]) + one * t[:, None]
        if kind == 3:   # 上着の裾は、太ももと一緒に動く
            sk_ = sst(hipY + .03, hipY - .13, y[ids]) * (armT[ids] < .1); lf = sst(-.05, .05, pc.P[:, 0])
            for q, k_ in (('L', lf), ('R', 1 - lf)): one = np.zeros(len(BONES)); one[bones['thigh' + q]] = 1; t = sk_ * k_; pc.W = pc.W * (1 - t[:, None]) + one * t[:, None]
            pc.W /= pc.W.sum(1, keepdims=True)
        if kind in (3, 4):
            yy = y[ids]; pin = (np.maximum(sst(-.045, -.005, (P[ids] - neckP) @ nrm(np.array([0, 1., .5]))), .35 * sst(hipY + .13, hipY + .10, yy) * sst(hipY + .07, hipY + .10, yy) * happi) if kind == 3 else sst(hipY - .10, hipY - .04, yy))
            under = [q for q in pieces if np.ndim(q.kind) == 0 and q.kind == 4] if kind == 3 else []   # 上着は、ズボンの上にかぶせる
            Pb = P
            if kind == 3 and o['sex'] == 'female':   # 胸まわりはなめらかにして、布がゆったり落ちるようにする
                q = laplace(P, F[body], 40); q = q + normals(q, F[body]) * .022; k_ = (~arm & ~head & (y > hipY + .10) & collar)[:, None] * sst(neckP[1] - .06, neckP[1] - .14, y)[:, None]; Pb = P * (1 - k_) + q * k_
            pc = drape(pc, np.vstack([Pb, *[q.P for q in under]]), np.vstack([F[body], *[q.F + len(P) for q in under]]), pin, (.05 if kind == 3 else .035) if o['wt'] == 'average' else .02, cuts)
        pieces.append(pc); return ids, pc
    at = np.stack([P[:, 0], (y - hipY), np.where(arm, armT, -1.)], 1)
    waist = 1 - sst(hipY - .1, hipY + .35, y)
    sleeve, hem = (.92, hipY - .12) if happi else (.62, hipY - .10); cy = ankY + .03 if happi else kneeY + .07
    def arm_cut(i, q):
        a = j['uarm' + q]; ax = j['farm' + q] - a; sg = 1 if i == 0 else -1
        return (a + ax * sleeve, ax, lambda c, A: A.z > .15 and c.x * sg > 0)
    cut_top = [((0, hem, 0), (0, -1, 0), lambda c, A: A.z < .15), arm_cut(0, 'L'), arm_cut(1, 'R')]; cut_bot = [((0, cy, 0), (0, -1, 0), lambda c, A: True)]
    cloth(bot, np.full(len(P), .012) + (.018 * sst(ankY + .32, ankY + .05, y) if happi else .022 * sst(hipY, kneeY, y)) + .004, 6, 4, at, cut_bot)
    cloth(top, .012 + ((.022 if happi else .014) * waist + .034 * sst(hipY + .08, hipY - .04, y)) * ~arm + np.where(arm, np.clip(armT, 0, 1) * (.045 if happi else .022), 0) + (.006 if happi else 0), 22, 3, at, cut_top)
    for i, q in enumerate('LR'):
        v = P[np.unique(F[body])]; v = v[(v[:, 1] < ankY + (.05 if happi else .02)) & ((v[:, 0] > 0) == (i == 0))]; fd = j['toe' + q] - j['foot' + q]; fd[1] = 0; fd = nrm(fd); sdv = np.array([fd[2], 0, -fd[0]])
        hull = ConvexHull(v); tr = BVHTree.FromPolygons([Vector(x) for x in v], [list(map(int, x)) for x in hull.simplices]); c0 = v.mean(0) * [1, 0, 1] + [0, .045, 0]; ctr = c0 - fd * .0
        rows, cols = 15, 26; G_ = np.zeros((rows, cols, 3)); at_ = np.zeros((rows, cols, 3))
        for a in range(cols):
            for r_ in range(rows):
                az = 2 * np.pi * a / cols; el = np.radians(-88 + 176 * (r_ / (rows - 1))); d = fd * np.cos(az) * np.cos(el) * 2.1 + sdv * np.sin(az) * np.cos(el) + np.array([0, np.sin(el) * .8, 0]); d = d / np.linalg.norm(d)
                h = tr.ray_cast(Vector(ctr + d * .5), Vector(-d), .6); G_[r_, a] = (np.array(h[0]) if h[0] else ctr + d * .03) + d * .006
        for _ in range(2): G_ = (G_ * 2 + np.roll(G_, 1, 1) + np.roll(G_, -1, 1)) / 4; G_[1:-1] = (G_[1:-1] * 2 + G_[:-2] + G_[2:]) / 4
        low = G_[..., 1]; G_[..., 1] = np.where(low < .016, 0, low); fl = (low < .03) & (low >= .016); G_[..., 0] += np.where(fl, 1, 0) * nrm(G_ - ctr)[..., 0] * .004; G_[..., 2] += np.where(fl, 1, 0) * nrm(G_ - ctr)[..., 2] * .004
        at_[..., 0] = (G_ - ctr) @ fd; at_[..., 1] = G_[..., 1]; at_[..., 2] = (G_ - ctr) @ sdv
        sh_ = grid(G_, .505, .004, .69, .112, 'foot' + q, 5, True, at_); t = sst(ankY - .015, ankY + .04, sh_.P[:, 1])[:, None]; one = np.zeros(len(BONES)); one[bones['shin' + q]] = 1; sh_.W = sh_.W * (1 - t) + one * t; pieces.append(sh_)

    # --- 頭にかぶるもの：頭の中心から放射状に当てて形をとる ---
    hf = FM(head | (W0[:, bones['neck']] > .5), 4); tree = BVHTree.FromPolygons([Vector(p) for p in P], [list(map(int, f)) for f in F[hf] if abs(P[f][:, 0].mean()) < .080])
    hv = P[np.unique(F[FM(head, 4)])]; hc = np.array([0, ec[1] + .035, (hv[:, 2].min() + ec[2]) / 2 + .005])
    def shell(lo_, hi_, rows, cols, thick, sm=2):
        R_ = np.zeros((rows, cols)); D = np.zeros((rows, cols, 3))
        for a in range(cols):
            az = 2 * np.pi * a / cols; l0, h0 = lo_(az), hi_(az)
            for r in range(rows):
                el = np.radians(l0 + (h0 - l0) * r / (rows - 1)); d = np.array([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)])
                h = tree.ray_cast(Vector(hc + d * .3), Vector(-d), .3); D[r, a] = d; R_[r, a] = .3 - h[3] if h[0] else .09
        for _ in range(sm): R_ = (R_ + np.roll(R_, 1, 1) + np.roll(R_, -1, 1)) / 3
        t = np.array([[thick(r / (rows - 1), 2 * np.pi * a / cols) for a in range(cols)] for r in range(rows)])
        return hc + D * (R_ + t)[..., None]
    fr = lambda az: (1 + np.cos(az)) / 2           # 正面で1、後ろで0
    sd = lambda az: np.abs(np.sin(az))
    def line(az):   # 額 → もみあげ → うなじ
        g_ = abs(np.degrees((az + np.pi) % (2 * np.pi) - np.pi)); k_ = sst(54, 76, g_); return (20 if happi else 26) * (1 - k_) + k_ * (-14 + 12 * np.exp(-((g_ - 100) / 11) ** 2) - 36 * sst(108, 165, g_))
    H = shell(line, lambda az: 89, 11, 32, lambda r, az: .0005 + .013 * min(1, r * 2.6) + .0025 * np.sin(az * 7 + r * 9) * min(1, r * 2), 1)
    pieces.append(grid(H, .505, .75, .66, .995, 'head', 6, True, np.stack([np.tile(np.cos(np.arange(32) * np.pi / 16), (11, 1)), np.tile(np.sin(np.arange(32) * np.pi / 16), (11, 1)), np.tile(np.linspace(0, 1, 11)[:, None], (1, 32))], 2)))
    # 毛束：額、もみあげ、えりあしに、先の細い束を重ねて、帽子のような輪郭をくずす
    rg = np.random.default_rng(len(name) * 7 + ord(name[0]) + ord(name[-1])); cap_ = not happi; tf = []
    for a in np.linspace(-60, 60, 27): tf.append((a + rg.uniform(-3, 3), 10.5 if happi else 15, rg.uniform(*((4, 11) if happi else (7, 17))) if o['age'] != 'old' else rg.uniform(3, 7), rg.uniform(3, 4.6), rg.uniform(-9, 9)))
    for sg in (-1, 1):
        for a in np.linspace(64, 82, 5): tf.append((sg * a, 10, rg.uniform(20, 32) if o['sex'] == 'female' else rg.uniform(17, 24), 5, sg * rg.uniform(-4, 1)))
        for a in np.linspace(112, 176, 8): tf.append((sg * (a + rg.uniform(-3, 3)), -28, rg.uniform(14, 22), 6.5, rg.uniform(-6, 6)))
    for a0, e0, ln, wd, le in tf:
        g3 = np.zeros((5, 3, 3)); at3 = np.zeros((5, 3, 3))
        for r in range(5):
            t = r / 4; el = np.radians(e0 - ln * t)
            for c in range(3):
                az = np.radians(a0 + le * t * t + (1 - c) * wd * (1 - t * .93) ** .8); d = np.array([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)]); h = tree.ray_cast(Vector(hc + d * .3), Vector(-d), .3)
                g3[r, c] = hc + d * ((.3 - h[3] if h[0] else .09) + .0035 + (.0045 if c == 1 else 0) * min(1, t * 3) + .0045 * np.sin(t * 2.6)); at3[r, c] = [np.cos(a0 * .3 + c * .22), np.sin(a0 * .3 + c * .22), t * .5]
        pieces.append(grid(g3, .51, .80, .655, .985, 'head', 6, False, at3))
    if o['tail']:
        n, q = 9, 8; tl = np.zeros((n, q, 3)); back = hc + [0, .035, -.105]
        for a in range(n):
            t = a / (n - 1); c = back + np.array([0, .03 * np.sin(t * 3) - .20 * t * t, -.075 * np.sin(min(t * 2.2, 1.57))]); r = .008 + .021 * np.sin(np.pi * min(t * .85 + .12, 1)) * (1 - t * .55)
            for b in range(q): e = 2 * np.pi * b / q; tl[a, b] = c + [np.cos(e) * r, np.sin(e) * r * .6, np.sin(e) * r]
        pieces.append(grid(tl, .505, .75, .66, .995, 'head', 6, True, np.stack([np.tile(np.cos(np.arange(8) * np.pi / 4), (9, 1)), np.tile(np.sin(np.arange(8) * np.pi / 4), (9, 1)), np.tile(np.linspace(0, 1, 9)[:, None], (1, 8))], 2)))
    if happi:
        B = shell(lambda az: 9 - 9 * (1 - fr(az)), lambda az: 24 - 9 * (1 - fr(az)), 4, 32, lambda r, az: .0125 + .003 * np.sin(np.pi * r), 3)
        pieces.append(grid(B, .67, .76, .99, .80, 'head', 7, True))
        kn = hc + [0, .02, -.128]
        for s in (-1, 1):
            tt = np.array([[kn + [s * (.004 + .05 * t + (.022 * u)), -.115 * t + .01 * s, -.012 - .02 * np.sin(t * 2.5)] for u in (-.6, .6)] for t in np.linspace(0, 1, 6)])
            pieces.append(grid(tt, .67, .81, .75, .85, 'head', 7)); pieces.append(grid(tt[:, ::-1] + [0, 0, .002], .67, .81, .75, .85, 'head', 7))
    else:
        edge = lambda az: 12 * fr(az) + 5 * sd(az) - 4
        Cp = shell(edge, lambda az: 89, 9, 32, lambda r, az: .016 + .007 * np.sin(np.pi * r) + .014 * r, 4)
        pieces.append(grid(Cp, .67, .81, .99, .99, 'head', 8, True))
        az = np.linspace(-1.02, 1.02, 15); vis = np.zeros((4, 15, 3))
        for a, z in enumerate(az):
            f = (z / (2 * np.pi) * 32) % 32; i0 = int(f); e0 = Cp[0, i0] * (1 - f % 1) + Cp[0, (i0 + 1) % 32] * (f % 1); b = np.cos(z / 1.02 * np.pi / 2) ** .6
            for r in range(4): t = r / 3; vis[r, a] = e0 + np.array([np.sin(z) * .25, -.22 * t - .10 * abs(np.sin(z)), .95]) * (.068 * b * t) + [0, .004, -.004]
        pieces.append(grid(vis, .67, .755, .82, .795, 'head', 9)); pieces.append(grid(vis[:, ::-1] - [0, .003, 0], .84, .755, .99, .795, 'head', 10))
    q = pieces[0]; d = nrm(q.P - hc); az = np.arctan2(d[:, 0], d[:, 2]); q.B = np.clip((np.degrees(np.arcsin(d[:, 1])) - np.array([line(a) for a in az])) / 9, -3, 1); q.B[(q.P[:, 1] < neckP[1] + .06) | (np.abs(q.P[:, 0]) > .083)] = -3
    export(name, o, pieces, j)

# ---- Blender で軽くして、しわと陰を画像に焼く ----
def mesh(pieces, nm):
    P, fs, uv, W, A, K, n = [], [], [], [], [], [], 0
    for p in pieces: P.append(p.P); fs.append(p.F + n); uv.append(p.uv); W.append(p.W); A.append(p.A); K.append(np.broadcast_to(p.kind, len(p.F))); n += len(p.P)
    P, fs, uv, W, A, K = map(np.concatenate, (P, fs, uv, W, A, K)); me = bpy.data.meshes.new(nm)
    faces = [list(dict.fromkeys(map(int, f))) for f in fs]
    me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], faces); L = me.uv_layers.new(name='uv'); U = []
    for f, u, q in zip(fs, uv, faces): U += [u[list(f).index(v)] for v in q]
    L.data.foreach_set('uv', np.array(U).ravel()); at = me.attributes.new('A', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', A.astype('f').ravel())
    bb = me.attributes.new('B', 'FLOAT', 'POINT'); bb.data.foreach_set('value', np.concatenate([p.B if p.B is not None else np.zeros(len(p.P)) for p in pieces]).astype('f'))
    for an in 'ME':
        rr = me.attributes.new(an, 'FLOAT', 'POINT'); rr.data.foreach_set('value', np.concatenate([getattr(p, an) if getattr(p, an) is not None else np.zeros(len(p.P)) for p in pieces]).astype('f'))
    rr = me.attributes.new('R', 'FLOAT', 'POINT'); rr.data.foreach_set('value', np.concatenate([p.R if p.R is not None else np.zeros(len(p.P)) for p in pieces]).astype('f'))
    me.polygons.foreach_set('material_index', K.astype('i')); me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    ob = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(ob)
    for b, w in zip(BONES, W.T):
        vg = ob.vertex_groups.new(name=b)
        for i in np.nonzero(w > .01)[0]: vg.add([int(i)], float(w[i]), 'REPLACE')
    return ob, K

def mats(o):
    out = []
    def M(expr_color, bump):
        m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        out_ = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(em.outputs[0], out_.inputs[0])
        ob = nt.nodes.new('ShaderNodeTexCoord').outputs['Object']; a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'A'; s = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(a.outputs['Vector'], s.inputs[0])
        def ma(op, *x):
            n = nt.nodes.new('ShaderNodeMath'); n.operation = op
            for i, q in enumerate(x):
                if isinstance(q, (int, float)): n.inputs[i].default_value = q
                else: nt.links.new(q, n.inputs[i])
            return n.outputs[0]
        def ss(lo, hi, x): 
            n = nt.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; n.clamp = True
            for i, q in ((0, x), (1, min(lo, hi)), (2, max(lo, hi)), (3, 0 if lo < hi else 1), (4, 1 if lo < hi else 0)):
                if isinstance(q, (int, float)): n.inputs[i].default_value = q
                else: nt.links.new(q, n.inputs[i])
            return n.outputs[0]
        def noise(scale, detail=3, st=(1, 1, 1), dist=0):
            mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = st; nt.links.new(ob, mp.inputs[0])
            n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Distortion'].default_value = dist; nt.links.new(mp.outputs[0], n.inputs['Vector']); return n.outputs[0]
        def mix(f, c1, c2):
            n = nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'
            for i, q in ((0, f), (6, c1), (7, c2)):
                if isinstance(q, (int, float)): n.inputs[i].default_value = q
                elif isinstance(q, tuple): n.inputs[i].default_value = (*q, 1)
                else: nt.links.new(q, n.inputs[i])
            return n.outputs[2]
        env = dict(X=s.outputs[0], Y=s.outputs[1], Z=s.outputs[2], ma=ma, ss=ss, noise=noise, mix=mix)
        c = expr_color(env); nt.links.new(c, em.inputs[0]) if not isinstance(c, tuple) else setattr(em.inputs[0], 'default_value', (*c, 1))
        if bump:
            b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump[1]; b.inputs['Distance'].default_value = bump[2]; nt.links.new(bump[0](env), b.inputs['Height']); nt.links.new(b.outputs[0], em.inputs['Normal'])
        out.append(m)
    sk, hr, old = tuple(x * y for x, y in zip(o['skin'], (.86, .80, .74))), o['hair'], o['age'] == 'old'; D = lambda c, k: tuple(x * k for x in c)
    mul = lambda e, *x: x[0] if len(x) == 1 else e['ma']('MULTIPLY', x[0], mul(e, *x[1:]))
    def nt_(e, nm='B'):
        nt = e['X'].node.id_data; a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = nm; return a.outputs['Fac']
    def strand(e):
        nt = e['X'].node.id_data; c = nt.nodes.new('ShaderNodeCombineXYZ'); n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = 4
        for i, (q, k) in enumerate(((e['X'], 26), (e['Y'], 26), (e['Z'], 2.2))): nt.links.new(e['ma']('MULTIPLY', q, k), c.inputs[i])
        nt.links.new(c.outputs[0], n.inputs['Vector']); return n.outputs[0]
    def skin(e):
        ma, ss, mix, X, Y, Z = e['ma'], e['ss'], e['mix'], e['X'], e['Y'], e['Z']
        c = mix(ss(.35, .7, e['noise'](28, 4)), D(sk, .93), (sk[0] * 1.03, sk[1] * .97, sk[2] * .95))
        # 大きなむら、毛穴、そばかす、日焼け
        c = mix(mul(e, ss(.52, .72, e['noise'](9, 3)), .45), c, (sk[0] * .97, sk[1] * .84, sk[2] * .78)); c = mix(mul(e, ss(.5, .68, e['noise'](1100, 1)), .20), c, D(sk, .72))
        c = mix(mul(e, ss(.70, .76, e['noise'](190, 1)), .30), c, (sk[0] * .60, sk[1] * .42, sk[2] * .34)); c = mix(mul(e, ss(.84, .87, e['noise'](110, 0)), .5), c, (sk[0] * .50, sk[1] * .36, sk[2] * .30))
        c = mix(mul(e, nt_(e, 'R'), .55), c, (sk[0] * 1.02, sk[1] * .66, sk[2] * .58))
        front = ss(-.3, 0, Z); ax = X    # X: 目の中心からの左右の距離（目の間隔が単位）
        cheek = mul(e, ss(.55, .1, ma('ABSOLUTE', ma('SUBTRACT', ax, .05))), ss(.38, .05, ma('ABSOLUTE', ma('ADD', Y, .55))), front, .38)
        c = mix(cheek, c, (sk[0] * 1.0, sk[1] * .72, sk[2] * .66))
        mid = ma('ADD', X, .5)            # 顔の中心線からの距離
        lip = ss(.15, .75, nt_(e, 'M'))
        c = mix(ma('MULTIPLY', lip, .75 if o['sex'] == 'male' else .70), c, (sk[0] * .74, sk[1] * .42, sk[2] * .40) if o['sex'] == 'male' else (.62, .19, .18)); c = mix(mul(e, ss(.80, 1., nt_(e, 'M')), .55), c, (.22, .07, .06))
        arch = ma('ADD', .30, ma('MULTIPLY', -.32, ma('POWER', ma('ABSOLUTE', ma('SUBTRACT', ax, .08)), 2.0)))
        brow = mul(e, ss(.105 if o['sex'] == 'male' else .07, .045 if o['sex'] == 'male' else .03, ma('ABSOLUTE', ma('SUBTRACT', Y, arch))), ss(.42, .33, ma('ABSOLUTE', ma('SUBTRACT', ax, .03))), front, ma('ADD', .52, ma('MULTIPLY', .34, ss(.30, .68, e['noise'](1300, 2, (.18, 1, .6))))))
        c = mix(brow, c, hr if not old else (.25, .23, .22))
        lid = mul(e, ss(.36, .26, ma('ABSOLUTE', ax)), ss(.13, .06, ma('ABSOLUTE', ma('SUBTRACT', Y, .09))), front, .30)
        c = mix(lid, c, D(sk, .50)); c = mix(mul(e, ss(.25, .85, nt_(e, 'E')), .92), c, (.035, .020, .016))
        if o['sex'] == 'male': c = mix(mul(e, ss(.75, .55, mid), ss(-.75, -.95, Y), ss(-1.9, -1.6, Y), front, ma('ADD', .16, ma('MULTIPLY', .40, ss(.50, .62, e['noise'](900, 1))))), c, (.28, .25, .24))
        hl = nt_(e); return e['mix'](mul(e, ss(-.9, .5, hl), ss(.36, .62, e['noise'](420, 2, (1, 1, .25)))), c, D(hr, 1.1))
    M(skin, (lambda e: e['ma']('ADD', e['noise'](160 if not old else 90, 4), e['ma']('MULTIPLY', .5, e['ma']('ADD', e['noise'](900, 1), e['noise'](2200, 1) if not old else e['ma']('MULTIPLY', 3., e['noise'](60, 3, (.25, 1, 1), 1.0))))), .4 if not old else .7, .002))
    def eye(e):
        r = e['ma']('SQRT', e['ma']('ADD', e['ma']('POWER', e['X'], 2.), e['ma']('POWER', e['Y'], 2.)))
        ma, ss, mix = e['ma'], e['ss'], e['mix']; ang = ma('ARCTAN2', e['Y'], e['X']); fib = ma('ADD', .5, ma('MULTIPLY', .5, ma('SINE', ma('ADD', ma('MULTIPLY', ang, 37.), ma('MULTIPLY', e['noise'](900, 2), 14.)))))
        iris = mix(fib, (.075, .036, .016), (.20, .10, .045)); iris = mix(ss(.37, .45, r), iris, (.02, .011, .008)); white = mix(ss(.55, .95, r), (.80, .77, .74), (.66, .46, .42)); white = mix(mul(e, ss(.60, .66, e['noise'](500, 3)), .25), white, (.70, .30, .26))
        c = mix(ss(.47, .43, r), white, iris); return mix(ss(.20, .17, r), c, (.004, .004, .004))
    M(eye, None); M(lambda e: (.82, .79, .72), None)
    # 服。赤=明るさ、緑=主な色の割合（色はゲーム側で決める）
    fold = lambda e, k=1: e['ma']('ADD', e['noise'](7 * k, 2, (1, 1, .55), 1.6), e['ma']('MULTIPLY', .45, e['noise'](19 * k, 2, (1, 1, .5), 1.2)))
    ma2 = lambda e: e['ma']('ADD', e['noise'](38, 3, (1, 1, .6), .6), e['ma']('MULTIPLY', .25, e['noise'](420, 1)))
    def shade(e, m, k=1):
        s = e['ma']('ADD', .84, e['ma']('MULTIPLY', .07, e['ss'](.3, .7, e['noise'](5, 3)))); s = e['ma']('ADD', s, e['ma']('MULTIPLY', .05, e['noise'](300, 1)))
        return s, m
    def comb(e, s, m):
        c = e['mix'](m, (1., 0., 0.), (1., 1., 0.)); d = e['mix'](s, (0., 0., 0.), (1., 0., 0.)); nt = c.node.id_data
        a, b, o_ = nt.nodes.new('ShaderNodeSeparateColor'), nt.nodes.new('ShaderNodeSeparateColor'), nt.nodes.new('ShaderNodeCombineColor')
        nt.links.new(c, a.inputs[0]); nt.links.new(d, b.inputs[0]); nt.links.new(b.outputs[0], o_.inputs[0]); nt.links.new(a.outputs[1], o_.inputs[1]); return o_.outputs[0]
    def topc(e):
        ma, ss, X, Y, Z = e['ma'], e['ss'], e['X'], e['Y'], e['Z']; s, _ = shade(e, 1)
        if o['wear'] == 'tee': m = ma('SUBTRACT', 1., mul(e, ss(.50, .53, Z), 1.))   # 袖口だけ別の色
        else:
            # えり（前の中央の縦帯）、袖の帯、肩の帯は2つ目の色
            fy = e['front']; edge = ma('SUBTRACT', ma('ABSOLUTE', X), ma('MAXIMUM', .004, ma('MULTIPLY', .20, ma('SUBTRACT', Y, .13))))
            lap = mul(e, ma('MAXIMUM', ss(.003, -.003, edge), mul(e, ss(.013, .019, edge), ss(.037, .031, edge))), fy, ss(-.5, -.6, Z))
            belt = mul(e, ss(.031, .025, ma('ABSOLUTE', ma('SUBTRACT', Y, .10))), ss(-.5, -.6, Z)); cuff = mul(e, ss(.65, .67, Z), ss(.77, .75, Z))
            m = ma('SUBTRACT', 1., ma('MINIMUM', 1., ma('ADD', ma('ADD', lap, belt), cuff)))
        return comb(e, s, m)
    def with_front(fn):
        def f(e):
            nt = e['X'].node.id_data; n = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new([x for x in nt.nodes if x.type == 'TEX_COORD'][0].outputs['Object'], n.inputs[0]); e['front'] = e['ss'](.0, -.02, n.outputs[1]); return fn(e)
        return f
    M(with_front(topc), (lambda e: ma2(e), .5, .004)); 
    M(lambda e: comb(e, shade(e, 1)[0], 0.0), (lambda e: ma2(e), .5, .004))
    M(lambda e: comb(e, e['mix'](e['ss'](.018, .021, e['Y']), (.62,) * 3, (.80,) * 3), e['ss'](.018, .020, e['Y'])), (lambda e: e['noise'](60, 2), .3, .004))
    M(lambda e: e['mix'](e['ss'](.3, .72, strand(e)), D(hr, .6), D(hr, 1.55)), (lambda e: strand(e), .8, .006))
    M(lambda e: comb(e, .8, 0.), (lambda e: e['noise'](40, 2, (.3, .3, 2)), .8, .006))
    M(lambda e: comb(e, .8, 1.), (lambda e: e['noise'](30, 2), .3, .004)); M(lambda e: comb(e, .8, 1.), None); M(lambda e: comb(e, .4, 1.), None); M(lambda e: e['mix'](e['ss'](.6, -.3, e['Z']), (.20, .045, .04), (.03, .006, .006)), None)
    return out

def export(name, o, pieces, j):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    hi, K = mesh(pieces, 'hi'); lo, _ = mesh(pieces, 'lo'); ms = mats(o)
    for m in ms: hi.data.materials.append(m)
    # 顔は細かく残し、ほかは減らす
    me = lo.data; hd = np.zeros(len(me.vertices)); co = np.array([v.co for v in me.vertices]); neck = j['neck'][1]
    vg = lo.vertex_groups.new(name='red'); hand = np.concatenate([p.W[:, [BONES.index('handL'), BONES.index('handR')]].sum(1) for p in pieces])
    facev = np.concatenate([getattr(p, 'face', np.zeros(len(p.P), bool)) for p in pieces])
    for i, c in enumerate(co): vg.add([i], float(0. if facev[i] else .97 if c[2] > neck + .05 and c[1] < .03 else .975 if hand[i] > .5 else 1.), 'REPLACE')
    bpy.context.view_layer.objects.active = lo; lo.select_set(True)
    tri = sum(len(p.vertices) - 2 for p in me.polygons); want = 10400
    d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = want / tri; d.vertex_group = 'red'; d.vertex_group_factor = 60.; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    kinds = {m_.name: [pl.material_index for pl in m_.polygons] for m_ in (hi.data, me)}
    img = lambda n, s, c: bpy.data.images.new(n, s, s, float_buffer=not c); me.materials.clear(); m = bpy.data.materials.new('t'); m.use_nodes = True; me.materials.append(m)
    def spread(m_, sign):
        kd = np.zeros(len(m_.vertices))
        for pl in m_.polygons: kd[list(pl.vertices)] = kinds[m_.name][pl.index] % 11
        c_ = np.zeros(len(m_.vertices) * 3, 'f'); m_.vertices.foreach_get('co', c_); c_[0::3] += sign * 4 * kd; m_.vertices.foreach_set('co', c_); m_.update()
    me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), 'i')); node = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = node
    hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; b = sc.render.bake; b.use_selected_to_active = True; b.cage_extrusion = .012; b.max_ray_distance = .03; b.margin = 12; spread(hi.data, 1); spread(me, 1)
    res = {}
    for typ, size, spp in (('DIFFUSE', 2048, 1), ('NORMAL', 2048, 1), ('AO', 512, 48)):
        im = img(typ, size, False); im.colorspace_settings.name = 'Non-Color'; node.image = im; sc.cycles.samples = spp
        kw = dict(pass_filter={'COLOR'}) if typ == 'DIFFUSE' else {}
        if typ == 'AO': spread(me, -1); b.use_selected_to_active = False; hi.select_set(False); hi.hide_render = True
        bpy.ops.object.bake(type=typ, **kw); a = np.zeros(size * size * 4, 'f'); im.pixels.foreach_get(a); a = a.reshape(size, size, 4)[::-1, :, :3]; res[typ] = a.reshape(1024, 2, 1024, 2, 3).mean((1, 3)) if size == 2048 else a
    fr_ = res['NORMAL'][262:598, 86:320].copy(); res['NORMAL'][:, :512] = res['NORMAL'][:, :512] * .5 + np.array([.5, .5, 1.]) * .5; res['NORMAL'][262:598, 86:320] = fr_ * .85 + np.array([.5, .5, 1.]) * .15   # 肌は細かな凹凸をおさえる
    ao = np.array(Image.fromarray((np.clip(res['AO'][..., 0], 0, 1) * 255).astype('u1')).resize((1024, 1024), 2)) / 255.; ao = .35 + .65 * ao ** .9
    c = res['DIFFUSE'] * np.where(np.indices((1024, 1024))[1][..., None] < 512, ao[..., None], np.stack([.45 + .55 * ao, np.ones_like(ao), np.ones_like(ao)], 2))
    hr = (slice(0, 256), slice(512, 682)); c[hr] = res['DIFFUSE'][hr] * ao[hr][..., None]
    c[203:262, 170:230] = res['DIFFUSE'][203:262, 170:230]      # 目玉には陰を焼きこまない
    s = np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055)
    Image.fromarray((np.clip(s, 0, 1) * 255).astype('u1')).save(f'{OUT}/{name}.jpg', quality=82, subsampling=0, optimize=True)
    Image.fromarray((np.clip(res['NORMAL'], 0, 1) * 255).astype('u1')).resize((1024, 1024), 1).save(f'{OUT}/{name}_n.jpg', quality=74, subsampling=0, optimize=True)
    # 頂点を UV ごとに分けて書き出す
    me.calc_loop_triangles(); uv = np.zeros(len(me.loops) * 2, 'f'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    P = np.array([(v.co.x, v.co.z, -v.co.y) for v in me.vertices]); Nn = np.array([(v.normal.x, v.normal.z, -v.normal.y) for v in me.vertices]); names = [g.name for g in lo.vertex_groups]
    Wt = np.zeros((len(P), len(BONES)))
    for v in me.vertices:
        for g_ in v.groups:
            if names[g_.group] in BONES: Wt[v.index, BONES.index(names[g_.group])] = g_.weight
    from scipy.spatial import cKDTree
    sk0 = pieces[0]; dd, ii = cKDTree(sk0.P).query(P, 4); wd = 1 / (dd + 1e-4); St = (sk0.S[ii] * wd[..., None]).sum(1) / wd.sum(1, keepdims=True); St[(dd[:, 0] > .004) | (P[:, 1] < neck)] = 0   # 力み顔の動き
    key, idx, vi, vu = {}, [], [], []
    for t in me.loop_triangles:
        for lp in t.loops:
            v = me.loops[lp].vertex_index; kk = (v, *np.round(uv[lp] * 2048).astype(int))
            if kk not in key: key[kk] = len(vi); vi.append(v); vu.append(uv[lp])
            idx.append(key[kk])
    vi = np.array(vi); od = np.argsort(-Wt[vi], 1)[:, :4]; w = np.take_along_axis(Wt[vi], od, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-6); wq = np.round(w * 255); wq[:, 0] += 255 - wq.sum(1)
    n = len(vi); blob = b''.join([np.round(P[vi] / 2 * 32767).astype('<i2').tobytes(), np.round(np.clip(np.array(vu), 0, 1) * 65535).astype('<u2').tobytes(), np.round(Nn[vi] * 127).astype('i1').tobytes(), od.astype('u1').tobytes(), wq.astype('u1').tobytes(), np.round(np.clip(St[vi] / .02, -1, 1) * 127).astype('i1').tobytes(), np.array(idx, '<u2').tobytes()])
    open(f'{OUT}/{name}.bin', 'wb').write(blob)
    J_ = json.load(open(f'{OUT}/people.json')) if os.path.exists(f'{OUT}/people.json') else {}
    J_[name] = dict(n=n, i=len(idx), h=o['h'], joints={k: [round(float(x), 4) for x in v] for k, v in j.items()}); json.dump(J_, open(f'{OUT}/people.json', 'w'), separators=(',', ':'))
    print('OK', name, n, len(idx) // 3, len(blob) // 1024, 'KB', flush=True)

for nm in sys.argv[2:] or PEOPLE: build(nm, PEOPLE[nm])
