import { jsPDF } from 'jspdf';
import { signatureStatus, tbmAttendees, type TbmRecord, type TbmPhoto } from './tbmModel';
import { downloadTbmFile } from './tbmFiles';
import { TBM_PDF_PHOTO, tbmPdfContents, tbmPhotoCaption } from './tbmPdfLayout';
import { addTbmPdfPhoto, trimTbmSignature } from './tbmPdfImages';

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

type Cell = { text: string; width: number; shade?: boolean; center?: boolean };
const PAGE_CENTER = 105, WIDTH = TBM_PDF_PHOTO.width * 2;
const LEFT = PAGE_CENTER - WIDTH / 2, RIGHT = LEFT + WIDTH;
const BOTTOM = 279, CONTINUATION = 24;
const LINE = 4.2, PAD = 1.5, HEADING = LINE + PAD * 2, PERSON_HEIGHT = 12;
const BORDER = .2, SECTION_GAP = 2, PHOTO_GAP = 4;
const PERSON_COLUMN = 45, SIGNATURE_COLUMN = WIDTH - PERSON_COLUMN * 2;

export async function makeTbmPdf(record: TbmRecord, photos: TbmPhoto[]) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true, putOnlyUsedFonts: true });
  pdf.addFileToVFS('NanumGothic.ttf', await loadFont());
  pdf.addFont('NanumGothic.ttf', 'NanumGothic', 'normal');
  pdf.setFont('NanumGothic');
  pdf.setTextColor(0);
  pdf.setDrawColor(0);
  pdf.setLineWidth(BORDER);
  pdf.setFontSize(18);
  pdf.text('Tool Box Meeting 회의록', PAGE_CENTER, 19, { align: 'center' });
  pdf.setFontSize(10.5);
  pdf.text('해양순찰전담팀', RIGHT, 28, { align: 'right' });
  let y = 33;
  type Edge = [number, number, number, number];
  const edges: Edge[] = [];
  let previousRowBottom: number | undefined;
  const flushBorders = () => {
    for (const edge of edges) pdf.line(...edge);
    edges.length = 0;
    previousRowBottom = undefined;
  };
  const newPage = () => {
    flushBorders();
    pdf.addPage();
    pdf.setFontSize(10.5);
    pdf.text('Tool Box Meeting 회의록 (계속)', PAGE_CENTER, 17, { align: 'center' });
    y = CONTINUATION;
  };
  const startSection = (gap: number, height: number) => {
    if (y + gap + height > BOTTOM + .001) newPage();
    else y += gap;
  };
  const lines = (text: string, width: number): string[] => {
    pdf.setFontSize(10.5);
    return text ? pdf.splitTextToSize(text, width - PAD * 2) as string[] : [];
  };
  const rowHeight = (cells: Cell[], minimum = 8) => Math.max(minimum, ...cells.map(c => lines(c.text, c.width).length * LINE + PAD * 2));
  const rowBorders = (widths: number[], height: number) => {
    const bottom = y + height;
    if (previousRowBottom !== y) edges.push([LEFT, y, RIGHT, y]);
    edges.push([LEFT, bottom, RIGHT, bottom], [LEFT, y, LEFT, bottom]);
    let x = LEFT;
    for (const width of widths) {
      x += width;
      edges.push([x, y, x, bottom]);
    }
    previousRowBottom = bottom;
  };
  const shadeCell = (x: number, width: number, height: number) => {
    pdf.setFillColor(240, 240, 240);
    pdf.rect(x, y, width, height, 'F');
  };
  const cellText = (text: string[], x: number, width: number, height: number, center = false) => {
    pdf.setFontSize(10.5);
    const firstLine = y + (height - (text.length - 1) * LINE) / 2;
    text.forEach((line, i) => pdf.text(line, center ? x + width / 2 : x + PAD, firstLine + i * LINE,
      { align: center ? 'center' : 'left', baseline: 'middle' }));
  };
  const heading = (label: string) => {
    shadeCell(LEFT, WIDTH, HEADING);
    rowBorders([WIDTH], HEADING);
    cellText([label], LEFT, WIDTH, HEADING);
    y += HEADING;
  };
  // Flow complete text lines through bordered cells. Repeated headings stay with content.
  const cells = (columns: Cell[], minimum = 8, continuation?: string) => {
    const wrapped = columns.map(c => lines(c.text, c.width));
    const count = Math.max(1, ...wrapped.map(a => a.length));
    let offset = 0;
    while (offset < count) {
      if (BOTTOM - y < Math.max(minimum, LINE + PAD * 2)) {
        newPage(); if (continuation) heading(continuation + ' (계속)');
      }
      const capacity = Math.max(1, Math.floor((BOTTOM - y - PAD * 2) / LINE));
      const take = Math.min(count - offset, capacity);
      const height = Math.max(minimum, take * LINE + PAD * 2);
      rowBorders(columns.map(c => c.width), height);
      let x = LEFT;
      columns.forEach((cell, col) => {
        if (cell.shade) shadeCell(x, cell.width, height);
        cellText(wrapped[col].slice(offset, offset + take), x, cell.width, height, cell.center);
        x += cell.width;
      });
      y += height;
      offset += take;
    }
  };
  const field = (label: string, value: string): Cell[] => [{ text: label, width: 36, shade: true }, { text: value, width: WIDTH - 36 }];
  const section = (label: string, content: Cell[]) => {
    startSection(SECTION_GAP, HEADING + Math.min(rowHeight(content), 20));
    heading(label); cells(content, 8, label);
  };
  const data = tbmPdfContents(record);
  const people = tbmAttendees(record);
  const selectedPhotos = photos.slice(0, 2);
  const captionLines = selectedPhotos.map((photo, i) => lines(tbmPhotoCaption(photo, i), TBM_PDF_PHOTO.width));
  const captionCount = Math.max(1, ...captionLines.map(a => a.length));
  const photoHeight = HEADING + TBM_PDF_PHOTO.height + Math.max(8, captionCount * LINE + PAD * 2);
  const signWidths = [PERSON_COLUMN, PERSON_COLUMN, SIGNATURE_COLUMN];
  const signRows = (people.length ? people : [null]).map(person => {
    const name = lines(person?.name ?? '', PERSON_COLUMN);
    const position = lines(person?.position ?? '', PERSON_COLUMN);
    const height = Math.max(PERSON_HEIGHT, Math.max(name.length, position.length) * LINE + PAD * 2);
    return { person, name, position, height };
  });
  const signatureHeight = HEADING * 2 + signRows.reduce((sum, row) => sum + row.height, 0);
  const discussionCells: Cell[] = [{ text: data.discussion, width: WIDTH }];
  const discussionHeight = HEADING + rowHeight(discussionCells);
  const riskCells = (pair: { risk: string; measure: string }): Cell[] => [{ text: pair.risk, width: WIDTH / 2 }, { text: pair.measure, width: WIDTH / 2 }];
  const riskRows = data.pairs.length ? data.pairs : [{ risk: '', measure: '' }];
  const riskHeader = [{ text: '위험요인 (★ 중점)', width: WIDTH / 2, shade: true }, { text: '안전대책', width: WIDTH / 2, shade: true }];
  const earlyHeight = data.fields.reduce((n, [label, value]) => n + rowHeight(field(label, value)), 0) + SECTION_GAP + HEADING +
    rowHeight(riskHeader, HEADING) +
    riskRows.reduce((height, pair) => height + rowHeight(riskCells(pair), 10), 0);
  const signatureAndPhotos = signatureHeight + PHOTO_GAP + photoHeight;
  const tail = discussionHeight + SECTION_GAP + signatureAndPhotos;
  // For two-page reports move discussion + signatures + photos together where they fit.
  // Do not leave an otherwise fitting photo table alone on the next page.
  const moveDiscussion = earlyHeight + SECTION_GAP + tail > BOTTOM - y && earlyHeight <= BOTTOM - y && tail <= BOTTOM - CONTINUATION;

  for (const [label, value] of data.fields) cells(field(label, value));
  startSection(SECTION_GAP, HEADING + rowHeight(riskHeader, HEADING) + 10);
  heading('위험요인 및 안전대책');
  cells(riskHeader, HEADING);
  for (const pair of riskRows) cells(riskCells(pair), 10, '위험요인 및 안전대책');
  if (moveDiscussion) {
    newPage();
    heading('추가 논의 및 조치사항');
    cells(discussionCells, 8, '추가 논의 및 조치사항');
  } else section('추가 논의 및 조치사항', discussionCells);

  startSection(SECTION_GAP, signatureAndPhotos <= BOTTOM - CONTINUATION ? signatureAndPhotos : HEADING * 2 + signRows[0].height);
  const signatureHeading = (continued = false) => {
    heading('참석자 확인 및 개별 자필 서명' + (continued ? ' (계속)' : ''));
    let x = LEFT;
    rowBorders(signWidths, HEADING);
    for (const [i, label] of ['직책', '성명', '서명'].entries()) {
      const width = signWidths[i];
      shadeCell(x, width, HEADING);
      cellText([label], x, width, HEADING, true);
      x += width;
    }
    y += HEADING;
  };
  signatureHeading();
  const photoStartHeight = Math.min(photoHeight, HEADING + TBM_PDF_PHOTO.height + 14);
  for (const [i, { person, name, position, height }] of signRows.entries()) {
    const withPhotos = HEADING * 2 + height + PHOTO_GAP + photoStartHeight;
    const reserve = i === signRows.length - 1 && i > 0 && withPhotos <= BOTTOM - CONTINUATION
      ? height + PHOTO_GAP + photoStartHeight : height;
    if (y + reserve > BOTTOM) { newPage(); signatureHeading(true); }
    rowBorders(signWidths, height);
    cellText(position, LEFT, PERSON_COLUMN, height);
    cellText(name, LEFT + PERSON_COLUMN, PERSON_COLUMN, height);
    if (person?.signature && signatureStatus(record, person) === '서명 완료') {
      const image = await trimTbmSignature(person.signature.image);
      if (image) {
        const info = pdf.getImageProperties(image);
        const ratio = Math.min(76 / info.width, (height - 3) / info.height);
        const w = info.width * ratio, h = info.height * ratio;
        pdf.addImage(image, 'PNG', LEFT + PERSON_COLUMN * 2 + (SIGNATURE_COLUMN - w) / 2, y + (height - h) / 2, w, h);
      }
    }
    y += height;
  }

  startSection(PHOTO_GAP, photoStartHeight);
  heading('TBM 실시사진');
  rowBorders([TBM_PDF_PHOTO.width, TBM_PDF_PHOTO.width], TBM_PDF_PHOTO.height);
  for (let i = 0; i < 2; i++) {
    const x = LEFT + TBM_PDF_PHOTO.width * i;
    const photo = selectedPhotos[i];
    if (photo) await addTbmPdfPhoto(pdf, photo.blob, x, y);
  }
  y += TBM_PDF_PHOTO.height;
  cells([0, 1].map(i => ({ text: selectedPhotos[i] ? tbmPhotoCaption(selectedPhotos[i], i) : '', width: TBM_PDF_PHOTO.width, center: true })), 8, 'TBM 실시사진 · 부제');
  flushBorders();
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); pdf.setFontSize(9); pdf.text(page + ' / ' + pages, PAGE_CENTER, 289, { align: 'center' });
  }
  return pdf.output('blob');
}

export async function downloadTbmPdf(record: TbmRecord, photos: TbmPhoto[]) {
  downloadTbmFile(await makeTbmPdf(record, photos), 'TBM_' + record.vessel + '호_' + record.date.slice(0, 10) + '.pdf');
}
