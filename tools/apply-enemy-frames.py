"""Rename the resliced enemy/boss frames to their game keys.

Sheet cells run row-major (#1..#6 = 3 columns x 2 rows).

Usage: py -I apply-enemy-frames.py <reslicedir> <spritedir>
"""
import os
import sys
import shutil

SHEETS = {
    "E01": ["DT_01", "DT_02", "DT_03", "DT_04", "DT_05", "DT_06"],  # 短打影贼
    "E02": ["IS_01", "IS_02", "IS_03", "IS_04", "IS_05", "IS_06"],  # 铁盾刀客
    "E03": ["SS_01", "SS_02", "SS_03", "SS_04", "SS_05", "SS_06"],  # 蓑衣枪客
    "E04": ["FK_01", "FK_02", "FK_03", "FK_04", "FK_05", "FK_06"],  # 机关火鸢
    "E05": ["CH_01", "CH_02", "CH_03", "CH_04", "CH_05", "CH_06"],  # 铁链黑犬
    "E06": ["CS_01", "CS_02", "CS_03", "CS_04", "CS_05", "CS_06"],  # 红穗剑客
    "BOSS": ["RB_01", "RB_02", "RB_03", "RB_04", "RB_05", "RB_06"],  # 红衣女鬼
}


def main():
    src_dir, dst_dir = sys.argv[1], sys.argv[2]
    n = 0
    for tag, keys in SHEETS.items():
        for i, key in enumerate(keys, start=1):
            src = os.path.join(src_dir, "_tmp_%s_%02d.png" % (tag, i))
            if not os.path.exists(src):
                print("  missing %s" % src)
                continue
            shutil.copyfile(src, os.path.join(dst_dir, key + ".png"))
            n += 1
    print("wrote %d frames" % n)


if __name__ == "__main__":
    main()