export function shouldShowFloatingTimer(settings, timer, dismissed = false) {
  return Boolean(settings.showFloatingTimer && timer.status !== 'idle' && !dismissed);
}

export function shouldShowForcedBreak(settings, timer) {
  return Boolean(settings.forceBreak && timer.autoStarted && timer.phase !== 'focus' && timer.status !== 'idle');
}
