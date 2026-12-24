# Sawn-off side-by-side (Brick). The barrel group breaks open around its pivot, the shells ride inside it.
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib, kit; importlib.reload(kit); from kit import *
B = .0205; AX = .024  # bore offset from the centre line, bore height
start('Shotgun', {'body': (0, 0, 0), 'trigger': (0, .018, -.010), 'barrel': (0, .036, -.004), 'shellL': (-B, .030, AX), 'shellR': (B, .030, AX)})
DARK = mat('DarkSteel', 0x8f88b8, g=.92); STEEL = mat('Steel', 0xb8b3d6, g=.95); GUN = mat('BarrelBlue', 0x6b6496, g=.93); CHROME = mat('Chrome', 0xd9d6ee, g=.95); INK = mat('Ink', 0x1c1630, g=.5); BORE = mat('Bore', 0x0d0a18)
WOOD = mat('Wood', 0x8a4a26, g=.55); WOODD = mat('WoodDark', 0x5a2c14); SAWN = mat('SawnWood', 0xd9a066); TAPE = mat('Tape', 0xF3F0E6, g=.05); TAPE2 = mat('TapeWorn', 0xcfc5b0, g=.05); ORANGE = mat('MaskOrange', 0xE8662E, g=.3); BRASS = mat('Brass', 0xd9a45c, g=.9); RED = mat('ShellRed', 0xc9484e); NEON = mat('NeonMagenta', 0xFF2E88, e=.9)
G, gm = grip_frame(-.34, -.008, .03)
def taper(o):  # receiver sides close in towards the grip; linear in Y so the faces stay flat
    for v in o.data.vertices: v.co.x *= 1 + (v.co.y - .0295) * 3.5
    return o
# ---- receiver, fences, water table ----
fin(taper(prism('Receiver', [(.0292, -.0140), (.0292, .0400)] + spline([(.0170, .0455), (.0000, .0435), (-.0200, .0335), (-.0380, .0195), (-.0550, .0085), (-.0620, .0010)], 3) + [(-.0560, -.0090), (-.0340, -.0190), (-.0120, -.0170)], -.0262, .0262, DARK)), .0042, 2)
for s in (-1, 1): n = 'LR'[s > 0]; fin(cyl('Fence' + n, (s * B, .0190, AX), .0120, .0206, STEEL, seg=22, r2=.0222), .0038, 2); fin(cyl('FiringPin' + n, (s * B, .0294, AX), .0024, .0010, INK, seg=8))
fin(prism('WaterTable', [(.0270, -.0145), (.0650, -.0145), (.0750, -.0105), (.0785, -.0040), (.0760, .0008), (.0270, .0008)], -.0235, .0235, STEEL), .0026, 2)
fin(cyl('HingePin', (0, .0600, -.0068), .0046, .0490, BRASS, axis='X', seg=12), .0008, 1)
# ---- luchador badge on both sides ----
fin(taper(prism('Badge', [(.0130, -.0090), (.0130, .0300), (.0050, .0350), (-.0100, .0280), (-.0270, .0155), (-.0380, .0055), (-.0300, -.0095)], -.0272, .0272, ORANGE)), .0012, 1)
fin(taper(prism('BadgeBolt', [(.0040, .0280), (-.0065, .0260), (-.0185, .0085), (-.0095, .0100), (-.0220, -.0070), (.0055, .0140), (-.0045, .0125)], -.0281, .0281, TAPE)))
# ---- rabbit-ear hammers, top lever ----
for s in (-1, 1):
    n = 'LR'[s > 0]; c = s * .0140
    fin(prism('Hammer' + n, [(-.0270, .0260), (-.0080, .0380), (-.0050, .0470), (-.0070, .0540), (-.0150, .0600), (-.0230, .0640), (-.0270, .0590), (-.0200, .0530), (-.0190, .0440)], c - .0042, c + .0042, DARK), .0012, 1)
    fin(prism('HammerSpur' + n, [(-.0170, .0610), (-.0250, .0690), (-.0380, .0715), (-.0400, .0665), (-.0300, .0620), (-.0240, .0570)], c - .0058, c + .0058, INK), .0014, 1)
    for i in range(2): fin(box('SpurRib%s%d' % (n, i), (c, -.0285 - i * .0048, .0699 + i * .0009), (.0090, .0016, .0016), DARK))
