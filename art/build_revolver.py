# Heavy revolver for DEAD AIR. Blender axes: +Y barrel, +Z up, +X right. Game (x,y,z) = Blender (x,z,-y). Metres.
import bpy, bmesh, math
from mathutils import Vector, Matrix
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for c in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
    for d in list(c):
        if d.users == 0: c.remove(d)
SC = bpy.context.scene
# ---- game materials: flat colour + emissive + gloss, read by the exporter ----
def mat(name, hx, e=0.0, g=0.0):
    m = bpy.data.materials.new(name); m['hex'] = '%06x' % hx; m['e'] = float(e); m['g'] = float(g)
    lin = [(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in ((hx >> 16 & 255) / 255, (hx >> 8 & 255) / 255, (hx & 255) / 255)]
    m.diffuse_color = (*lin, 1); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin, 1)
    b.inputs['Roughness'].default_value = .75 - .45 * g; b.inputs['Metallic'].default_value = .35 if g > .8 else 0
    if e: b.inputs['Emission Color'].default_value = (*lin, 1); b.inputs['Emission Strength'].default_value = e * 2.5
    return m
STEEL = mat('Steel', 0xb8b3d6, g=.95); CHROME = mat('Chrome', 0xd9d6ee, g=.95); DARK = mat('DarkSteel', 0x8f88b8, g=.9); CYL = mat('CylinderSteel', 0xcac5e6, g=.95)
INK = mat('Ink', 0x1c1630, g=.4); BORE = mat('Bore', 0x0d0a18); PEARL = mat('Pearl', 0xe9e2f4, g=.75); MAG = mat('GripMagenta', 0xFF2E88, g=.7)
NEON = mat('NeonMagenta', 0xFF2E88, e=.8); TEAL = mat('NeonTeal', 0x6ff7ea, e=1); BRASS = mat('Brass', 0xd9a45c, g=.9)
# ---- moving groups: pivots match src/hands.js so the existing animation keeps working ----
PIV = {'body': (0, 0, 0), 'trigger': (0, .018, -.012), 'swing': (-.012, .05, -.006), 'cyl': (0, .05, .022), 'hammer': (0, -.034, .03)}
root = bpy.data.objects.new('Revolver', None); root.empty_display_size = .02; SC.collection.objects.link(root); PART = {}
for k, p in PIV.items():
    e = bpy.data.objects.new('PART_' + k, None); e.empty_display_size = .01; e.location = p; e['part'] = k; SC.collection.objects.link(e); e.parent = root; PART[k] = e
def link(name, bm, m, part):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m)
    o = bpy.data.objects.new(name, me); SC.collection.objects.link(o)
    if part: o.parent = PART[part]; o.matrix_parent_inverse = Matrix.Translation(-Vector(PIV[part]))
    return o
def prism(name, pts, x0, x1, m, part='body', xf=None):  # (forward, up) outline extruded across x
    bm = bmesh.new(); a = [bm.verts.new((x0, f, u)) for f, u in pts]; b = [bm.verts.new((x1, f, u)) for f, u in pts]; n = len(pts)
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    if xf: bmesh.ops.transform(bm, matrix=xf, verts=bm.verts)
    return link(name, bm, m, part)
def cyl(name, c, r, l, m, part='body', axis='Y', seg=16, r2=None, rot=0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=l)
    R = Matrix.Rotation(-math.pi / 2, 4, 'X') if axis == 'Y' else Matrix.Rotation(math.pi / 2, 4, 'Y') if axis == 'X' else Matrix()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ R @ Matrix.Rotation(rot, 4, 'Z'), verts=bm.verts); return link(name, bm, m, part)
