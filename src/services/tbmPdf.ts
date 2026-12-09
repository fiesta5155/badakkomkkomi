import { jsPDF } from 'jspdf';
import { TBM_FIELDS, type TbmField, type TbmRecord, type TbmPhoto } from './tbmModel';
import { downloadTbmFile } from './tbmFiles';

let font: Promise<string> | undefined;
function loadFont() {
  font ??= fetch(import.meta.env.BASE_URL + 'fonts/NanumGothic-Regular.ttf').then(async response => {
    if (!response.ok) throw Error('PDF 한글 글꼴을 불러오지 못했습니다.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
  }).catch(error => { font = undefined; throw error; });
  return font;
}

export async function makeTbmPdf(record: TbmRecord, photos: TbmPhoto[]) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true, putOnlyUsedFonts: true });
  pdf.addFileToVFS('NanumGothic.ttf', await loadFont());
  pdf.addFont('NanumGothic.ttf', 'NanumGothic', 'normal');
  pdf.setFont('NanumGothic');
  pdf.setTextColor('#003360');
  let y = 18;
  const reserve = (height: number) => {
    if (y + height <= 281) return;
    pdf.addPage();
    y = 18;
  };
  pdf.setFontSize(17);
  pdf.text('작업 전 안전점검회의(TBM) 실시 기록', 105, y, { align: 'center' });
  y += 12;
  const section = (label: string, content: string) => {
    reserve(15);
    pdf.setFillColor('#eef5f9');
    pdf.rect(15, y, 180, 7, 'F');
    pdf.setFontSize(11);
    pdf.text(label, 18, y + 5);
    y += 12;
    for (const line of pdf.splitTextToSize(content || '-', 174) as string[]) {
      reserve(5);
      pdf.text(line, 18, y);
      y += 5;
    }
    y += 3;
  };
  section('실시일시 · 선박 · 작업 유형', record.date.replace('T', ' ') + '  |  국립공원' + record.vessel + '호  |  ' + record.task);
  for (const [key, label] of Object.entries(TBM_FIELDS)) {
    const value = record[key as TbmField];
    const preset = key === 'measures' && record.preset?.items.length
      ? [record.preset.title, ...record.preset.items.map(item => '- ' + item.text)].join('\n')
      : '';
    section(label, [value, preset].filter(Boolean).join('\n'));
  }
  if (photos.length) {
    const width = 83.33, height = 62.85;
    pdf.setFontSize(10);
    const captions = photos.map(p => pdf.splitTextToSize(p.caption, width - 4) as string[]);
    reserve(height + 18 + Math.max(...captions.map(lines => lines.length)) * 5);
    pdf.setFontSize(11);
    pdf.text('TBM 실시사진', 15, y);
    y += 5;
    for (const [index, photo] of photos.entries()) {
      const x = 15 + index * (180 - width);
      const bytes = new Uint8Array(await photo.blob.arrayBuffer());
      const info = pdf.getImageProperties(bytes);
      const ratio = Math.min(width / info.width, height / info.height);
      const w = info.width * ratio, h = info.height * ratio;
      pdf.setDrawColor('#b5c5cf');
      pdf.rect(x, y, width, height);
      pdf.addImage(bytes, 'JPEG', x + (width - w) / 2, y + (height - h) / 2, w, h);
      pdf.setFontSize(10);
      pdf.text(captions[index], x + width / 2, y + height + 5, { align: 'center', lineHeightFactor: 1.4 });
    }
  }
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFontSize(9);
    pdf.text(page + ' / ' + pages, 105, 289, { align: 'center' });
  }
  return pdf.output('blob');
}

export async function downloadTbmPdf(record: TbmRecord, photos: TbmPhoto[]) {
  downloadTbmFile(await makeTbmPdf(record, photos), 'TBM_' + record.vessel + '호_' + record.date.slice(0, 10) + '.pdf');
}
