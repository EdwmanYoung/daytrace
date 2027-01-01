import { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, powerMonitor, safeStorage, screen, shell, systemPreferences, Tray } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { LocalStore } from './store.mjs';
import { ApiKeyVault } from './api-key-vault.mjs';
import { ActivityCollector } from './activity-collector.mjs';
import { ACTIVITY_INTERVAL_MS, getActivitySavePlan, recordActivitySample } from './activity-segments.mjs';
import { classifyActivity, FocusAutoStartGate, localDateKey, shouldTreatAsIdle, tickTimer } from '../shared/focus.js';
import { shouldShowFloatingTimer, shouldShowForcedBreak } from '../shared/window-state.js';
import { createInitialTimer } from '../shared/defaults.js';
import { createAnalysisDataFromLogs, createLocalAnalysisReport, getAnalysisDateRanges, getDueReportKind, getReportScheduleKey } from '../shared/analysis.js';
import { fetchLlmModels, hasCompleteLlmConfig, requestDailyQuote, requestLlmAnalysis, requestLlmFocusClassification } from './llm.mjs';
import { LlmFocusClassifier } from './focus-llm.mjs';
import { createLocalDailyQuote, normalizeMottoText, resolveDailyQuote, shouldGenerateDailyQuote } from '../shared/daily-quote.js';
import { presentActivity, presentDayLog } from './activity-presentation.mjs';
import { defaultFloatBounds, floatContentSize, restoreFloatBounds, snapFloatBounds } from './float-window.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backgroundLaunch = '--background';
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let mainWindow = null;
let floatWindow = null;
let breakWindow = null;
let tray = null;
let store = null;
let currentSegment = null;
let currentActivity = null;
let floatDismissed = false;
let floatSaveTimer = null;
let floatBoundsApplying = false;
let floatDragging = false;
let quitting = false;
const focusGate = new FocusAutoStartGate();
const foregroundCollector = new ActivityCollector();
const llmFocusClassifier = new LlmFocusClassifier(requestLlmFocusClassification);
let polling = false;
let reportGenerating = false;
let dailyQuotePromise = null;
let lastMarkdownSave = 0;
let lastActivitySave = 0;
let trackingGeneration = 0;
let trayMenuState = '';
let lastActivityMessage = '';

const friendlyNames = {
  code: 'Visual Studio Code', cursor: 'Cursor', daytrace: '迹刻 Daytrace', '迹刻 daytrace': '迹刻 Daytrace', msedge: 'Microsoft Edge', chrome: 'Google Chrome',
  winword: 'Microsoft Word', excel: 'Microsoft Excel', powerpnt: 'PowerPoint', obsidian: 'Obsidian',
  notion: 'Notion', wechat: '微信', weixin: '微信', dingtalk: '钉钉', feishu: '飞书', explorer: '文件资源管理器',
};

function friendlyAppName(processName) {
  const key = processName.toLowerCase().replace(/\.exe$/, '');
  return (Object.hasOwn(friendlyNames, key) && friendlyNames[key]) || processName.replace(/\.exe$/i, '') || '未知应用';
}

function updateLoginItem() {
  if (!app.isPackaged || !['win32', 'darwin'].includes(process.platform)) return;
  app.setLoginItemSettings({
    openAtLogin: store.settings.launchOnStartup,
    ...(process.platform === 'win32' ? { args: [backgroundLaunch] } : {}),
  });
}

function activityPermission() {
  const required = process.platform === 'darwin';
  return { required, granted: !required || systemPreferences.isTrustedAccessibilityClient(false) };
}

function notify(title, body, onClick) {
  if (!store?.settings.showNotifications || !Notification.isSupported()) return;
  const notification = new Notification({ title, body, silent: false });
  if (onClick) notification.on('click', onClick);
  notification.show();
}

function currentDailyQuote() {
  return resolveDailyQuote({
    date: localDateKey(),
    mottoText: store.settings.mottoText,
    cached: store.dailyQuote,
  });
}

function sharedLlmSettings() {
  return { ...store.settings, llmApiKey: store.apiKeys.value };
}