fin(prism('TopLever', [(.0160, .0450), (.0000, .0430), (-.0190, .0335), (-.0350, .0215), (-.0400, .0265), (-.0210, .0395), (.0000, .0490), (.0160, .0500)], -.0042, .0042, CHROME), .0011, 1); fin(ball('LeverPad', (0, -.0385, .0270), .0062, CHROME, seg=10))
# ---- grip: sawn stock with athletic tape ----
fin(prism('Grip', [G(z, y) for z, y in spline([(-.0095, .006), (-.0115, -.014), (-.0075, -.030), (-.0105, -.052), (-.0080, -.074), (-.0130, -.104)], 3) + spline([(.0390, -.107), (.0390, -.080), (.0360, -.050), (.0375, -.022), (.0370, .000), (.0290, .010)], 3)], -.0170, .0170, WOOD), .0070, 2, 40)
fin(prism('SawnEnd', [G(z, y) for z, y in [(-.0075, -.1040), (.0335, -.1065), (.0335, -.1095), (-.0075, -.1070)]], -.0118, .0118, SAWN), .0010, 1)
for i in range(5): y = -.0265 - i * .0126; k = .0022 * (1 if i % 2 else -1); fin(prism('Tape%d' % i, [G(z, q) for z, q in [(-.0135, y + k), (.0405, y - k), (.0405, y - k - .0112), (-.0135, y + k - .0112)]], -.0187, .0187, TAPE2 if i % 2 else TAPE), .0040, 2, 40)
# ---- trigger guard ----
fin(prism('TriggerGuard', ring(spline([(.0680, -.0110), (.0640, -.0330), (.0480, -.0465), (.0180, -.0490), (-.0050, -.0410), (-.0170, -.0200)], 4), (.026, -.0130), .88, .87), -.0058, .0058, DARK), .0014, 1)
# ---- two triggers ----
for n, x, d in (('Front', -.0045, .0050), ('Rear', .0045, -.0080)):
    L = spline([(.0035, .006), (.0035, -.006), (.0060, -.015), (.0110, -.0235)], 3) + spline([(.0075, -.0250), (.0010, -.0165), (-.0030, -.006), (-.0035, .006)], 3); fin(prism('Trigger' + n, [(.018 + d + f, -.010 + u) for f, u in L], x - .0032, x + .0032, BRASS, 'trigger'), .0009, 1)
# ---- barrels ----
for s in (-1, 1):
    n = 'LR'[s > 0]; bore = lambda q, f, l, r, m: cyl(q, (s * B, f, AX), r, l, m, None, seg=16)
    t = cyl('Barrel' + n, (s * B, .1490, AX), .0207, .2370, GUN, 'barrel', seg=24, r2=.0190); cut(t, [bore('m', .262, .070, .0150, BORE), bore('c', .045, .055, .0170, BORE)]); fin(t)
    q = cyl('Monoblock' + n, (s * B, .0465, AX), .0226, .0320, STEEL, 'barrel', seg=24); cut(q, [bore('c', .045, .055, .0170, BORE)]); fin(q, .0014, 1)
    k = cyl('MuzzleBand' + n, (s * B, .2610, AX), .0218, .0180, INK, 'barrel', seg=24); cut(k, [bore('m', .262, .040, .0150, BORE)]); fin(k, .0014, 1)
    g = cyl('MuzzleRing' + n, (s * B, .2500, AX), .0206, .0030, NEON, 'barrel', seg=24); cut(g, [bore('m', .250, .040, .0180, NEON)]); fin(g)
fin(prism('Rib', [(.0320, .0350), (.2600, .0350), (.2600, .0470), (.0320, .0482)], -.0056, .0056, DARK, 'barrel'), .0012, 1)
for i in range(9): fin(box('RibCut%d' % i, (0, .0500 + i * .0210, .0481 - i * .00011), (.0076, .0120, .0016), INK, 'barrel'))
fin(box('LowerRib', (0, .1580, .0085), (.0130, .1900, .0100), INK, 'barrel')); fin(box('BeadBase', (0, .2530, .0480), (.0070, .0100, .0040), INK, 'barrel'), .0008, 1); fin(ball('Bead', (0, .2530, .0535), .0046, NEON, 'barrel'))
# ---- forend ----
fo = [(.0830, .0100), (.0830, -.0110), (.0900, -.0180), (.1200, -.0205), (.1700, -.0195), (.1950, -.0130), (.2060, .0010), (.2020, .0100)]
fin(prism('Forend', fo, -.0360, .0360, WOOD, 'barrel'), .0095, 3)
for i in range(7):
    if i not in (3, 4): fin(box('Groove%d' % i, (0, .0980 + i * .0128, -.0035), (.0728, .0034, .0125), WOODD, 'barrel'))
fin(sleeve('ForendTape', .0371, -.0214, .0104, .0098, .1345, .1545, ORANGE, 'barrel'), .0008, 1)
# ---- shells ----
for s in (-1, 1):
    p = 'shell' + 'LR'[s > 0]; fin(cyl(p + 'Hull', (s * B, .0500, AX), .0150, .0370, RED, p, seg=16), .0010, 1); fin(cyl(p + 'Head', (s * B, .0350, AX), .0157, .0080, BRASS, p, seg=16)); fin(cyl(p + 'Rim', (s * B, .0315, AX), .0167, .0022, BRASS, p, seg=16), .0005, 1); fin(cyl(p + 'Primer', (s * B, .0302, AX), .0042, .0008, CHROME, p, seg=10))
finish('shotgun')
