import { app, BrowserWindow, ipcMain, Menu, nativeImage, Notification, powerMonitor, screen, shell, Tray } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { LocalStore } from './store.mjs';
import { getForegroundActivity } from './windows-activity.mjs';
import { classifyActivity, FocusAutoStartGate, localDateKey, tickTimer } from '../shared/focus.js';
import { shouldShowFloatingTimer, shouldShowForcedBreak } from '../shared/window-state.js';
import { createInitialTimer } from '../shared/defaults.js';
import { createLocalAnalysisReport, createVirtualAnalysisData, getDueReportKind, getReportScheduleKey } from '../shared/analysis.js';
import { fetchLlmModels, requestLlmAnalysis } from './llm.mjs';
import { presentActivity, presentDayLog } from './activity-presentation.mjs';
import { defaultFloatBounds, floatContentSize, restoreFloatBounds, snapFloatBounds } from './float-window.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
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
let polling = false;
let reportGenerating = false;
let lastMarkdownSave = 0;

const friendlyNames = {
  code: 'Visual Studio Code', cursor: 'Cursor', electron: '迹刻 Daytrace', '迹刻 daytrace': '迹刻 Daytrace', msedge: 'Microsoft Edge', chrome: 'Google Chrome',
  winword: 'Microsoft Word', excel: 'Microsoft Excel', powerpnt: 'PowerPoint', obsidian: 'Obsidian',
  notion: 'Notion', wechat: '微信', weixin: '微信', dingtalk: '钉钉', feishu: '飞书', explorer: '文件资源管理器',
};

function friendlyAppName(processName) {
  const key = processName.toLowerCase().replace(/\.exe$/, '');
  return friendlyNames[key] || processName.replace(/\.exe$/i, '') || '未知应用';
}

function notify(title, body) {
  if (!store?.settings.showNotifications || !Notification.isSupported()) return;
  new Notification({ title, body, silent: false }).show();
}

async function snapshot() {
  return {
    settings: store.settings,
    today: presentDayLog(store.today),
    timer: store.timer,
    currentActivity: presentActivity(currentActivity),
    logs: store.summaries(),
    reports: store.reports,
    dataPath: store.root,
    isDesktop: true,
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
  window.webContents.once('did-finish-load', async () => {
    if (!window.isDestroyed()) window.webContents.send('snapshot:update', await snapshot());
  });
  if (process.env.VITE_DEV_SERVER_URL) await window.loadURL(`${process.env.VITE_DEV_SERVER_URL}/${search}`);
  else await window.loadFile(path.join(__dirname, '../dist/index.html'), { search });
}

function syncWindows() {
  if (!store) return;
  if (shouldShowFloatingTimer(store.settings, store.timer, floatDismissed)) {
    if (!floatWindow || floatWindow.isDestroyed()) void createFloatWindow();
    else if (!floatWindow.isVisible()) floatWindow.showInactive();
  } else if (floatWindow && !floatWindow.isDestroyed()) {
    floatWindow.hide();
  }

  if (shouldShowForcedBreak(store.settings, store.timer)) {
    if (!breakWindow || breakWindow.isDestroyed()) void createBreakWindow();
    else if (!breakWindow.isVisible()) breakWindow.show();
  } else if (breakWindow && !breakWindow.isDestroyed()) {
    breakWindow.hide();
  }
}

async function broadcast() {
  const data = await snapshot();
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isLoading()) window.webContents.send('snapshot:update', data);
  }
  syncWindows();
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
    notify('专注完成，做得很好', nextPhase === 'longBreak' ? `休息 ${store.settings.longBreakMinutes} 分钟，起身活动一下吧。` : `休息 ${store.settings.shortBreakMinutes} 分钟，喝口水再看看远处。`);
    await store.saveDay(true);
  } else {
    store.timer = { ...createInitialTimer(store.settings), completedCycles };
    notify('休息结束', '准备好后，可以开始下一段专注。');
  }
  await store.saveTimer();
}

