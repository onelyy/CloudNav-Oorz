/**
 * 图标压缩：把 data URL 图标缩成 64×64 的 PNG。
 *
 * 背景：导航站里链接的 icon 字段可以存 base64。之前抓到一张 1254×1254 的
 * PNG（原图 1.7MB），base64 后 2.28MB，整包 app_data 变成 2.35MB，首屏
 * 十几秒。这里统一兜口：明显偏大的 data URL 图标落库前先缩到 64px。
 */

const DEFAULT_THRESHOLD = 16 * 1024; // 超过 16KB 才值得动

export async function shrinkDataUrlIcon(
  src: string,
  size = 64,
  threshold = DEFAULT_THRESHOLD
): Promise<string> {
  if (!src || !src.startsWith('data:image/') || src.length <= threshold) return src;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(src);

        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);

        const out = canvas.toDataURL('image/png');
        resolve(out.length < src.length ? out : src);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}
