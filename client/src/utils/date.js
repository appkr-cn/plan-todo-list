export const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];

export function parseDate(str) {
  const [y, m, d] = String(str).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function dateLabel(str) {
  const d = parseDate(str);
  return `${d.getMonth() + 1}月${d.getDate()}日 周${WEEK_CN[d.getDay()]}`;
}

export function shortDate(str) {
  const d = parseDate(str);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function weekName(str) {
  return `周${WEEK_CN[parseDate(str).getDay()]}`;
}