async function recordActivity() {
  if (polling || !store.settings.trackingEnabled) return;
  polling = true;
  try {
    const now = new Date();
    const date = localDateKey(now);
    if (date !== store.today.date) {
      await store.rollover(date);
      currentSegment = null;
    }

    const idleSeconds = powerMonitor.getSystemIdleTime();
    const foreground = idleSeconds >= 60
      ? { processName: 'Idle', title: '离开电脑', appName: '空闲' }
      : await getForegroundActivity();
    if (!foreground) return;

    const classification = classifyActivity(foreground.processName, foreground.title, store.settings);
    const activity = {
      appName: foreground.processName === 'Idle' ? '空闲' : friendlyAppName(foreground.processName),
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

    const sameSegment = currentSegment
      && currentSegment.processName === activity.processName
      && currentSegment.title === activity.title
      && currentSegment.category === activity.category;
    if (sameSegment) {
      currentSegment.end = now.toISOString();
      currentSegment.duration = Math.max(0, Math.floor((now.getTime() - new Date(currentSegment.start).getTime()) / 1000));
    } else {
      currentSegment = {
        id: randomUUID(),
        appName: activity.appName,
        processName: activity.processName,
        title: activity.title,
        start: now.toISOString(),
        end: now.toISOString(),
        duration: 0,
        category: activity.category,
        isFocus: activity.isFocus,
      };
      store.today.segments.push(currentSegment);
    }
    store.today.totalActiveSeconds = store.today.segments.filter((item) => item.category !== 'idle').reduce((sum, item) => sum + item.duration, 0);
    store.today.totalFocusSeconds = store.today.segments.filter((item) => item.isFocus).reduce((sum, item) => sum + item.duration, 0);

    if (shouldAutoStart) {
      startPhase('focus', true);
      notify('已自动开启番茄钟', `检测到持续 ${store.settings.focusThresholdMinutes} 分钟的学习状态，开始 ${store.settings.focusMinutes} 分钟专注。${store.settings.forceBreak ? '结束后将显示强制休息提醒。' : ''}`);
      await store.saveTimer();
    }

    const saveMarkdown = now.getTime() - lastMarkdownSave > 60_000;
    await store.saveDay(saveMarkdown);
    if (saveMarkdown) lastMarkdownSave = now.getTime();
    await broadcast();
  } finally {
    polling = false;
  }
}

async function generateAnalysis(kind, scheduled = false, scheduleKey = null) {
  if (!['daily', 'weekly'].includes(kind)) throw new Error('无效分析类型');
  if (reportGenerating) throw new Error('上一份分析报告仍在生成，请稍候');
  reportGenerating = true;
  try {
    const data = createVirtualAnalysisData(kind, new Date());
    let report = createLocalAnalysisReport(data, {
      scheduled,
      note: '未配置完整模型信息，由本地规则分析内置虚拟数据。',
    });
    if (store.settings.llmBaseUrl && store.settings.llmApiKey && store.settings.llmModel) {
      try {
        const result = await requestLlmAnalysis(store.settings, data);
        report = {
          ...report,
          content: result.content,
          source: 'llm',
          model: result.model,
          note: '由 OpenAI 兼容模型分析内置虚拟数据，未发送真实活动日志。',
        };
      } catch (error) {
        report.note = `模型调用失败，已回退到本地分析：${error instanceof Error ? error.message : String(error)}`;
      }
    }
    await store.saveReport(report);
    if (scheduled && scheduleKey) await store.markScheduledReport(kind, scheduleKey);
    await broadcast();
    if (scheduled) notify(kind === 'daily' ? '昨日活动分析已生成' : '每周活动分析已生成', `${report.dataMode === 'virtual' ? '基于虚拟数据 · ' : ''}${report.source === 'llm' ? report.model : '本地规则分析'}`);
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
  const limits = {
    focusThresholdMinutes: [1, 60], focusMinutes: [1, 120], shortBreakMinutes: [1, 60],
    longBreakMinutes: [1, 120], cyclesBeforeLongBreak: [2, 12],
  };
  for (const [key, [min, max]] of Object.entries(limits)) {
    if (key in next) next[key] = Math.max(min, Math.min(max, Number(next[key]) || min));
  }
  for (const key of ['learningApps', 'focusKeywords']) {
    if (key in next && Array.isArray(next[key])) next[key] = [...new Set(next[key].map((item) => String(item).trim()).filter(Boolean))].slice(0, 100);
  }
  for (const key of ['trackingEnabled', 'autoPomodoro', 'launchOnStartup', 'showNotifications', 'showFloatingTimer', 'floatAlwaysOnTop', 'floatLocked', 'floatCollapsed', 'forceBreak', 'dailyAnalysisEnabled', 'weeklyAnalysisEnabled']) {
    if (key in next) next[key] = Boolean(next[key]);
  }
  for (const [key, maxLength] of Object.entries({ llmBaseUrl: 1000, llmApiKey: 500, llmModel: 200 })) {
    if (key in next) next[key] = String(next[key] || '').trim().slice(0, maxLength);
  }
  return next;
}

async function applySettings(patch) {
  store.settings = { ...store.settings, ...sanitizeSettings(patch) };
  app.setLoginItemSettings({ openAtLogin: store.settings.launchOnStartup });
  if (store.timer.status === 'idle') {
    store.timer = { ...createInitialTimer(store.settings), completedCycles: store.timer.completedCycles };
  }
  await store.saveSettings();
  await store.saveTimer();
  syncFloatWindow();
  await broadcast();
  return snapshot();
}

async function setTracking(enabled) {
  store.settings.trackingEnabled = Boolean(enabled);
  if (!enabled) {
    currentActivity = null;
    currentSegment = null;
    focusGate.reset();
  }
  await store.saveSettings();
  await store.saveDay(true);
  await broadcast();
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
  await broadcast();
  return snapshot();
}

async function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) await createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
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
  floatWindow.setAlwaysOnTop(store.settings.floatAlwaysOnTop, 'floating');
  floatWindow.setMovable(!store.settings.floatLocked);
  const collapsed = store.settings.floatCollapsed;
  const size = floatContentSize(collapsed);
  const bounds = floatWindow.getBounds();
  if (bounds.width === size.width && bounds.height === size.height) return;
  const display = screen.getDisplayMatching(bounds);
  const centered = { ...bounds, x: bounds.x + Math.round((bounds.width - size.width) / 2) };
  const next = restoreFloatBounds({ displayId: display.id, bounds: centered }, floatDisplays(), collapsed);
  floatBoundsApplying = true;
  floatWindow.setBounds(next);
  floatBoundsApplying = false;
  void persistFloatBounds();
}

