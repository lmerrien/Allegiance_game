"""Repaints the shadow of the open book (public/img/book-open.webp, book-wide.webp).
The book is cut out of the picture, and its shadow swept to the north-east again, in the props' direction (0.8 across and 0.74 up per unit of height).
HEIGHT is in pixels of book-open.webp; it was 160 until 1 Jan 2027, halved at Lionel's request. Run once from the repository root."""
import numpy as np
from PIL import Image, ImageFilter
HEIGHT, DARK = 80, 128
def repaint(path, scale):
    im = Image.open(path).convert('RGBA'); a = np.array(im); book = a[..., 3] >= 250
    h = HEIGHT * scale; cast = np.zeros(book.shape, bool)
    for k in range(int(h) + 1):
        dx, dy = round(k * .8), round(k * .74)
        cast[:book.shape[0] - dy, dx:] |= book[dy:, :book.shape[1] - dx]
    sh = Image.fromarray((cast * DARK).astype('uint8')).filter(ImageFilter.GaussianBlur(9 * scale))
    out = Image.merge('RGBA', [Image.new('L', im.size, v) for v in (20, 12, 4)] + [sh])
    edge = Image.fromarray((book * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6))
    top = im.copy(); top.putalpha(edge); out.alpha_composite(top); out.save(path, quality=86)
repaint('public/img/book-open.webp', 1); repaint('public/img/book-wide.webp', 1.104)
