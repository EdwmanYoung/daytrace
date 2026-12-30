export function hasEncodingDamage(value) {
  return String(value || '').includes('\uFFFD');
}

export function presentActivityTitle(activity) {
  const title = String(activity?.title || '无标题窗口');
  if (!hasEncodingDamage(title)) return title;
  if (/daytrace/i.test(title)) return '迹刻 Daytrace';
  const appName = String(activity?.appName || activity?.processName || '未知应用');
  return `${appName}（历史标题编码损坏，无法恢复）`;
}

export function presentActivity(activity) {
  if (!activity) return null;
  return { ...activity, title: presentActivityTitle(activity) };
}

export function presentDayLog(day) {
  return {
    ...day,
    segments: day.segments.map((item) => presentActivity(item)),
  };
}
