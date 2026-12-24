# Shared modelling helpers for the DEAD AIR guns. Blender axes: +Y barrel, +Z up, +X right; game (x,y,z) = Blender (x,z,-y). Metres.
# A build script calls start(), adds pieces, then finish(). Run one with: blender -b -P art/build_smg.py
import bpy, bmesh, math, os
from mathutils import Vector, Matrix
SC = bpy.context.scene; ART = os.path.dirname(os.path.abspath(__file__)); PIV, PART = {}, {}
def start(name, pivots):
    """Empties the scene and makes one PART_* empty per moving group, placed at its pivot."""
    global SC
    SC = bpy.context.scene; PIV.clear(); PART.clear(); PIV.update(pivots)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for d in list(c):
            if d.users == 0: c.remove(d)
    root = bpy.data.objects.new(name, None); root.empty_display_size = .02; SC.collection.objects.link(root)
    for k, p in PIV.items():
        e = bpy.data.objects.new('PART_' + k, None); e.empty_display_size = .01; e.location = p; e['part'] = k; SC.collection.objects.link(e); e.parent = root; PART[k] = e
# game materials: flat colour + emissive + gloss, read by export_model.py
def mat(name, hx, e=0.0, g=0.0):
    m = bpy.data.materials.new(name); m['hex'] = '%06x' % hx; m['e'] = float(e); m['g'] = float(g)
    lin = [(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in ((hx >> 16 & 255) / 255, (hx >> 8 & 255) / 255, (hx & 255) / 255)]
    m.diffuse_color = (*lin, 1); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin, 1)
    b.inputs['Roughness'].default_value = .75 - .45 * g; b.inputs['Metallic'].default_value = .35 if g > .8 else 0
    if e: b.inputs['Emission Color'].default_value = (*lin, 1); b.inputs['Emission Strength'].default_value = e * 2.5
    return m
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
def sleeve(name, hw, u0, u1, r, f0, f1, m, part='body', n=5):  # rounded-rectangle cross-section extruded along the barrel
    pts = [(sx * (hw - r) + r * math.cos(a), (u1 - r if su > 0 else u0 + r) + r * math.sin(a)) for sx, su, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in [math.pi / 2 * (a0 + i / (n - 1)) for i in range(n)]]
    bm = bmesh.new(); a = [bm.verts.new((x, f0, u)) for x, u in pts]; b = [bm.verts.new((x, f1, u)) for x, u in pts]; bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)): bm.faces.new((a[i], b[i], b[(i + 1) % len(pts)], a[(i + 1) % len(pts)]))
    return link(name, bm, m, part)
def ball(name, c, r, m, part='body', seg=12):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 1, radius=r); bmesh.ops.translate(bm, vec=c, verts=bm.verts); return link(name, bm, m, part)
def ring(outer, c, sf, su):  # closed band outline: the outer curve plus itself scaled towards c
    return outer + [(c[0] + (f - c[0]) * sf, c[1] + (u - c[1]) * su) for f, u in outer][::-1]
def grip_frame(rx, oy, oz):  # tilted grip space used by hands.js: outline mapper for (z, y) points, and the matching matrix
    c, s = math.cos(rx), math.sin(rx); return (lambda z, y: (-(y * s + z * c + oz), y * c - z * s + oy)), Matrix.Translation((0, -oz, oy)) @ Matrix.Rotation(rx, 4, 'X')
def finish(file):
    """Adds preview lights, reports triangle counts and saves art/<file>.blend."""
    for n, loc, e, col in (('Key', (-.5, -.35, .6), 7, (1, .93, .9)), ('Rim', (.5, .4, .3), 6, (.3, 1, .95)), ('Fill', (-.4, .5, -.1), 2, (.7, .5, 1))):
        L = bpy.data.lights.new(n, 'AREA'); L.energy = e; L.size = .4; L.color = col; o = bpy.data.objects.new(n, L); o.location = loc; o.rotation_euler = (Vector((0, .08, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); SC.collection.objects.link(o)
    w = SC.world or bpy.data.worlds.new('World'); SC.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.055, .04, .11, 1)
    SC.view_settings.view_transform = 'Standard'
    dg = bpy.context.evaluated_depsgraph_get(); T = {}
    for o in SC.objects:
        if o.type == 'MESH':
            me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); T[o.parent['part']] = T.get(o.parent['part'], 0) + len(me.loop_triangles)
    print('objects', sum(o.type == 'MESH' for o in SC.objects), 'triangles', T, sum(T.values()))
    bpy.context.preferences.filepaths.save_version = 0; bpy.ops.object.select_all(action='DESELECT'); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ART, file + '.blend'), compress=True)
