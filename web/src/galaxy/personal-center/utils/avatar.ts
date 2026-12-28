// Draw to a bounded canvas and save only the resulting JPEG, never the original file.
export async function prepareAvatar(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw new Error('请选择 5 MB 以内的 JPG、PNG 或 WebP 图片');
  const image = await createImageBitmap(file);
  try {
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (!ctx || !side) throw new Error('图片无法读取');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 96, 96);
    ctx.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      96,
      96,
    );
    for (const quality of [0.75, 0.6, 0.45]) {
      const result = canvas.toDataURL('image/jpeg', quality);
      if (result.length <= 10000 && result.startsWith('data:image/jpeg;base64,')) return result;
    }
    throw new Error('图片压缩失败，请更换图片');
  } finally {
    image.close();
  }
}