function snapshot() {
  return {
    settings: store.publicSettings(),
    today: presentDayLog(store.today),
    timer: store.timer,
    currentActivity: presentActivity(currentActivity),
    logs: store.summaries(),
    reports: store.reports,
    dailyQuote: currentDailyQuote(),
    dataPath: store.root,
    isDesktop: true,
    activityPermission: activityPermission(),
  };
}

function timerSnapshot() {
  return { timer: store.timer, settings: { floatAlwaysOnTop: store.settings.floatAlwaysOnTop } };
}

function activitySnapshot() {
  return {
    date: store.today.date,
    totalActiveSeconds: store.today.totalActiveSeconds,
    totalFocusSeconds: store.today.totalFocusSeconds,
    segment: currentSegment ? presentActivity(currentSegment) : null,
    currentActivity: presentActivity(currentActivity),
  };
}

function webPreferences() {
  return {
    preload: path.join(__dirname, 'preload.cjs'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  };
}

async function loadRenderer(window, route = '') {
  const search = route ? `?window=${route}` : '';
  if (process.env.VITE_DEV_SERVER_URL) await window.loadURL(`${process.env.VITE_DEV_SERVER_URL}/${search}`);
  else await window.loadFile(path.join(__dirname, '../dist/index.html'), { search });
}

function syncWindows(showFloat = false) {
  if (!store || quitting) return;
  if (shouldShowFloatingTimer(store.settings, store.timer, floatDismissed)) {
    if (!floatWindow && (showFloat || mainWindow?.isFocused())) {
      void createFloatWindow(showFloat).catch((error) => console.error('Floating timer failed to load:', error));
    }
  } else if (floatWindow && !floatWindow.isDestroyed()) {
    if (floatSaveTimer || floatDragging) void persistFloatBounds();
    floatWindow.destroy();
  }

  if (breakWindow && !shouldShowForcedBreak(store.settings, store.timer)) {
    breakWindow.destroy();
  }
}

function canUpdate(window) {
  return window && !window.isDestroyed() && window.isVisible() && !window.isMinimized() && !window.webContents.isLoading();
}

function sendMainSnapshot() {
  if (!canUpdate(mainWindow)) return;
  lastActivityMessage = '';
  mainWindow.webContents.send('snapshot:update', snapshot());
}

function sendActivitySnapshot() {
  if (!canUpdate(mainWindow)) return;
  const data = activitySnapshot();
  const serialized = JSON.stringify(data);
  if (serialized === lastActivityMessage) return;
  lastActivityMessage = serialized;
  mainWindow.webContents.send('activity:update', data);
}

function broadcastTimer() {
  const data = timerSnapshot();
  for (const window of [mainWindow, floatWindow, breakWindow]) {
    if (canUpdate(window)) window.webContents.send('timer:update', data);
  }
}

function broadcast() {
  syncWindows();
  sendMainSnapshot();
  broadcastTimer();
  updateTrayMenu();
}

function startPhase(phase, autoStarted = false) {
  const settings = store.settings;
  const minutes = phase === 'focus' ? settings.focusMinutes : phase === 'longBreak' ? settings.longBreakMinutes : settings.shortBreakMinutes;
  floatDismissed = false;
  store.timer = {
    ...store.timer,
    status: 'running',
    phase,
    remainingSeconds: minutes * 60,
    totalSeconds: minutes * 60,
    autoStarted,
    startedAt: new Date().toISOString(),
  };
}

async function finishPhase(phase) {
  const completedCycles = store.timer.completedCycles;
  if (phase === 'focus') {
    const now = new Date().toISOString();
    store.today.pomodoros.push({
      id: randomUUID(),
      start: store.timer.startedAt || now,
      end: now,
      minutes: store.settings.focusMinutes,
      trigger: store.timer.autoStarted ? 'auto' : 'manual',
    });
    const nextCycles = completedCycles + 1;
    store.timer.completedCycles = nextCycles;
    const nextPhase = nextCycles % store.settings.cyclesBeforeLongBreak === 0 ? 'longBreak' : 'shortBreak';
    startPhase(nextPhase, store.timer.autoStarted);
    notify('专注完成，做得很好',
      nextPhase === 'longBreak' ? `休息 ${store.settings.longBreakMinutes} 分钟，起身活动一下吧。` : `休息 ${store.settings.shortBreakMinutes} 分钟，喝口水再看看远处。`,
      shouldShowForcedBreak(store.settings, store.timer) ? showBreakReminder : undefined);
    await store.saveDay(true);
  } else {
    store.timer = { ...createInitialTimer(store.settings), completedCycles };
    notify('休息结束', '准备好后，可以开始下一段专注。');
  }
  await store.saveTimer();
}

function resetActivity() {
  trackingGeneration++;
  foregroundCollector.stop();
  currentSegment = null;
  currentActivity = null;
  focusGate.reset();
}

async function recordActivity() {
  if (polling || quitting || !store.settings.trackingEnabled) return;
  polling = true;
  const generation = trackingGeneration;
  try {
    const now = new Date();
    const date = localDateKey(now);
    const dayChanged = date !== store.today.date;
    if (dayChanged) {
      await store.rollover(date);
      await ensureDailyQuote();
      currentSegment = null;
    }

    if (generation !== trackingGeneration) return;
    const systemIdleSeconds = powerMonitor.getSystemIdleTime();
    const idleThresholdMinutes = Math.max(1, Number(store.settings.idleThresholdMinutes) || 1);
    const idleCandidate = systemIdleSeconds >= idleThresholdMinutes * 60;
    if (idleCandidate && !store.settings.smartIdleDetection) foregroundCollector.stop();
    const includeAudio = idleCandidate && store.settings.smartIdleDetection;
    const foregroundSample = idleCandidate && !store.settings.smartIdleDetection ? null : await foregroundCollector.sample(includeAudio);
    if (generation !== trackingGeneration) return;
    const idle = shouldTreatAsIdle(systemIdleSeconds, foregroundSample, store.settings, currentActivity);
    const sample = idle ? { processName: 'Idle', title: '离开电脑' } : foregroundSample;
    if (!sample) {
      if (currentActivity) {
        resetActivity();
        sendActivitySnapshot();
      }
      return;
    }
    const foreground = sample.processId === process.pid ? { ...sample, processName: 'Daytrace', appName: '迹刻 Daytrace' } : sample;
    const displayName = foreground.appName || friendlyAppName(foreground.processName);

    let classification = classifyActivity(`${foreground.processName} ${displayName}`, foreground.title, store.settings);
    if (!classification.isFocus && classification.category !== 'idle' && store.settings.llmFocusDetectionEnabled) {
      const llmSettings = sharedLlmSettings();
      if (hasCompleteLlmConfig(llmSettings)) {
        const decision = llmFocusClassifier.resolve({
          appName: displayName,
          processName: foreground.processName,
          title: foreground.title,
        }, llmSettings);
        if (decision) classification = { category: decision.category, isFocus: decision.isFocus };
      }
    }
    const activity = {
      appName: foreground.processName === 'Idle' ? '空闲' : displayName,
      processName: foreground.processName,
      title: foreground.title,
      ...classification,
      focusSince: null,
    };

    const shouldAutoStart = focusGate.update(
      activity.isFocus,
      now,
      store.settings.focusThresholdMinutes,
      store.settings.autoPomodoro && store.timer.status === 'idle',
    );
    activity.focusSince = focusGate.focusSince;
    currentActivity = activity;

    currentSegment = recordActivitySample(store.today, currentSegment, activity, now);

    if (shouldAutoStart) {
      startPhase('focus', true);
      notify('已自动开启番茄钟', `检测到持续 ${store.settings.focusThresholdMinutes} 分钟的学习状态，开始 ${store.settings.focusMinutes} 分钟专注。`);
      await store.saveTimer();
      broadcast();
    } else if (dayChanged) {
      broadcast();
    } else {
      sendActivitySnapshot();
    }

    const savePlan = getActivitySavePlan(now.getTime(), lastActivitySave, lastMarkdownSave);
    if (savePlan.save) {
      await store.saveDay(savePlan.saveMarkdown);
      lastActivitySave = now.getTime();
      if (savePlan.saveMarkdown) lastMarkdownSave = now.getTime();
    }
  } catch (error) {
    console.error('Activity recording failed:', error);
  } finally {
    polling = false;
  }
}

async function ensureDailyQuote(refresh = false, trigger = 'daily') {
  const date = localDateKey();
  if (normalizeMottoText(store.settings.mottoText)) return currentDailyQuote();
  if (dailyQuotePromise) return dailyQuotePromise;
  const cached = currentDailyQuote();
  if (!shouldGenerateDailyQuote({
    date,
    cached: store.dailyQuote,
    mode: store.settings.dailyQuoteRefresh,
    trigger,
    force: refresh,
  })) return cached;

  const llmSettings = sharedLlmSettings();
  const canRequest = hasCompleteLlmConfig(llmSettings);
  if (!canRequest) {
    // 未配置模型时复用当天内置短句，避免每次打开窗口都重写同一份缓存。
    if (cached.date === date && cached.source === 'local') return cached;
    const fallback = createLocalDailyQuote(date);
    try { await store.saveDailyQuote(fallback); } catch (error) { console.error('Save daily quote failed:', error); }
    return fallback;
  }

  const fallback = createLocalDailyQuote(date);
  store.dailyQuote = fallback;
  dailyQuotePromise = (async () => {
    try { await store.saveDailyQuote(fallback); } catch (error) { console.error('Save daily quote failed:', error); }
    try {
      // 实际生成请求同时验证网络、凭据和额度；任一环节失败都保留本地回退。
      const result = await requestDailyQuote(llmSettings);
      const quote = {
        date,
        text: result.text,
        source: 'llm',
        model: result.model,
        generatedAt: new Date().toISOString(),
      };
      // 请求期间切换日期或填写自定义座右铭时，不覆盖更新后的选择。
      if (date === localDateKey() && !normalizeMottoText(store.settings.mottoText)) {
        await store.saveDailyQuote(quote);
        return quote;
      }
    } catch (error) {
      console.error('Daily quote generation failed:', error instanceof Error ? error.message : error);
    }
    return currentDailyQuote();
  })();
  try {
    return await dailyQuotePromise;
  } finally {
    dailyQuotePromise = null;
  }
}

async function refreshDailyQuote(trigger = 'daily') {
  const previous = store.dailyQuote;
  const quote = await ensureDailyQuote(false, trigger);
  if (previous?.date !== quote.date || previous?.text !== quote.text || previous?.source !== quote.source) broadcast();
  return quote;
}

async function regenerateDailyQuote() {
  await ensureDailyQuote(true, 'manual');
  broadcast();
  return snapshot();
}

async function generateAnalysis(kind, scheduled = false, scheduleKey = null) {
  if (!['daily', 'weekly'].includes(kind)) throw new Error('无效分析类型');
  if (reportGenerating) throw new Error('上一份分析报告仍在生成，请稍候');
  reportGenerating = true;
  try {
    const range = getAnalysisDateRanges(kind, new Date());
    const [currentDays, previousDays] = await Promise.all([
      Promise.all(range.currentDates.map((date) => store.loadDay(date))),
      Promise.all(range.previousDates.map((date) => store.loadDay(date))),
    ]);
    const data = createAnalysisDataFromLogs(kind, currentDays, previousDays);
    let report = createLocalAnalysisReport(data, {
      scheduled,
      note: store.apiKeys.restoreError || '未配置完整模型信息，由本地分析规则生成。',
    });
    const llmSettings = sharedLlmSettings();
    if (hasCompleteLlmConfig(llmSettings)) {
      try {
        const result = await requestLlmAnalysis(llmSettings, data);
        report = {
          ...report,
          content: result.content,
          source: 'llm',
          model: result.model,
          note: `本次角色语言风格：${result.role}（${result.title}） · 由 OpenAI 兼容模型生成。`,
        };
      } catch (error) {
        report.note = `模型调用失败，已回退到本地分析：${error instanceof Error ? error.message : String(error)}`;
      }
    }
    await store.saveReport(report);
    if (scheduled && scheduleKey) await store.markScheduledReport(kind, scheduleKey);
    broadcast();
    if (scheduled) notify(kind === 'daily' ? '昨日活动分析已生成' : '每周活动分析已生成', report.source === 'llm' ? report.model : '本地规则分析');
    return report;
  } finally {
    reportGenerating = false;
  }
}

async function runScheduledReports() {
  const now = new Date();
  const kind = getDueReportKind(now);
  if (!kind || reportGenerating) return;
  if (kind === 'daily' && !store.settings.dailyAnalysisEnabled) return;
  if (kind === 'weekly' && !store.settings.weeklyAnalysisEnabled) return;
  const key = getReportScheduleKey(kind, now);
  if (store.scheduleState.lastRuns?.[kind] === key) return;
  try {
    await generateAnalysis(kind, true, key);
  } catch (error) {
    console.error('Scheduled analysis failed:', error instanceof Error ? error.message : error);
  }
}

function sanitizeSettings(patch) {
  const next = { ...patch };
  delete next.floatCollapsed;
  delete next.llmApiKeyEncrypted;
  delete next.llmApiKeyConfigured;
  const limits = {
    idleThresholdMinutes: [1, 120], focusThresholdMinutes: [1, 60], focusMinutes: [1, 120], shortBreakMinutes: [1, 60],
    longBreakMinutes: [1, 120], cyclesBeforeLongBreak: [2, 12],
  };
  for (const [key, [min, max]] of Object.entries(limits)) {
    if (key in next) next[key] = Math.max(min, Math.min(max, Number(next[key]) || min));
  }
  for (const key of ['learningApps', 'focusKeywords']) {
    if (key in next && Array.isArray(next[key])) next[key] = [...new Set(next[key].map((item) => String(item).trim()).filter(Boolean))].slice(0, 100);
  }
  for (const key of ['trackingEnabled', 'autoPomodoro', 'smartIdleDetection', 'launchOnStartup', 'showNotifications', 'showFloatingTimer', 'floatAlwaysOnTop', 'floatLocked', 'forceBreak', 'dailyAnalysisEnabled', 'weeklyAnalysisEnabled', 'llmFocusDetectionEnabled']) {
    if (key in next) next[key] = Boolean(next[key]);
  }
  for (const [key, maxLength] of Object.entries({ llmBaseUrl: 1000, llmApiKey: 500, llmModel: 200 })) {
    if (key in next) next[key] = String(next[key] || '').trim().slice(0, maxLength);
  }
  if ('mottoText' in next) next.mottoText = normalizeMottoText(next.mottoText);
  if ('dailyQuoteRefresh' in next) next.dailyQuoteRefresh = next.dailyQuoteRefresh === 'window' ? 'window' : 'daily';
  return next;
}

async function applySettings(patch) {
  const next = sanitizeSettings(patch);
  const hasApiKeyUpdate = Object.hasOwn(next, 'llmApiKey');
  const apiKey = next.llmApiKey;
  delete next.llmApiKey;
  if (hasApiKeyUpdate) store.setApiKey(apiKey);
  const previous = store.settings;
  store.settings = { ...previous, ...next };
  if (previous.trackingEnabled && !store.settings.trackingEnabled) resetActivity();
  if (previous.launchOnStartup !== store.settings.launchOnStartup) updateLoginItem();
  if (store.timer.status === 'idle') {
    store.timer = { ...createInitialTimer(store.settings), completedCycles: store.timer.completedCycles };
  }
  await store.saveSettings();
  await store.saveTimer();
  const llmChanged = hasApiKeyUpdate || previous.llmBaseUrl !== store.settings.llmBaseUrl || previous.llmModel !== store.settings.llmModel;
  if (llmChanged || previous.llmFocusDetectionEnabled !== store.settings.llmFocusDetectionEnabled) llmFocusClassifier.clear();
  const mottoChanged = previous.mottoText !== store.settings.mottoText;
  const quoteModeChanged = previous.dailyQuoteRefresh !== store.settings.dailyQuoteRefresh;
  if (llmChanged || mottoChanged || quoteModeChanged) await ensureDailyQuote(llmChanged || store.settings.dailyQuoteRefresh === 'window', 'manual');
  syncFloatWindow();
  broadcast();
  return snapshot();
}

async function setTracking(enabled) {
  store.settings.trackingEnabled = Boolean(enabled);
  if (!enabled) resetActivity();
  await store.saveSettings();
  await store.saveDay(true);
  broadcast();
  return snapshot();
}

async function timerAction(action) {
  const timer = store.timer;
  if (action === 'start' && timer.status === 'idle') startPhase(timer.phase, false);
  if (action === 'pause' && timer.status === 'running') timer.status = 'paused';
  if (action === 'resume' && timer.status === 'paused') timer.status = 'running';
  if (action === 'reset') store.timer = { ...createInitialTimer(store.settings), completedCycles: timer.completedCycles };
  if (action === 'skip') store.timer = { ...createInitialTimer(store.settings), completedCycles: timer.completedCycles };
  await store.saveTimer();
  broadcast();
}

async function showMainWindow() {
  if (!store || quitting) return;
  const created = !mainWindow;
  if (created) await createWindow();
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (!created) void refreshDailyQuote('window').catch((error) => console.error('Refresh daily quote failed:', error));
}

function floatDisplays() {
  const primary = screen.getPrimaryDisplay();
  return [primary, ...screen.getAllDisplays().filter((display) => display.id !== primary.id)];
}

function currentFloatState() {
  if (!floatWindow || floatWindow.isDestroyed()) return null;
  const bounds = floatWindow.getBounds();
  return { displayId: screen.getDisplayMatching(bounds).id, bounds };
}

function persistFloatBounds() {
  clearTimeout(floatSaveTimer);
  floatSaveTimer = null;
  const state = currentFloatState();
  if (!state) return Promise.resolve();
  return store.saveFloatWindow(state).catch((error) => console.error('Save float position failed:', error));
}

function scheduleFloatBoundsSave() {
  clearTimeout(floatSaveTimer);
  floatSaveTimer = setTimeout(() => void persistFloatBounds(), 250);
}

function syncFloatWindow() {
  if (!floatWindow || floatWindow.isDestroyed()) return;
  if (floatWindow.isAlwaysOnTop() !== store.settings.floatAlwaysOnTop) {
    floatWindow.setAlwaysOnTop(store.settings.floatAlwaysOnTop, 'floating');
  }
  floatWindow.setMovable(!store.settings.floatLocked);
  const size = floatContentSize();
  const bounds = floatWindow.getBounds();
  if (bounds.width === size.width && bounds.height === size.height) return;
  const display = screen.getDisplayMatching(bounds);
  const centered = { ...bounds, x: bounds.x + Math.round((bounds.width - size.width) / 2) };
  const next = restoreFloatBounds({ displayId: display.id, bounds: centered }, floatDisplays());
  floatBoundsApplying = true;
  floatWindow.setBounds(next);
  floatBoundsApplying = false;
  void persistFloatBounds();
}

function resetFloatPosition() {
  if (!floatWindow || floatWindow.isDestroyed()) return;
  floatWindow.setBounds(defaultFloatBounds(screen.getPrimaryDisplay().workArea));
  void persistFloatBounds();
}

function openFloatMenu() {
  if (!floatWindow || floatWindow.isDestroyed()) return;
  const settings = store.settings;
  Menu.buildFromTemplate([
    { label: '始终置顶', type: 'checkbox', checked: settings.floatAlwaysOnTop, click: () => void applySettings({ floatAlwaysOnTop: !settings.floatAlwaysOnTop }) },
    { label: '锁定位置', type: 'checkbox', checked: settings.floatLocked, click: () => void applySettings({ floatLocked: !settings.floatLocked }) },
    { type: 'separator' },
    { label: '重置位置', click: resetFloatPosition },
  ]).popup({ window: floatWindow });
}

function showFloatWindow() {
  floatDismissed = false;
  syncWindows(true);
}

function updateTrayMenu() {
  if (!tray || tray.isDestroyed() || !store) return;
  const canOpenBreak = shouldShowForcedBreak(store.settings, store.timer);
  const state = `${store.settings.trackingEnabled}:${canOpenBreak}`;
  if (trayMenuState === state) return;
  trayMenuState = state;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开迹刻', click: () => void showMainWindow() },
    { label: '显示番茄钟浮窗', click: showFloatWindow },
    { label: '查看休息倒计时', enabled: canOpenBreak, click: showBreakReminder },
    { type: 'separator' },
    { label: store.settings.trackingEnabled ? '暂停活动记录' : '继续活动记录', click: () => void setTracking(!store.settings.trackingEnabled) },
    { type: 'separator' },
    { label: '退出迹刻', click: () => app.quit() },
  ]));
  tray.setToolTip(`迹刻 Daytrace · ${store.settings.trackingEnabled ? '正在记录' : '记录已暂停'}`);
}