def box(name, c, s, m, part='body', rx=0, xf=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); M = Matrix.Translation(c) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((*s, 1)); bmesh.ops.transform(bm, matrix=(xf @ M) if xf else M, verts=bm.verts); return link(name, bm, m, part)
def act(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def cut(o, cutters):  # exact boolean, cutters keep their own material on the new faces
    for c in cutters:
        d = o.modifiers.new('cut', 'BOOLEAN'); d.operation = 'DIFFERENCE'; d.solver = 'EXACT'; d.object = c
        if hasattr(d, 'material_mode'): d.material_mode = 'TRANSFER'
        act(o); bpy.ops.object.modifier_apply(modifier=d.name)
    for c in cutters: bpy.data.objects.remove(c, do_unlink=True)
    return o
def fin(o, w=0, seg=2, ang=32):  # bevel + weighted normals, left live in the .blend
    for p in o.data.polygons: p.use_smooth = True
    if hasattr(o.data, 'use_auto_smooth'): o.data.use_auto_smooth = True; o.data.auto_smooth_angle = math.radians(ang)
    if w:
        b = o.modifiers.new('Bevel', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(ang); b.harden_normals = False; b.miter_outer = 'MITER_ARC'
    n = o.modifiers.new('WeightedNormal', 'WEIGHTED_NORMAL'); n.keep_sharp = True; n.weight = 60; return o
def spline(P, n=5):  # Catmull-Rom through 2D points
    out = []; Q = [P[0]] + list(P) + [P[-1]]
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for k in range(n):
            t = k / n; out.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return out + [tuple(P[-1])]
AX = .0395; CY = .022  # bore axis height, cylinder axis height
# ---- frame ----
fr = prism('Frame', [(.096, .0625), (.096, -.012), (.088, -.0205), (-.012, -.0205), (-.022, -.027), (-.048, -.019)] + spline([(-.0585, -.004), (-.0560, .0065), (-.0455, .0130), (-.0400, .0230), (-.0370, .0360), (-.0290, .0480), (-.0170, .0575), (-.0040, .0625)], 3), -.0135, .0135, STEEL)
cut(fr, [prism('w', [(.0195, -.0105), (.0845, -.0105), (.0845, .0535), (.0195, .0535)], -.05, .05, INK, None)]); fin(fr, .0032, 2)
fin(cyl('RecoilShield', (0, .0137, CY), .0282, .0116, STEEL, seg=28), .0025, 2)
fin(prism('TopStrapInlay', [(.082, .0605), (.082, .0640), (.012, .0640), (.008, .0605)], -.0062, .0062, DARK), .001, 1)
# ---- barrel ----
fin(cyl('Barrel', (0, .167, AX), .0140, .146, CHROME, seg=24))
fin(prism('VentRib', [(.092, .0592), (.248, .0592), (.250, .0635), (.092, .0635)], -.0058, .0058, DARK), .0010, 1)
for i, f in enumerate([.096, .1225, .149, .1755, .202, .2285]): fin(prism('RibPost%d' % i, [(f - .006, .0510), (f + .004, .0510), (f + .007, .0600), (f - .003, .0600)], -.0044, .0044, DARK), .0007, 1)
lug = prism('Underlug', [(.092, .037), (.092, .003), (.100, .000), (.206, .004), (.226, .014), (.236, .026), (.236, .037)], -.0102, .0102, STEEL)
sl = [(.112, .0125), (.118, .0085), (.198, .0105), (.210, .0165), (.204, .0205), (.118, .0205), (.112, .0165)]
cut(lug, [prism('sl', sl, -.03, -.0080, INK, None), prism('sr', sl, .0080, .03, INK, None)]); fin(lug, .0022, 2)
for s in (-1, 1): fin(prism('NeonStrip' + 'LR'[s > 0], [(.119, .0128), (.200, .0142), (.203, .0166), (.119, .0166)], *sorted((s * .0070, s * .0094)), NEON))
mz = cyl('MuzzleBrake', (0, .253, AX), .0172, .030, INK, seg=24)
cut(mz, [cyl('mb', (0, .264, AX), .0086, .042, BORE, None, seg=16)] + [box('mv%d%d' % (i, s > 0), (s * .0165, .2465 + i * .0095, AX + .0035), (.008, .0045, .016), BORE, None) for i in range(2) for s in (-1, 1)]); fin(mz, .0014, 2)
fin(cyl('MuzzleRing', (0, .2365, AX), .0160, .0030, NEON, seg=24))
# ---- sights ----
fin(prism('FrontSightBase', [(.216, .0625), (.250, .0625), (.248, .0670), (.220, .0670)], -.0046, .0046, INK), .0008, 1)
fin(prism('FrontSight', [(.221, .0660), (.247, .0660), (.247, .0790), (.241, .0800), (.228, .0715)], -.0026, .0026, NEON), .0008, 1)
rs = box('RearSight', (0, .000, .0672), (.021, .012, .0110), INK); cut(rs, [box('n', (0, 0, .0745), (.0062, .05, .0100), INK, None)]); fin(rs, .0010, 1)
for s in (-1, 1): fin(cyl('SightDot' + 'LR'[s > 0], (s * .0066, -.0058, .0690), .0016, .0014, TEAL, seg=8))
# ---- latch, screws ----
lt = box('Latch', (-.0150, .000, .0235), (.0050, .019, .0100), INK); fin(lt, .0016, 2)
for i in range(3): fin(box('LatchRib%d' % i, (-.0178, -.0055 + i * .0050, .0235), (.0014, .0020, .0078), DARK))
for i, (f, u, r) in enumerate([(-.026, -.006, .0036), (.001, -.0120, .0030), (.0905, -.004, .0030), (.0905, .046, .0026)]):
    for s in (-1, 1): fin(cyl('Screw%d%s' % (i, 'LR'[s > 0]), (s * .0136, f, u), r, .0016, BRASS if i == 0 else DARK, axis='X', seg=10), .0004, 1); fin(box('Slot%d%s' % (i, 'LR'[s > 0]), (s * .0143, f, u), (.0008, r * 1.5, .0009), INK, rx=.6 + i))
# ---- trigger guard ----
out = spline([(.060, -.0175), (.056, -.033), (.042, -.0440), (.020, -.0452), (.002, -.0380), (-.008, -.0230)], 4); C = (.026, -.020)
inn = [(C[0] + (f - C[0]) * .855, C[1] + (u - C[1]) * .84) for f, u in out]; fin(prism('TriggerGuard', out + inn[::-1], -.0052, .0052, DARK), .0014, 1)
# ---- grip: local (z, y) outline, tilted like the hand expects ----
def G(z, y): return (-(-.2764 * y + .9611 * z + .024), .9611 * y + .2764 * z - .012)
gxf = [G(z, y) for z, y in spline([(-.0115, .004), (-.0125, -.012), (-.0085, -.024), (-.0112, -.040), (-.0085, -.056), (-.0112, -.076), (-.0150, -.094)], 4) + spline([(.0400, -.096), (.0365, -.074), (.0350, -.046), (.0370, -.020), (.0340, .002), (.0260, .010)], 4)]
fin(prism('Grip', gxf, -.0146, .0146, PEARL), .0062, 2, 40)
pn = prism('GripPanels', [G(z, y) for z, y in [(-.0020, -.012), (.0240, -.007), (.0290, -.026), (.0275, -.050), (.0305, -.082), (-.0020, -.079), (.0010, -.056), (-.0015, -.036)]], -.0168, .0168, MAG)
gm = Matrix.Translation((0, -.024, -.012)) @ Matrix.Rotation(-.28, 4, 'X'); fin(pn, .0016, 1)
for i, y in enumerate([-.0175, -.0235, -.0295, -.0590, -.0650, -.0710]): fin(box('GripRib%d' % i, (0, -.0138, y), (.0350, .0190, .0024), INK, rx=.22, xf=gm))
fin(cyl('Medallion', (0, *G(.0135, -.0435)), .0084, .0350, BRASS, axis='X', seg=18), .0008, 1)
st = [((.0060 if i % 2 == 0 else .0026) * math.cos(math.pi / 2 + i * math.pi / 5), (.0060 if i % 2 == 0 else .0026) * math.sin(math.pi / 2 + i * math.pi / 5)) for i in range(10)]; c = G(.0135, -.0435)
fin(prism('MedallionStar', [(c[0] + a, c[1] + b) for a, b in st], -.0182, .0182, INK))
fin(prism('ButtCap', [G(z, y) for z, y in [(-.0172, -.091), (.0415, -.094), (.0425, -.1045), (-.0150, -.1035)]], -.0168, .0168, CHROME), .0034, 2)
# ---- crane (swings out) ----
fin(cyl('CraneHub', (0, .0813, CY), .0110, .0048, DARK, 'swing', seg=16), .0008, 1); fin(prism('CraneArm', [(.0792, -.009), (.0836, -.009), (.0836, .020), (.0792, .020)], -.0125, .0020, DARK, 'swing'), .0010, 1)
# ---- cylinder ----
cy = cyl('Cylinder', (0, .050, CY), .0292, .056, CYL, 'cyl', seg=36, rot=math.pi / 36); H = .0175; ch = [math.pi / 2 + i * math.pi / 3 for i in range(6)]
cs = [cyl('c%d' % i, (H * math.cos(a), .076, CY + H * math.sin(a)), .0063, .02, BORE, None, seg=12) for i, a in enumerate(ch)]
for i, a in enumerate(ch):
    a += math.pi / 6; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=.0072, radius2=.0072, depth=.05); bmesh.ops.transform(bm, matrix=Matrix.Translation((.0318 * math.cos(a), .0765, CY + .0318 * math.sin(a))) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), verts=bm.verts); cs.append(link('f%d' % i, bm, DARK, None))
