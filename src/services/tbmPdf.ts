import { jsPDF } from 'jspdf';
import { signatureStatus, tbmAttendees, type TbmRecord, type TbmPhoto } from './tbmModel';
import { downloadTbmFile } from './tbmFiles';
import {
  TBM_PDF_PHOTO, TBM_PDF_WIDTH, TBM_SIGN_COLUMNS, tbmPdfAttendeeRows, tbmPdfContents, tbmPdfOverviewRows,
  tbmPdfSignaturePlacement, tbmPhotoCaption, type TbmPdfCell,
} from './tbmPdfLayout';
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

const PAGE_CENTER = 105, WIDTH = TBM_PDF_WIDTH;
const LEFT = PAGE_CENTER - WIDTH / 2, RIGHT = LEFT + WIDTH;
const BOTTOM = 279, CONTINUATION = 24;
const LINE = 4.2, PAD = 1.5, HEADING = LINE + PAD * 2, PERSON_HEIGHT = 12;
const BORDER = .2, SECTION_GAP = 2, PHOTO_GAP = 4;
const SIGN_DIVIDER = .35, BOLD_STROKE = .12;

export async function makeTbmPdf(record: TbmRecord, photos: TbmPhoto[]) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true, putOnlyUsedFonts: true });
  pdf.addFileToVFS('NanumGothic.ttf', await loadFont());
  pdf.addFont('NanumGothic.ttf', 'NanumGothic', 'normal');
  pdf.setFont('NanumGothic');
  pdf.setTextColor(0);
  pdf.setDrawColor(0);
  pdf.setLineWidth(BORDER);
  const text = (value: string, x: number, y: number, align: 'left' | 'center' | 'right', bold = false, baseline?: 'middle') => {
    // Use the embedded Korean face for both weights and thicken only the selected glyphs.
    if (bold) pdf.setLineWidth(BOLD_STROKE);
    pdf.text(value, x, y, { align, baseline, renderingMode: bold ? 'fillThenStroke' : 'fill' });
    if (bold) pdf.setLineWidth(BORDER);
  };
  pdf.setFontSize(18);
  text('Tool Box Meeting 회의록', PAGE_CENTER, 19, 'center', true);
  pdf.setFontSize(10.5);
  text('해양순찰전담팀', RIGHT, 28, 'right');
  let y = 33;
  type Edge = [number, number, number, number, number?];
  const edges: Edge[] = [];
  let previousRowBottom: number | undefined;
  const flushBorders = () => {
    for (const [x1, y1, x2, y2, weight] of edges) {
      if (weight) pdf.setLineWidth(weight);
      pdf.line(x1, y1, x2, y2);
      if (weight) pdf.setLineWidth(BORDER);
    }
    edges.length = 0;
    previousRowBottom = undefined;
  };
  const newPage = () => {
    flushBorders();
    pdf.addPage();
    pdf.setFontSize(10.5);
    text('Tool Box Meeting 회의록 (계속)', PAGE_CENTER, 17, 'center', true);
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
  const rowHeight = (cells: TbmPdfCell[], minimum = 8) => Math.max(minimum, ...cells.map(c => lines(c.text, c.width).length * LINE + PAD * 2));
  const rowBorders = (widths: number[], height: number, divider?: number) => {
    const bottom = y + height;
    if (previousRowBottom !== y) edges.push([LEFT, y, RIGHT, y]);
    edges.push([LEFT, bottom, RIGHT, bottom], [LEFT, y, LEFT, bottom]);
    let x = LEFT;
    for (const [index, width] of widths.entries()) {
      x += width;
      const borderX = index === widths.length - 1 ? RIGHT : x;
      edges.push([borderX, y, borderX, bottom, index === divider ? SIGN_DIVIDER : undefined]);
    }
    previousRowBottom = bottom;
  };
  const shadeCell = (x: number, width: number, height: number) => {
    pdf.setFillColor(240, 240, 240);
    pdf.rect(x, y, width, height, 'F');
  };
  const cellText = (content: string[], x: number, width: number, height: number, center = true, bold = false) => {
    pdf.setFontSize(10.5);
    const firstLine = y + (height - (content.length - 1) * LINE) / 2;
    content.forEach((line, i) => text(line, center ? x + width / 2 : x + PAD, firstLine + i * LINE,
      center ? 'center' : 'left', bold, 'middle'));
  };
  const heading = (label: string) => {
    shadeCell(LEFT, WIDTH, HEADING);
    rowBorders([WIDTH], HEADING);
    cellText(['■ ' + label], LEFT, WIDTH, HEADING, false, true);
    y += HEADING;
  };
  // Flow complete text lines through bordered cells. Repeated headings stay with content.
  const cells = (columns: TbmPdfCell[], minimum = 8, continuation?: string) => {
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
        cellText(wrapped[col].slice(offset, offset + take), x, cell.width, height, !cell.wrapLeft || wrapped[col].length < 2, cell.bold);
        x += cell.width;
      });
      y += height;
      offset += take;
    }
  };
  const section = (label: string, content: TbmPdfCell[]) => {
    startSection(SECTION_GAP, HEADING + Math.min(rowHeight(content), 20));
    heading(label); cells(content, 8, label);
  };
  const data = tbmPdfContents(record);
  const overview = tbmPdfOverviewRows(data.fields);
  const people = tbmAttendees(record);
  const selectedPhotos = photos.slice(0, 2);
  const captionLines = selectedPhotos.map((photo, i) => lines(tbmPhotoCaption(photo, i), TBM_PDF_PHOTO.width));
  const captionCount = Math.max(1, ...captionLines.map(a => a.length));
  const photoHeight = HEADING + TBM_PDF_PHOTO.height + Math.max(8, captionCount * LINE + PAD * 2);
  const [roleWidth, nameWidth, signatureWidth] = TBM_SIGN_COLUMNS;
  const signWidths = [...TBM_SIGN_COLUMNS, ...TBM_SIGN_COLUMNS];
  const maxSignLines = Math.floor((BOTTOM - CONTINUATION - HEADING * 2 - PAD * 2) / LINE);
  const signRows = tbmPdfAttendeeRows(people).flatMap(row => {
    const sets = row.map(person => ({ person, name: lines(person?.name ?? '', nameWidth), position: lines(person?.position ?? '', roleWidth) }));
    const lineCount = Math.max(1, ...sets.map(set => Math.max(set.name.length, set.position.length)));
    return Array.from({ length: Math.ceil(lineCount / maxSignLines) }, (_, part) => {
      const offset = part * maxSignLines;
      const to = offset + maxSignLines;
      const height = Math.max(PERSON_HEIGHT, Math.min(lineCount - offset, maxSignLines) * LINE + PAD * 2);
      return { height, sets: sets.map(({ person, name, position }) => ({
        person: part === 0 ? person : null, name: name.slice(offset, to), position: position.slice(offset, to),
      })) };
    });
  });
  const signatureHeight = HEADING * 2 + signRows.reduce((sum, row) => sum + row.height, 0);
  const discussionCells: TbmPdfCell[] = [{ text: data.discussion, width: WIDTH, wrapLeft: true }];
  const discussionHeight = HEADING + rowHeight(discussionCells);
  const riskCells = (pair: { risk: string; measure: string }): TbmPdfCell[] =>
    [{ text: pair.risk, width: WIDTH / 2, wrapLeft: true }, { text: pair.measure, width: WIDTH / 2, wrapLeft: true }];
  const riskRows = data.pairs.length ? data.pairs : [{ risk: '', measure: '' }];
  const riskHeader = ['위험요인 (★ 중점)', '안전대책'].map(text => ({ text, width: WIDTH / 2, shade: true, bold: true }));
  const earlyHeight = overview.reduce((n, row) => n + rowHeight(row), 0) + SECTION_GAP + HEADING +
    rowHeight(riskHeader, HEADING) +
    riskRows.reduce((height, pair) => height + rowHeight(riskCells(pair), 10), 0);
  const signatureAndPhotos = signatureHeight + PHOTO_GAP + photoHeight;
  const tail = discussionHeight + SECTION_GAP + signatureAndPhotos;
  // For two-page reports move discussion + signatures + photos together where they fit.
  // Do not leave an otherwise fitting photo table alone on the next page.
  const moveDiscussion = earlyHeight + SECTION_GAP + tail > BOTTOM - y && earlyHeight <= BOTTOM - y && tail <= BOTTOM - CONTINUATION;

  for (const row of overview) cells(row);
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
    rowBorders(signWidths, HEADING, 2);
    for (const [i, label] of ['직책', '성명', '서명', '직책', '성명', '서명'].entries()) {
      const width = signWidths[i];
      shadeCell(x, width, HEADING);
      cellText([label], x, width, HEADING, true, true);
      x += width;
    }
    y += HEADING;
  };
  signatureHeading();
  const photoStartHeight = Math.min(photoHeight, HEADING + TBM_PDF_PHOTO.height + 14);
  for (const [i, { sets, height }] of signRows.entries()) {
    const withPhotos = HEADING * 2 + height + PHOTO_GAP + photoStartHeight;
    const reserve = i === signRows.length - 1 && i > 0 && withPhotos <= BOTTOM - CONTINUATION
      ? height + PHOTO_GAP + photoStartHeight : height;
    if (y + reserve > BOTTOM) { newPage(); signatureHeading(true); }
    rowBorders(signWidths, height, 2);
    for (const [side, { person, name, position }] of sets.entries()) {
      const x = LEFT + side * (WIDTH / 2);
      cellText(position, x, roleWidth, height);
      cellText(name, x + roleWidth, nameWidth, height);
      if (person?.signature && signatureStatus(record, person) === '서명 완료') {
        const image = await trimTbmSignature(person.signature.image);
        if (image) {
          const info = pdf.getImageProperties(image);
          const box = tbmPdfSignaturePlacement(info.width, info.height, x + roleWidth + nameWidth, y, signatureWidth, height, PAD);
          pdf.addImage(image, 'PNG', box.x, box.y, box.width, box.height);
        }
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
  cells([0, 1].map(i => ({ text: selectedPhotos[i] ? tbmPhotoCaption(selectedPhotos[i], i) : '', width: TBM_PDF_PHOTO.width })), 8, 'TBM 실시사진 · 부제');
  flushBorders();
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); pdf.setFontSize(9); text(page + ' / ' + pages, PAGE_CENTER, 289, 'center');
  }
  return pdf.output('blob');
}

export async function downloadTbmPdf(record: TbmRecord, photos: TbmPhoto[]) {
  downloadTbmFile(await makeTbmPdf(record, photos), 'TBM_' + record.vessel + '호_' + record.date.slice(0, 10) + '.pdf');
}
