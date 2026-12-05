import { fromUrl } from 'geotiff';

export async function drawScene(url: string, canvas: HTMLCanvasElement, signal: AbortSignal) {
  const tiff = await fromUrl(url, { allowFullFile: false }, signal);
  try {
    let image = await tiff.getImage();
    const count = await tiff.getImageCount();
    const bands = image.getSamplesPerPixel();
    for (let index = 1; index < count; index++) {
      const overview = await tiff.getImage(index);
      if (overview.getSamplesPerPixel() === bands && overview.getWidth() >= 800 &&
        overview.getWidth() < image.getWidth()) image = overview;
    }
    const scale = Math.min(1, 900 / Math.max(image.getWidth(), image.getHeight()));
    const width = Math.max(1, Math.round(image.getWidth() * scale));
    const height = Math.max(1, Math.round(image.getHeight() * scale));
    const rgb = await image.readRGB({ width, height, signal, interleave: true });
    const context = canvas.getContext('2d');
    if (!context) throw new Error('La vista de imagen no está disponible.');
    canvas.width = width;
    canvas.height = height;
    const pixels = context.createImageData(width, height);
    for (let i = 0; i < width * height; i++) {
      pixels.data[i * 4] = rgb[i * 3];
      pixels.data[i * 4 + 1] = rgb[i * 3 + 1];
      pixels.data[i * 4 + 2] = rgb[i * 3 + 2];
      pixels.data[i * 4 + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
  } finally {
    await tiff.close();
  }
}
