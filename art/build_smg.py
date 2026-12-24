# Machine pistol (Jinx). Pivots match the positions viewmodel.js animates: bolt, magazine, trigger.
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib, kit; importlib.reload(kit); from kit import *
start('SMG', {'body': (0, 0, 0), 'trigger': (0, .016, -.008), 'bolt': (0, .02, .066), 'mag': (0, -.026, -.012)})
TEAL = mat('Teal', 0x1FA7A0, g=.55); INK = mat('Ink', 0x1c1630, g=.4); RIB = mat('RubberRib', 0x3a3158); WHITE = mat('White', 0xF3F0E6); MAG = mat('Magenta', 0xFF2E88, g=.5); DARK = mat('DarkSteel', 0x8f88b8, g=.9)
CHROME = mat('Chrome', 0xd9d6ee, g=.95); BRASS = mat('Brass', 0xd9a45c, g=.85); BORE = mat('Bore', 0x0d0a18); NEON = mat('NeonMagenta', 0xFF2E88, e=.8)
AX = .034; W = .0195; G, gm = grip_frame(-.2, -.012, .026)
# ---- upper receiver: slanted cooling slots show the barrel, bolt channel on top, ejection port on the right ----
up = prism('Upper', [(-.052, .012), (.148, .012), (.166, .024), (.166, .040), (.150, .058), (-.034, .058), (-.052, .046)], -W, W, TEAL)
sl = lambda f, w=.0052: [(f - w - .005, .0215), (f + w - .005, .0215), (f + w + .005, .0475), (f - w + .005, .0475)]
cut(up, [prism('s%d' % i, sl(f), -.05, .05, INK, None) for i, f in enumerate([.103, .122, .141])] + [box('ch', (0, .008, .060), (.0112, .078, .012), INK, None), box('port', (.0200, .044, .0415), (.010, .042, .0170), INK, None)]); fin(up, .0036, 2)
fin(box('PortBolt', (.0158, .047, .0415), (.0030, .030, .0120), CHROME), .0008, 1)
fin(cyl('Barrel', (0, .160, AX), .0092, .150, CHROME, seg=16))
for s in (-1, 1): fin(prism('TopRail' + 'LR'[s > 0], [(-.030, .0570), (.146, .0570), (.140, .0622), (-.030, .0622)], *sorted((s * .0070, s * .0128)), INK), .0010, 1)
for i in range(5): fin(box('RailTooth%d' % i, (0, .066 + i * .0155, .0600), (.0142, .0070, .0052), DARK), .0008, 1)
# ---- lower receiver, handstop, rear cap ----
fin(prism('Lower', [(-.050, .0155), (.094, .0155), (.094, -.002), (.086, -.0105), (-.012, -.0105), (-.030, -.014), (-.054, -.006)], -.0168, .0168, INK), .0030, 2)
fin(prism('Handstop', [(.122, .0135), (.160, .0135), (.154, .001), (.146, -.009), (.139, -.009)], -.0095, .0095, INK), .0022, 2)
fin(prism('RearCap', [(-.049, .012), (-.049, .052), (-.060, .050), (-.0675, .042), (-.0675, .016), (-.062, .010)], -.0172, .0172, INK), .0032, 2)
for i in range(3): fin(box('CapRib%d' % i, (0, -.0675, .0205 + i * .0085), (.0230, .0030, .0036), DARK), .0008, 1)
fin(prism('SlingLoop', ring(spline([(-.064, .0115), (-.074, .008), (-.078, -.002), (-.072, -.010), (-.062, -.008), (-.056, .004)], 2), (-.066, .001), .66, .66), -.0022, .0022, CHROME), .0006, 1)
# ---- shroud, muzzle ----
sh = cyl('Shroud', (0, .188, AX), .0172, .048, DARK, seg=8, rot=math.pi / 8)
cut(sh, [cyl('h%d%s' % (i, a), (0, f, AX), .0050, .06, INK, None, axis=a, seg=10) for i, f in enumerate([.178, .196]) for a in 'XZ']); fin(sh, .0012, 1)
mz = cyl('Muzzle', (0, .2300, AX), .0140, .026, INK, seg=18); cut(mz, [cyl('mb', (0, .238, AX), .0068, .034, BORE, None, seg=12)] + [box('mv%d%d' % (i, s > 0), (s * .0135, .2265 + i * .0085, AX + .002), (.008, .0040, .013), BORE, None) for i in range(2) for s in (-1, 1)]); fin(mz, .0012, 1)
fin(cyl('MuzzleRing', (0, .2145, AX), .0150, .0036, NEON, seg=18))
# ---- sights ----
fin(prism('FrontSight', [(.130, .0610), (.146, .0610), (.146, .0790), (.141, .0800), (.134, .0700)], -.0026, .0026, NEON), .0008, 1)
for s in (-1, 1): fin(prism('SightEar' + 'LR'[s > 0], [(.128, .0600), (.147, .0600), (.143, .0745), (.137, .0745)], *sorted((s * .0050, s * .0074)), INK), .0006, 1)
rs = box('RearSight', (0, -.0410, .0655), (.0240, .012, .0170), INK); cut(rs, [box('n', (0, -.041, .0745), (.0064, .05, .0110), INK, None)]); fin(rs, .0012, 1)
for s in (-1, 1): fin(cyl('SightDot' + 'LR'[s > 0], (s * .0074, -.0470, .0690), .0017, .0014, NEON, seg=8))
# ---- roller-derby livery and skate-wheel selector ----
for s in (-1, 1):
    n = 'LR'[s > 0]; a, b = ((.0265, .0475) if s < 0 else (.0165, .0290)); h = (b - a) * .42; x = lambda d: sorted((s * (W - .001), s * (W + d)))
    fin(prism('Stripe' + n, [(.004, a), (.078, a), (.078 + h, b), (.004 + h, b)], *x(.0007), WHITE))
    for i in range(3): f = .042 + i * .0115; fin(prism('Slash%s%d' % (n, i), [(f, a - .0006), (f + .0066, a - .0006), (f + .0066 + h, b + .0006), (f + h, b + .0006)], *x(.0014), MAG))
    fin(cyl('Wheel' + n, (s * .0208, -.0300, .0370), .0098, .0050, MAG, axis='X', seg=18), .0014, 2); fin(cyl('Hub' + n, (s * .0216, -.0300, .0370), .0056, .0054, WHITE, axis='X', seg=14), .0006, 1); fin(cyl('Axle' + n, (s * .0228, -.0300, .0370), .0022, .0048, BRASS, axis='X', seg=6))
    for i, (f, u) in enumerate([(.082, .003), (.060, .0095), (-.040, .0050)]): fin(cyl('Pin%s%d' % (n, i), (s * .0168, f, u), .0026, .0014, DARK, axis='X', seg=8))