function resetFloatPosition() {
  if (!floatWindow || floatWindow.isDestroyed()) return;
  floatWindow.setBounds(defaultFloatBounds(screen.getPrimaryDisplay().workArea, store.settings.floatCollapsed));
  void persistFloatBounds();
}

function openFloatMenu() {
  if (!floatWindow || floatWindow.isDestroyed()) return;
  const settings = store.settings;
  Menu.buildFromTemplate([
    { label: '始终置顶', type: 'checkbox', checked: settings.floatAlwaysOnTop, click: () => void applySettings({ floatAlwaysOnTop: !settings.floatAlwaysOnTop }) },
    { label: '锁定位置', type: 'checkbox', checked: settings.floatLocked, click: () => void applySettings({ floatLocked: !settings.floatLocked }) },
    { type: 'separator' },
    { label: settings.floatCollapsed ? '展开浮窗' : '折叠为迷你条', click: () => void applySettings({ floatCollapsed: !settings.floatCollapsed }) },
    { label: '重置位置', click: resetFloatPosition },
  ]).popup({ window: floatWindow });
}

function showFloatWindow() {
  floatDismissed = false;
  syncWindows();
}

function updateTrayMenu() {
  if (!tray || tray.isDestroyed() || !store) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开迹刻', click: () => void showMainWindow() },
    { label: '显示番茄钟浮窗', click: showFloatWindow },
    { type: 'separator' },
    { label: store.settings.trackingEnabled ? '暂停活动记录' : '继续活动记录', click: () => void setTracking(!store.settings.trackingEnabled) },
    { type: 'separator' },
    { label: '退出迹刻', click: () => app.quit() },
  ]));
  tray.setToolTip(`迹刻 Daytrace · ${store.settings.trackingEnabled ? '正在记录' : '记录已暂停'}`);
}

