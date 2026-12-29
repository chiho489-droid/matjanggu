export function score(cases: unknown): {
  recall: number;
  precision: number;
  whole: number;
  n: number;
  missed: number;
  wrong: number;
  stray: number;
  bad: { id: string; style: string; miss: string[]; wrong: string[]; stray: string[] }[];
};