# ---- grip and trigger guard ----
fin(prism('Grip', [G(z, y) for z, y in spline([(-.0120, .006), (-.0130, -.010), (-.0095, -.022), (-.0125, -.038), (-.0095, -.054), (-.0125, -.072), (-.0140, -.090)], 3) + spline([(.0345, -.091), (.0340, -.066), (.0315, -.040), (.0335, -.016), (.0300, .006)], 3)], -.0155, .0155, INK), .0055, 2, 40)
for i in range(5): fin(box('GripRib%d' % i, (0, -.0105, -.0190 - i * .0125), (.0326, .0300, .0052), RIB, xf=gm), .0012, 1)
fin(prism('Magwell', [G(z, y) for z, y in [(-.0165, -.0865), (.0365, -.0880), (.0385, -.1000), (-.0180, -.0980)]], -.0175, .0175, TEAL), .0028, 2)
fin(prism('TriggerGuard', ring([(.0660, -.0085), (.0640, -.0290), (.0560, -.0372), (.0140, -.0385), (.0020, -.0320), (-.0060, -.0110)], (.030, -.0085), .87, .855), -.0055, .0055, INK), .0014, 1)
# ---- trigger, bolt, magazine ----
rel = lambda p, L: [(PIV[p][1] + f, PIV[p][2] + u) for f, u in L]
fin(prism('Trigger', rel('trigger', spline([(.0035, .004), (.0035, -.006), (.0060, -.014), (.0105, -.0215)], 3) + spline([(.0070, -.0230), (.0010, -.0155), (-.0030, -.006), (-.0035, .004)], 3)), -.0036, .0036, MAG, 'trigger'), .0010, 1)
fin(box('BoltSled', (0, .0200, .0620), (.0098, .0300, .0080), CHROME, 'bolt'), .0010, 1); kn = cyl('BoltKnob', (0, .0200, .0730), .0088, .0150, CHROME, 'bolt', axis='Z', seg=18); cut(kn, [box('kn', (0, .02, .0800), (.0046, .05, .0080), INK, None)]); fin(kn, .0012, 1)
fin(cyl('KnobRing', (0, .0200, .0700), .0098, .0034, MAG, 'bolt', axis='Z', seg=18), .0006, 1)
mg = lambda L: [G(z, y) for z, y in L]
fin(prism('Magazine', mg([(-.0045, -.020), (-.0045, -.100), (-.0060, -.138), (-.0095, -.174), (.0205, -.178), (.0240, -.140), (.0250, -.100), (.0250, -.020)]), -.0112, .0112, DARK, 'mag'), .0022, 1)
for s in (-1, 1): fin(prism('MagWindow' + 'LR'[s > 0], mg([(.0020, -.108), (.0005, -.140), (-.0020, -.164), (.0130, -.166), (.0160, -.140), (.0170, -.108)]), *sorted((s * .0100, s * .0117)), INK, 'mag'))
for i in range(6):
    y = -.1135 - i * .0092; z0 = .0095 - max(0, i - 2) * .0009; f, u = G(z0, y)
    for s in (-1, 1): b = cyl('Round%d%s' % (i, 'LR'[s > 0]), (0, 0, 0), .0034, .0118, BRASS, 'mag', seg=8); b.data.transform(Matrix.Translation((s * .0092, f, u)) @ Matrix.Rotation(-.2, 4, 'X')); fin(b)
fin(prism('MagBase', mg([(-.0135, -.1715), (.0245, -.1765), (.0245, -.1890), (-.0145, -.1840)]), -.0148, .0148, MAG, 'mag'), .0030, 2)
finish('smg')