function createTray() {
  const image = nativeImage.createFromPath(path.join(__dirname, '../assets/icon.png'));
  tray = new Tray(image.resize({ width: 16, height: 16 }));
  tray.on('click', () => void showMainWindow());
  updateTrayMenu();
}

function registerIpc() {
  ipcMain.handle('snapshot:get', snapshot);
  ipcMain.handle('log:get', async (_event, date) => presentDayLog(await store.loadDay(date)));
  ipcMain.handle('settings:update', (_event, patch) => applySettings(patch && typeof patch === 'object' ? patch : {}));
  ipcMain.handle('tracking:set', (_event, enabled) => setTracking(enabled));
  ipcMain.handle('timer:action', (_event, action) => {
    if (!['start', 'pause', 'resume', 'reset', 'skip'].includes(action)) throw new Error('无效计时操作');
    return timerAction(action);
  });
  ipcMain.handle('data:open', () => shell.openPath(store.root));
  ipcMain.handle('llm:models', (_event, config) => fetchLlmModels(config && typeof config === 'object' ? config : {}));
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
    else if (action === 'collapse') await applySettings({ floatCollapsed: true });
    else if (action === 'expand') await applySettings({ floatCollapsed: false });
    else if (action === 'toggle-collapse') await applySettings({ floatCollapsed: !store.settings.floatCollapsed });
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
    icon: path.join(__dirname, '../assets/icon.png'),
    autoHideMenuBar: true,
    webPreferences: webPreferences(),
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('close', (event) => {
    if (!quitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  await loadRenderer(mainWindow);
}

async function createFloatWindow() {
  const collapsed = store.settings.floatCollapsed;
  const bounds = restoreFloatBounds(store.floatWindowState, floatDisplays(), collapsed);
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
    movable: !store.settings.floatLocked,
    alwaysOnTop: store.settings.floatAlwaysOnTop,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    backgroundMaterial: 'acrylic',
    webPreferences: webPreferences(),
  });
  floatWindow.setAlwaysOnTop(store.settings.floatAlwaysOnTop, 'floating');
  floatWindow.once('ready-to-show', () => {
    if (floatWindow && shouldShowFloatingTimer(store.settings, store.timer, floatDismissed)) floatWindow.showInactive();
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
    floatDragging = false;
    floatWindow = null;
  });
  await loadRenderer(floatWindow, 'float');
}

async function createBreakWindow() {
  breakWindow = new BrowserWindow({
    show: false,
    fullscreen: true,
    frame: false,
    autoHideMenuBar: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#eef1f5',
    webPreferences: webPreferences(),
  });
  breakWindow.setAlwaysOnTop(true, 'screen-saver');
  breakWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  breakWindow.once('ready-to-show', () => {
    if (breakWindow && shouldShowForcedBreak(store.settings, store.timer)) breakWindow.show();
  });
  breakWindow.on('close', (event) => {
    if (!quitting) event.preventDefault();
  });
  breakWindow.on('closed', () => { breakWindow = null; });
  await loadRenderer(breakWindow, 'break');
}

if (gotLock) {
  app.on('second-instance', () => void showMainWindow());
  app.on('activate', () => void showMainWindow());

  app.whenReady().then(async () => {
    store = new LocalStore(app.getPath('userData'));
    await store.init();
    registerIpc();
    app.setLoginItemSettings({ openAtLogin: store.settings.launchOnStartup });
    createTray();
    await createWindow();
    syncWindows();
    setInterval(() => {
      const result = tickTimer(store.timer);
      store.timer = result.timer;
      if (result.completedPhase) void finishPhase(result.completedPhase).then(broadcast);
      else if (store.timer.status === 'running') void broadcast();
    }, 1000);
    setInterval(recordActivity, 5000);
    setInterval(() => void runScheduledReports(), 30_000);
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
    await persistFloatBounds();
    await store.saveDay(true);
    await store.saveTimer();
    app.quit();
  });
}
