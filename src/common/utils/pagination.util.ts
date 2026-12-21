export interface BasePageResponse<T> {
  current: number;
  size: number;
  total: number;
  pages: number;
  records: T[];
}

export function buildPageResponse<T>(
  current: number,
  size: number,
  total: number,
  records: T[],
): BasePageResponse<T> {
  const pages = total === 0 ? 0 : Math.floor((total + size - 1) / size);
  return {
    current,
    size,
    total,
    pages,
    records,
  };
}
