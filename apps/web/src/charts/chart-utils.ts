export const CHART_PALETTE = [
  '#0099e5', // Azul Elétrico Omie
  '#0b1e38', // Azul Marinho Profundo
  '#10b981', // Verde Esmeralda
  '#00d2ff', // Ciano Vibrante
  '#f59e0b', // Âmbar
  '#64748b', // Ardósia Neutra
] as const;

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

export interface StackedSeriesPoint {
  label: string;
  segments: Array<{
    key: string;
    label: string;
    value: number;
    color?: string;
  }>;
}

export function exportSvgElementToPng(svgElement: SVGSVGElement | null, filename: string): void {
  if (!svgElement) return;
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  const viewBox = svgElement.viewBox.baseVal;
  const width = viewBox && viewBox.width > 0 ? viewBox.width : svgElement.clientWidth || 720;
  const height = viewBox && viewBox.height > 0 ? viewBox.height : svgElement.clientHeight || 320;

  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const isDark = document.documentElement.classList.contains('dark');
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('width', '100%');
  bgRect.setAttribute('height', '100%');
  bgRect.setAttribute('fill', isDark ? '#0d1b2e' : '#ffffff');
  clone.insertBefore(bgRect, clone.firstChild);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
      link.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
