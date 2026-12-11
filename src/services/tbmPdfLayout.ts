import type { TbmPhoto, TbmRecord } from './tbmModel.ts';

export const TBM_PDF_PHOTO = { width: 83.33, height: 62.85 } as const;
export const TBM_PDF_WIDTH = TBM_PDF_PHOTO.width * 2;
const PERSON_SET = TBM_PDF_WIDTH / 2;
export const TBM_SIGN_COLUMNS = [PERSON_SET / 4, PERSON_SET / 4, PERSON_SET / 2] as const;
export type TbmPdfCell = { text: string; width: number; shade?: boolean; bold?: boolean; wrapLeft?: boolean };

export function tbmPdfOverviewRows(fields: ReturnType<typeof tbmPdfContents>['fields']): TbmPdfCell[][] {
  const labelWidth = 36;
  const label = (text: string, width = labelWidth): TbmPdfCell => ({ text, width, shade: true, bold: true });
  const [[dateLabel, date], [taskLabel, task], [workLabel, work], [placeLabel, place], [, assessment]] = fields;
  return [
    [label(dateLabel), { text: date, width: TBM_PDF_WIDTH - labelWidth }],
    [label(taskLabel), { text: task, width: TBM_PDF_WIDTH - labelWidth }],
    [label(workLabel), { text: work, width: TBM_PDF_WIDTH - labelWidth, wrapLeft: true }],
    [label(placeLabel), { text: place, width: TBM_PDF_WIDTH - labelWidth - 31 - 37 },
      label('위험성평가\n실시여부', 31), { text: assessment, width: 37 }],
  ];
}

export function tbmPdfAttendeeRows<T>(attendees: readonly T[]): [T | null, T | null][] {
  if (!attendees.length) return [[null, null]];
  const rows: [T | null, T | null][] = [];
  for (let i = 0; i < attendees.length; i += 2) {
    rows.push([attendees[i], attendees[i + 1] ?? null]);
  }
  return rows;
}

export function tbmPdfSignaturePlacement(imageWidth: number, imageHeight: number, x: number, y: number,
  cellWidth: number, cellHeight: number, pad: number) {
  const scale = Math.min((cellWidth - pad * 2) / imageWidth, (cellHeight - pad * 2) / imageHeight);
  const width = imageWidth * scale, height = imageHeight * scale;
  return { x: x + (cellWidth - width) / 2, y: y + (cellHeight - height) / 2, width, height };
}

export const TBM_PHOTO_CAPTIONS = ['작업 전 안전회의 실시', '위험요인 및 안전대책 공유'] as const;
export const tbmPhotoCaption = (photo: TbmPhoto, index: number) => photo.caption.trim() ? photo.caption : TBM_PHOTO_CAPTIONS[index] ?? '';

// Export from the saved snapshot only. Missing form fields are not inferred from the work or vessel.
export function tbmPdfContents(record: TbmRecord) {
  const pairs = (record.riskPairs ?? []).filter(p => p.risk.trim() || p.measure.trim()).map(p => ({
    risk: (p.focus ? '★ ' : '') + p.risk,
    measure: [p.measure, p.action === 'done' ? '[안전조치: 조치 완료]' : p.action === 'pending' ? '[안전조치: 조치 전]' : ''].filter(Boolean).join('\n'),
  }));
  if (record.risks || record.measures) pairs.push({ risk: record.risks, measure: record.measures });
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ');
  const used = new Set([record.risks, record.measures, record.notes, ...(record.riskPairs ?? []).flatMap(p => [p.risk, p.measure])].flatMap(text => [text, ...text.split('\n')]).map(normalize));
  const references = record.confirmed ?? record.preset?.items.map(i => i.text) ?? [];
  const extra = references.filter(text => {
    const key = normalize(text); if (!key || used.has(key)) return false; used.add(key); return true;
  });
  const confirmed = extra.length ? (record.confirmed === undefined ? '참고사항\n' : '협의사항\n') + extra.map(item => '· ' + item).join('\n') : '';
  return {
    fields: [
      ['TBM 일시', record.date.replace('T', ' ')],
      ['작업명', record.task],
      ['작업내용', record.work],
      ['TBM 장소', record.place ?? ''],
      ['위험성평가 실시여부', record.assessment === true ? '■ 실시   □ 미실시' : record.assessment === false ? '□ 실시   ■ 미실시' : '□ 실시   □ 미실시'],
    ],
    pairs,
    discussion: [record.notes, confirmed].filter(Boolean).join('\n'),
  };
}