cut(cy, cs); fin(cy, .0011, 1)
for i, a in enumerate(ch):
    x, z = math.cos(a), math.sin(a); n = box('Notch%d' % i, (0, .0325, .0288), (.0048, .0070, .0014), INK, 'cyl'); n.data.transform(Matrix.Translation((0, 0, CY)) @ Matrix.Rotation(math.pi / 2 - a, 4, 'Y')) ; fin(n)
    fin(cyl('Rim%d' % i, (H * x, .0214, CY + H * z), .0080, .0022, BRASS, 'cyl', seg=14), .0004, 1); fin(cyl('Primer%d' % i, (H * x, .0201, CY + H * z), .0030, .0008, INK, 'cyl', seg=8))
fin(cyl('Star', (0, .0213, CY), .0074, .0024, CHROME, 'cyl', seg=6), .0005, 1); fin(cyl('EjectorRod', (0, .102, CY), .0032, .050, CHROME, 'cyl', seg=10)); fin(cyl('EjectorTip', (0, .124, CY), .0048, .009, INK, 'cyl', seg=10), .0008, 1)
# ---- trigger, hammer ----
def rel(p, L): return [(PIV[p][1] + f, PIV[p][2] + u) for f, u in L]
fin(prism('Trigger', rel('trigger', spline([(.0035, .005), (.0035, -.006), (.0060, -.015), (.0110, -.0235)], 3) + spline([(.0075, -.0250), (.0010, -.0165), (-.0030, -.006), (-.0035, .005)], 3)), -.0036, .0036, INK, 'trigger'), .0010, 1)
fin(prism('Hammer', rel('hammer', [(.007, -.010), (.008, .012), (.0135, .021), (.0130, .030), (.002, .0325), (-.010, .0375), (-.013, .031), (-.006, .021), (-.006, -.010)]), -.0046, .0046, DARK, 'hammer'), .0014, 1)
fin(prism('HammerSpur', rel('hammer', [(-.004, .0350), (-.013, .0415), (-.0255, .0400), (-.0245, .0345), (-.012, .0300), (-.005, .0300)]), -.0074, .0074, INK, 'hammer'), .0014, 1)
for i in range(3): fin(box('SpurRib%d' % i, (0, -.034 - .0120 - i * .0042, .03 + .0412 - i * .0004), (.0120, .0015, .0014), DARK, 'hammer'))
# ---- preview rig ----
for n, loc, e, col in (('Key', (-.5, -.35, .6), 7, (1, .93, .9)), ('Rim', (.5, .4, .3), 6, (.3, 1, .95)), ('Fill', (-.4, .5, -.1), 2, (.7, .5, 1))):
    L = bpy.data.lights.new(n, 'AREA'); L.energy = e; L.size = .4; L.color = col; o = bpy.data.objects.new(n, L); o.location = loc; o.rotation_euler = (Vector((0, .08, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); SC.collection.objects.link(o)
w = SC.world or bpy.data.worlds.new('World'); SC.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.055, .04, .11, 1)
SC.view_settings.view_transform = 'Standard'
dg = bpy.context.evaluated_depsgraph_get(); T = {}
for o in SC.objects:
    if o.type == 'MESH':
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); T[o.parent['part']] = T.get(o.parent['part'], 0) + len(me.loop_triangles)
SC['pivots'] = {k: list(v) for k, v in PIV.items()}
print('objects', sum(o.type == 'MESH' for o in SC.objects), 'triangles', T, sum(T.values()))
