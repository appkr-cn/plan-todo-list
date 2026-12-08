/**
 * 把一天补齐成模板里的全部时段。
 * 库里缺哪一段，就用模板（设置里的时段）补一张空票根，只用于展示，不改数据。
 */
export function fillPeriods(template, periods) {
  const map = new Map((periods || []).map((p) => [p.periodKey, p]));
  return (template || []).map((t) => {
    const live = map.get(t.periodKey);
    if (live) return live;
    return {
      id: null,
      periodKey: t.periodKey,
      name: t.name,
      start: t.start,
      end: t.end,
      items: [],
      note: '',
      voided: false,
      status: 'empty',
      progress: { total: 0, done: 0 },
      placeholder: true,
    };
  });
}
