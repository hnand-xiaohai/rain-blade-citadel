param(
  [Parameter(Mandatory=$true)][string]$InputImage,
  [Parameter(Mandatory=$true)][string]$OutputDir,
  [Parameter(Mandatory=$true)][string]$NamesCsv,
  [int]$Cols = 3,
  [int]$Rows = 2,
  [int]$CanvasSize = 724,
  [int]$AnchorX = 380,
  [int]$AnchorY = 595
)

$Names = $NamesCsv.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' }

Add-Type -AssemblyName System.Drawing

$code = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Collections.Generic;

public class QSheetSlicer {
    public static void Slice(string inputPath, string outDir, string[] names, int cols, int rows, int canvasSize, int anchorX, int anchorY) {
        System.IO.Directory.CreateDirectory(outDir);
        using (Bitmap src = new Bitmap(inputPath)) {
            int W = src.Width;
            int H = src.Height;
            int cellW = W / cols;
            int cellH = H / rows;

            for (int idx = 0; idx < names.Length && idx < cols * rows; idx++) {
                int r = idx / cols;
                int c = idx % cols;
                int x0 = c * cellW;
                int y0 = r * cellH;
                int cw = (c == cols - 1) ? (W - x0) : cellW;
                int ch = (r == rows - 1) ? (H - y0) : cellH;

                using (Bitmap cell = new Bitmap(cw, ch, PixelFormat.Format32bppArgb)) {
                    using (Graphics g = Graphics.FromImage(cell)) {
                        g.DrawImage(src, new Rectangle(0, 0, cw, ch), new Rectangle(x0, y0, cw, ch), GraphicsUnit.Pixel);
                    }

                    // Flood-fill near-white background from cell borders so white inner sleeves stay opaque!
                    bool[,] bg = new bool[cw, ch];
                    Queue<int> qx = new Queue<int>();
                    Queue<int> qy = new Queue<int>();

                    Func<int, int, bool> isNearWhite = (px, py) => {
                        Color col = cell.GetPixel(px, py);
                        return col.R > 236 && col.G > 234 && col.B > 230;
                    };

                    for (int x = 0; x < cw; x++) {
                        if (isNearWhite(x, 0)) { bg[x, 0] = true; qx.Enqueue(x); qy.Enqueue(0); }
                        if (isNearWhite(x, ch - 1)) { bg[x, ch - 1] = true; qx.Enqueue(x); qy.Enqueue(ch - 1); }
                    }
                    for (int y = 0; y < ch; y++) {
                        if (isNearWhite(0, y) && !bg[0, y]) { bg[0, y] = true; qx.Enqueue(0); qy.Enqueue(y); }
                        if (isNearWhite(cw - 1, y) && !bg[cw - 1, y]) { bg[cw - 1, y] = true; qx.Enqueue(cw - 1); qy.Enqueue(y); }
                    }

                    int[] dx = { 1, -1, 0, 0 };
                    int[] dy = { 0, 0, 1, -1 };
                    while (qx.Count > 0) {
                        int cx = qx.Dequeue();
                        int cy = qy.Dequeue();
                        for (int k = 0; k < 4; k++) {
                            int nx = cx + dx[k];
                            int ny = cy + dy[k];
                            if (nx >= 0 && nx < cw && ny >= 0 && ny < ch && !bg[nx, ny] && isNearWhite(nx, ny)) {
                                bg[nx, ny] = true;
                                qx.Enqueue(nx);
                                qy.Enqueue(ny);
                            }
                        }
                    }

                    int minX = cw, minY = ch, maxX = -1, maxY = -1;
                    for (int y = 0; y < ch; y++) {
                        for (int x = 0; x < cw; x++) {
                            if (bg[x, y]) {
                                cell.SetPixel(x, y, Color.FromArgb(0, 0, 0, 0));
                            } else {
                                Color col = cell.GetPixel(x, y);
                                // Soft anti-alias fringe removal on pixels bordering bg
                                bool adjBg = (x > 0 && bg[x - 1, y]) || (x < cw - 1 && bg[x + 1, y]) ||
                                             (y > 0 && bg[x, y - 1]) || (y < ch - 1 && bg[x, y + 1]);
                                if (adjBg && col.R > 215 && col.G > 212 && col.B > 208) {
                                    int lum = (col.R + col.G + col.B) / 3;
                                    int a = Math.Max(0, Math.Min(255, (245 - lum) * 7));
                                    cell.SetPixel(x, y, Color.FromArgb(a, col.R, col.G, col.B));
                                }
                                if (x < minX) minX = x;
                                if (x > maxX) maxX = x;
                                if (y < minY) minY = y;
                                if (y > maxY) maxY = y;
                            }
                        }
                    }

                    using (Bitmap outBmp = new Bitmap(canvasSize, canvasSize, PixelFormat.Format32bppArgb)) {
                        using (Graphics og = Graphics.FromImage(outBmp)) {
                            og.Clear(Color.Transparent);
                            og.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                            if (maxX >= minX && maxY >= minY) {
                                int bw = maxX - minX + 1;
                                int bh = maxY - minY + 1;
                                float maxFitH = canvasSize * 0.72f;
                                float maxFitW = canvasSize * 0.82f;
                                float scale = Math.Min(maxFitW / bw, maxFitH / bh);
                                int dw = (int)Math.Round(bw * scale);
                                int dh = (int)Math.Round(bh * scale);
                                int destX = anchorX - (dw / 2);
                                int destY = anchorY - dh;
                                og.DrawImage(cell, new Rectangle(destX, destY, dw, dh), new Rectangle(minX, minY, bw, bh), GraphicsUnit.Pixel);
                            }
                        }
                        string outPath = System.IO.Path.Combine(outDir, names[idx] + ".png");
                        outBmp.Save(outPath, ImageFormat.Png);
                        Console.WriteLine("Saved " + outPath);
                    }
                }
            }
        }
    }
}
"@

Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
[QSheetSlicer]::Slice($InputImage, $OutputDir, $Names, $Cols, $Rows, $CanvasSize, $AnchorX, $AnchorY)