function createTray() {
  const name = process.platform === 'darwin' ? 'trayTemplate' : 'tray';
  const trayImage = nativeImage.createFromPath(path.join(__dirname, `../assets/${name}.png`));
  const retinaImage = nativeImage.createFromPath(path.join(__dirname, `../assets/${name}@2x.png`));
  if (!retinaImage.isEmpty()) {
    trayImage.addRepresentation({ scaleFactor: 2, width: 32, height: 32, buffer: retinaImage.toPNG() });
  }
  if (process.platform === 'darwin') trayImage.setTemplateImage(true);
  tray = new Tray(trayImage);
  tray.on('click', () => void showMainWindow());
  updateTrayMenu();
}

function registerIpc() {
  ipcMain.handle('snapshot:get', snapshot);
  ipcMain.handle('timer:get', timerSnapshot);
  ipcMain.handle('log:get', async (_event, date) => presentDayLog(date === store.today.date ? store.today : await store.loadDay(date)));
  ipcMain.handle('settings:update', (_event, patch) => applySettings(patch && typeof patch === 'object' ? patch : {}));
  ipcMain.handle('tracking:set', (_event, enabled) => setTracking(enabled));
  ipcMain.handle('timer:action', (_event, action) => {
    if (!['start', 'pause', 'resume', 'reset', 'skip'].includes(action)) throw new Error('无效计时操作');
    return timerAction(action);
  });
  ipcMain.handle('data:open', () => shell.openPath(store.root));
  ipcMain.handle('activity-permission:request', () => {
    if (process.platform === 'darwin') systemPreferences.isTrustedAccessibilityClient(true);
    broadcast();
    return snapshot();
  });
  ipcMain.handle('activity-permission:open', () => {
    if (process.platform !== 'darwin') return false;
    return shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility');
  });
  ipcMain.handle('llm:models', (_event, config) => {
    const value = config && typeof config === 'object' ? config : {};
    return fetchLlmModels({
      baseUrl: String(value.baseUrl || '').trim().slice(0, 1000),
      apiKey: String(value.apiKey || '').trim().slice(0, 500) || store.apiKeys.value,
    });
  });
  ipcMain.handle('daily-quote:refresh', () => regenerateDailyQuote());
  ipcMain.handle('analysis:generate', (_event, kind) => generateAnalysis(kind));
  ipcMain.handle('window:control', (_event, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
      return mainWindow.isMaximized();
    } else if (action === 'close') mainWindow.close();
    else throw new Error('无效窗口操作');
    return true;
  });
  ipcMain.handle('float:hide', async () => {
    floatDismissed = true;
    syncWindows();
  });
  ipcMain.handle('float:control', async (event, action) => {
    if (!floatWindow || floatWindow.isDestroyed() || event.sender !== floatWindow.webContents) return false;
    if (action === 'pin') await applySettings({ floatAlwaysOnTop: !store.settings.floatAlwaysOnTop });
    else if (action === 'lock') await applySettings({ floatLocked: !store.settings.floatLocked });
    else if (action === 'reset-position') resetFloatPosition();
    else if (action === 'menu') openFloatMenu();
    else if (action === 'drag-start') floatDragging = true;
    else if (action === 'drag-end') {
      floatDragging = false;
      await persistFloatBounds();
    } else throw new Error('无效浮窗操作');
    return true;
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    frame: false,
    backgroundColor: '#eef1f5',
    title: '迹刻 Daytrace',
    icon: path.join(__dirname, process.platform === 'win32' ? '../assets/icon.ico' : '../assets/icon.png'),
    autoHideMenuBar: true,
    webPreferences: webPreferences(),
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('focus', () => syncWindows());
  mainWindow.on('restore', sendMainSnapshot);
  mainWindow.on('closed', () => { mainWindow = null; });
  await loadRenderer(mainWindow);
  void refreshDailyQuote('window').catch((error) => console.error('Refresh daily quote failed:', error));
}

async function createFloatWindow(showRequested) {
  const bounds = restoreFloatBounds(store.floatWindowState, floatDisplays());
  floatWindow = new BrowserWindow({
    ...bounds,
    show: false,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    focusable: false,
    movable: !store.settings.floatLocked,
    alwaysOnTop: store.settings.floatAlwaysOnTop,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    backgroundMaterial: 'none',
    webPreferences: webPreferences(),
  });
  const window = floatWindow;
  window.once('ready-to-show', () => {
    if (window.isDestroyed()) return;
    if (shouldShowFloatingTimer(store.settings, store.timer, floatDismissed) && (showRequested || mainWindow?.isFocused())) {
      window.showInactive();
    } else {
      window.destroy();
    }
  });
  floatWindow.on('move', () => {
    if (!floatDragging || floatBoundsApplying || !floatWindow || floatWindow.isDestroyed()) return;
    const current = floatWindow.getBounds();
    const snapped = snapFloatBounds(current, screen.getDisplayMatching(current).workArea);
    if (snapped.x !== current.x || snapped.y !== current.y) {
      floatBoundsApplying = true;
      floatWindow.setBounds(snapped);
      floatBoundsApplying = false;
    }
    scheduleFloatBoundsSave();
  });
  floatWindow.on('moved', () => void persistFloatBounds());
  floatWindow.on('closed', () => {
    clearTimeout(floatSaveTimer);
    floatSaveTimer = null;
    floatDragging = false;
    floatWindow = null;
  });
  try {
    await loadRenderer(window, 'float');
  } catch (error) {
    if (!window.isDestroyed()) {
      window.destroy();
      throw error;
    }
  }
}

function showBreakReminder() {
  if (quitting || !shouldShowForcedBreak(store.settings, store.timer)) return;
  if (breakWindow) {
    if (breakWindow.isMinimized()) breakWindow.restore();
    breakWindow.show();
  } else {
    void createBreakWindow().catch((error) => console.error('Break window failed to load:', error));
  }
}

async function createBreakWindow() {
  breakWindow = new BrowserWindow({
    width: 900,
    height: 690,
    minWidth: 690,
    minHeight: 550,
    show: false,
    autoHideMenuBar: true,
    title: '迹刻 Daytrace · 休息倒计时',
    backgroundColor: '#eef1f5',
    webPreferences: webPreferences(),
  });
  const window = breakWindow;
  breakWindow.once('ready-to-show', () => {
    if (!window.isDestroyed() && shouldShowForcedBreak(store.settings, store.timer)) window.show();
  });
  breakWindow.on('restore', broadcastTimer);
  breakWindow.on('closed', () => { breakWindow = null; });
  try {
    await loadRenderer(window, 'break');
  } catch (error) {
    if (!window.isDestroyed()) {
      window.destroy();
      throw error;
    }
  }
}

if (gotLock) {
  app.on('second-instance', (_event, args) => {
    if (!args.includes(backgroundLaunch)) void showMainWindow();
  });
  app.on('activate', () => void showMainWindow());

  app.whenReady().then(async () => {
    store = new LocalStore(app.getPath('userData'), new ApiKeyVault(safeStorage));
    await store.init();
    registerIpc();
    if (store.settings.launchOnStartup) updateLoginItem();
    createTray();
    if (!process.argv.includes(backgroundLaunch)) await createWindow();
    syncWindows();
    void refreshDailyQuote().catch((error) => console.error('Refresh daily quote failed:', error));
    powerMonitor.on('suspend', () => {
      resetActivity();
      void store.saveDay(true).catch((error) => console.error('Save on suspend failed:', error));
    });
    setInterval(() => {
      if (quitting || store.timer.status !== 'running') return;
      const result = tickTimer(store.timer);
      store.timer = result.timer;
      if (result.completedPhase) {
        void finishPhase(result.completedPhase)
          .catch((error) => console.error('Save timer phase failed:', error))
          .finally(broadcast);
      } else {
        broadcastTimer();
      }
    }, 1000);
    setInterval(recordActivity, ACTIVITY_INTERVAL_MS);
    setInterval(() => {
      void runScheduledReports();
      void refreshDailyQuote().catch((error) => console.error('Refresh daily quote failed:', error));
    }, 30_000);
    await recordActivity();
    await runScheduledReports();
  });

  app.on('window-all-closed', () => {
    // 窗口关闭后仍驻留系统托盘，只有托盘“退出迹刻”会结束进程。
  });
  app.on('before-quit', async (event) => {
    if (!store || quitting) return;
    event.preventDefault();
    quitting = true;
    resetActivity();
    try {
      await persistFloatBounds();
      await store.saveDay(true);
      await store.saveTimer();
    } catch (error) {
      console.error('Save on exit failed:', error);
    } finally {
      app.quit();
    }
  });
}
