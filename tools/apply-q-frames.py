"""Rename the resliced frames to their game keys, per the storyboard table.

Sheet cells run row-major (#1..#8 = left-to-right, top row then bottom row).
Sheet 01 is the exception: the artist drew only 4 distinct poses and repeated
them (1=5, 2=6, 3=7, 4=8), so its 8 "frames" are really a 4-pose cycle. Keep all
8 keys — the renderer cycles them — but note it in the report.

Usage: py -I apply-q-frames.py <reslicedir> <spritedir>
"""
import os
import sys
import shutil

SHEETS = {
    "sheet01": ["Q_RUN_01", "Q_RUN_02", "Q_RUN_03", "Q_RUN_04",
                "Q_RUN_05", "Q_RUN_06", "Q_RUN_07", "Q_RUN_08"],
    "sheet02": ["Q_IDLE_01", "Q_IDLE_02", "Q_IDLE_03", "Q_IDLE_04",
                "Q_IDLE_05", "Q_IDLE_06", "Q_START_01", "Q_STOP_01"],
    "sheet03": ["Q_JUMP_01", "Q_JUMP_02", "Q_JUMP_03", "Q_JUMP_04",
                "Q_JUMP_05", "Q_JUMP_06", "Q_JUMP_07", "Q_JUMP_08"],
    "sheet04": ["Q_SW1_01", "Q_SW1_02", "Q_SW1_03", "Q_SW1_04",
                "Q_SW2_01", "Q_SW2_02", "Q_SW2_03", "Q_SW2_04"],
    "sheet05": ["Q_SW3_01", "Q_SW3_02", "Q_SW3_03", "Q_SW3_04",
                "Q_SW4_01", "Q_SW4_02", "Q_SW4_03", "Q_SW4_04"],
    "sheet06": ["Q_SWUP_01", "Q_SWUP_02", "Q_SWUP_03", "Q_SWPL_01",
                "Q_SWPL_02", "Q_IAI_01", "Q_IAI_02", "Q_IAI_03"],
    "sheet07": ["Q_ROLL_01", "Q_ROLL_02", "Q_ROLL_03", "Q_SLIDE_01",
                "Q_SLIDE_02", "Q_SLIDE_03", "Q_DASH_01", "Q_DASH_02"],
    "sheet08": ["Q_PARRY_01", "Q_PARRY_02", "Q_PARRY_03", "Q_HURT_01",
                "Q_HURT_02", "Q_DOWN_01", "Q_RISE_01", "Q_RISE_02"],
    "sheet09": ["Q_FIST_01", "Q_FIST_02", "Q_FIST_03", "Q_FIST_04",
                "Q_FIST_05", "Q_FIST_06", "Q_FIST_07", "Q_FIST_08"],
    "sheet10": ["Q_FIST_09", "Q_FIST_10", "Q_FIST_11", "Q_FIST_12",
                "Q_SPR_01", "Q_SPR_02", "Q_SPR_03", "Q_SPR_04"],
    "sheet11": ["Q_SPR_05", "Q_SPR_06", "Q_SPR_07", "Q_SPR_08",
                "Q_SPR_09", "Q_SPR_10", "Q_SPR_11", "Q_SPR_12"],
    "sheet12": ["Q_HAM_01", "Q_HAM_02", "Q_HAM_03", "Q_HAM_04",
                "Q_HAM_05", "Q_HAM_06", "Q_HAM_07", "Q_HAM_08"],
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