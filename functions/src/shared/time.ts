/** 한국 시간(KST) 기준 날짜·월. */
export function kstDate(now = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function kstMonth(now = new Date()): string {
  return kstDate(now).slice(0, 7);
}
