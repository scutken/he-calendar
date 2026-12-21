export interface SolarTermInfo {
  term: string;
  slug: string;
}

export const SOLAR_TERMS_BY_LONGITUDE: SolarTermInfo[];
export const SOLAR_TERMS: SolarTermInfo[];

export function getSolarApparentLongitude(jde: number): number;
export function getSolarTerm(date?: Date): string;
export function getSolarTermFromYmd(year: number, month: number, day: number): string;
export function getSolarTermSlug(term: string): string;
export function getSolarTermBySlug(slug: string): string | null;
