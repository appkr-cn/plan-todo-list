/** 时长展示：优先「X 小时 Y 分」，不足 1 小时只给分 */
export function fmtDuration(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (!sec) return '—';
  const totalMin = Math.floor(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (!h) return m ? `${m} 分` : '不足 1 分';
  return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
}

/** 极简时长：6h20m / 40m / 33h，给宫格小字这种窄位用 */
export function fmtCompact(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (!sec) return '—';
  const totalMin = Math.floor(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (!h) return `${totalMin || 1}m`;
  return m ? `${h}h${m}m` : `${h}h`;
}

/** 计时器数字：MM:SS，超过 1 小时给 H:MM:SS */
export function fmtClock(seconds) {
  const sec = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
