"""Proportions of the 12 cats. Every skin starts from BASE and changes its silhouette, not just its colour."""

BASE = dict(
    head=(.158, .134, .130), head_y=.352, head_z=.105, cheek=1.0, muzzle=1.0, muzzle_out=0.0, muzzle_y=-.40, forehead=0.0,
    ear=dict(len=.088, w=.056, tip=.018, ang=.66, splay=.30, fold=False, thick=.56),
    eye=dict(x=.071, y=-.004, rx=.050, ry=.056, tilt=0.0), nose=1.0,
    body_r=.093, chest_r=.086, belly=1.0, length=.165, body_y=.180, ruff=0.0, neck=.062,
    leg_r=.036, paw=1.0, leg_x=.058, haunch=1.0,
    tail=dict(len=.30, r=(.028, .030, .030, .029, .027, .022), up=.75),
    # Fur card lengths in metres per region.
    fur=dict(cheek=.020, chest=.022, crown=.012, back=.010, belly=.014, tail=.015, leg=.008, ear=0.0),
    spacing=.024, cards=520,
)


def make(**kw):
    s = {k: (dict(v) if isinstance(v, dict) else v) for k, v in BASE.items()}
    for k, v in kw.items():
        if isinstance(v, dict):
            s[k].update(v)
        else:
            s[k] = v
    return s


SKINS = {
    # Big belly, wide cheeks: the glutton.
    'orange': make(head=(.164, .136, .131), cheek=1.12, body_r=.108, chest_r=.094, belly=1.22, body_y=.186, ear=dict(len=.078, ang=.70),
                   tail=dict(len=.29, r=(.031, .034, .034, .033, .031, .026)), leg_r=.039),
    # Slender swan neck, upright plume tail.
    'white': make(head=(.146, .130, .125), head_y=.372, head_z=.098, cheek=.90, body_r=.078, chest_r=.076, belly=.88, length=.16, neck=.050,
                  ear=dict(len=.100, w=.054, ang=.56, splay=.2), eye=dict(rx=.049, ry=.053, tilt=.16), leg_r=.031, paw=.90,
                  tail=dict(len=.35, r=(.024, .034, .044, .045, .036, .016), up=.95), fur=dict(chest=.034, tail=.030, cheek=.022, crown=.012)),
    # Sleek panther with tall ears.
    'black': make(head=(.150, .127, .128), head_y=.350, cheek=.92, body_r=.079, chest_r=.082, belly=.84, length=.185,
                  ear=dict(len=.112, w=.056, ang=.58, tip=.014), eye=dict(rx=.053, ry=.053, tilt=.20), leg_r=.033, paw=.95,
                  tail=dict(len=.37, r=(.024, .024, .023, .022, .020, .015)), fur=dict(cheek=.016, chest=.014, back=.007, belly=.008, tail=.009, crown=.009)),
    # Round and compact with a pompom bobtail.
    'calico': make(head=(.160, .138, .132), cheek=1.05, body_r=.095, length=.145, ear=dict(len=.086, ang=.72, splay=.42),
                   eye=dict(rx=.053, ry=.060), tail=dict(len=.115, r=(.030, .036, .046, .050, .046, .034), up=.8), fur=dict(tail=.026, cheek=.022)),
    # Athletic, long, lynx-tipped ears.
    'tabby': make(head=(.152, .128, .130), cheek=1.02, body_r=.082, chest_r=.088, belly=.88, length=.180, ear=dict(len=.100, ang=.60, tip=.014),
                  eye=dict(rx=.049, ry=.054, tilt=.10), tail=dict(len=.33, r=(.029, .031, .031, .030, .028, .022)), fur=dict(ear=.034, cheek=.028, back=.012)),
    # Big, soft and floppy.
    'ragdoll': make(head=(.160, .134, .130), cheek=1.08, body_r=.103, chest_r=.098, belly=1.08, ruff=.75, ear=dict(len=.082, w=.058, ang=.70),
                    eye=dict(rx=.051, ry=.054, tilt=-.05), tail=dict(len=.33, r=(.034, .052, .064, .066, .056, .030)),
                    fur=dict(cheek=.036, chest=.046, crown=.020, back=.022, belly=.034, tail=.044, leg=.018), spacing=.023, cards=820),
    # Cannonball with tiny round ears and jowls.
    'british': make(head=(.176, .142, .136), head_y=.340, cheek=1.32, muzzle=1.08, body_r=.108, chest_r=.108, belly=1.08, length=.150, neck=.085, body_y=.178,
                    ear=dict(len=.046, w=.050, tip=.030, ang=.78, splay=.35, thick=.58), eye=dict(x=.074, rx=.054, ry=.055),
                    leg_r=.044, paw=1.12, leg_x=.064, tail=dict(len=.23, r=(.036, .038, .039, .039, .038, .035)), fur=dict(cheek=.013, chest=.013, back=.010, belly=.011, tail=.012)),
    # Medium build, sharp dressed.
    'tuxedo': make(head=(.154, .132, .130), cheek=1.0, ear=dict(len=.094, ang=.62, splay=.25), eye=dict(tilt=.14), chest_r=.090,
                   tail=dict(len=.33, r=(.027, .028, .028, .028, .026, .021)), fur=dict(chest=.030)),
    # Wedge head, bat ears, whip tail.
    'siamese': make(head=(.132, .124, .128), head_y=.366, head_z=.112, cheek=.72, muzzle=.92, muzzle_out=.010, body_r=.070, chest_r=.071, belly=.78, length=.180, neck=.046,
                    ear=dict(len=.128, w=.068, ang=.80, splay=.36, tip=.015), eye=dict(x=.062, rx=.049, ry=.047, tilt=.36),
                    leg_r=.028, paw=.86, leg_x=.052, tail=dict(len=.39, r=(.020, .018, .016, .015, .013, .010)),
                    fur=dict(cheek=.010, chest=.010, back=.006, belly=.007, tail=0.0, crown=.007, leg=0.0), cards=330),
    # A cloud with a squashed face.
    'persian': make(head=(.172, .140, .118), head_y=.345, cheek=1.26, muzzle=1.02, muzzle_out=-.030, muzzle_y=-.34, forehead=.012, body_r=.112, chest_r=.108, belly=1.12, length=.140,
                    ruff=1.0, ear=dict(len=.048, w=.046, tip=.020, ang=.88, splay=.45), eye=dict(x=.076, y=-.002, rx=.055, ry=.054, tilt=-.10), nose=.95,
                    leg_r=.043, paw=1.05, leg_x=.062, tail=dict(len=.28, r=(.044, .066, .080, .082, .070, .040)),
                    fur=dict(cheek=.052, chest=.058, crown=.026, back=.030, belly=.044, tail=.054, leg=.026), spacing=.024, cards=900),
    # Gangly goof with huge paws.
    'cow': make(head=(.160, .132, .130), cheek=1.05, muzzle=1.12, body_r=.090, ear=dict(len=.092, ang=.84, splay=.5), eye=dict(x=.074, rx=.055, ry=.059),
                paw=1.24, leg_r=.036, leg_x=.062, tail=dict(len=.34, r=(.026, .026, .026, .029, .036, .034)), fur=dict(crown=.024, tail=.018)),
    # Folded ears give the quiet one a seal-like outline.
    'gray': make(head=(.160, .137, .131), cheek=1.10, body_r=.090, chest_r=.086, ear=dict(len=.056, w=.050, ang=.70, fold=True, tip=.020),
                 eye=dict(rx=.054, ry=.056), tail=dict(len=.30, r=(.030, .034, .037, .038, .036, .028)), fur=dict(cheek=.018, tail=.018)),
}
