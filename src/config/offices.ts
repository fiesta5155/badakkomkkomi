// IDs are permanent. Names and abbreviations are display labels.
export const offices = {
  'hallyeo-east': {name:'한려해상국립공원동부사무소', short:'한동'},
  hallyeo: {name:'한려해상국립공원사무소', short:'한려'},
  dadohae: {name:'다도해해상국립공원사무소', short:'다도'},
  'dadohae-west': {name:'다도해해상국립공원서부사무소', short:'다서'},
  taean: {name:'태안해안국립공원사무소', short:'태안'},
  byeonsan: {name:'변산반도국립공원사무소', short:'변산'},
  other: {name:'기타 소속', short:'기타'},
} as const;
export type OfficeId = keyof typeof offices;
export function isOfficeId(value: unknown): value is OfficeId {
  return typeof value === 'string' && Object.hasOwn(offices, value);
}
