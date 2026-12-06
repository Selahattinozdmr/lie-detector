export interface Mutant {
  id: string;
  file: string;
  line: number;
  column: number;
  operator: string;
  original: string;
  replacement: string;
  mutatedSource: string;
  start?: number;
  end?: number;
}
