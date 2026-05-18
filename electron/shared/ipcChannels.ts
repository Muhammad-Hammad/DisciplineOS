export const IPC_CHANNELS = {
  invoke: {
    task: {
      listToday: 'task:listToday',
      create: 'task:create',
      update: 'task:update',
      editSeries: 'task:editSeries',
      remove: 'task:remove',
    },
    session: {
      getActiveSession: 'session:getActiveSession',
      pauseTimer: 'session:pauseTimer',
      resumeTimer: 'session:resumeTimer',
      skipPhase: 'session:skipPhase',
      stopSession: 'session:stopSession',
      openReflection: 'session:openReflection',
      submitReflection: 'session:submitReflection',
    },
    calendar: {
      range: 'calendar:range',
      reschedule: 'calendar:reschedule',
    },
    analytics: {
      summary: 'analytics:summary',
    heatmap: 'analytics:heatmap',
    reflections: 'analytics:reflections',
    exportCsv: 'analytics:exportCsv',
    categoryBreakdown: 'analytics:categoryBreakdown',
    },
    settings: {
      get: 'settings:get',
      update: 'settings:update',
    },
    timer: {
      getState: 'timer:getState',
    },
    crashRecovery: {
      list: 'crashRecovery:list',
      resolve: 'crashRecovery:resolve',
    },
    onboarding: {
      getState: 'onboarding:getState',
      advance: 'onboarding:advance',
      finish: 'onboarding:finish',
    },
    updater: {
      checkForUpdatesManual: 'updater:checkForUpdatesManual',
    },
    hotkeys: {
      register: 'hotkeys:register',
      unregisterAll: 'hotkeys:unregisterAll',
    },
    demo: {
      loadDemoData: 'demo:loadDemoData',
    },
    recap: {
      get: 'recap:get',
      list: 'recap:list',
    },
    sync: {
      status: 'sync:status',
      runNow: 'sync:runNow',
      configure: 'sync:configure',
      listConflicts: 'sync:listConflicts',
      resolveConflict: 'sync:resolveConflict',
    },
    importer: {
      pickJsonThenPreview: 'importer:pickJsonThenPreview',

      previewJsonText: 'importer:previewJsonText',

      previewMarkdown: 'importer:previewMarkdown',

      commitJson: 'importer:commitJson',

      commitJsonFromText: 'importer:commitJsonFromText',

      commitMarkdown: 'importer:commitMarkdown',

    },
    notifications: {
      permissionProbe: 'notifications:permissionProbe',
    },
    navigate: {
      recapWeek: 'navigate:recapWeek',
    },
    system: {
      openLogFolder: 'system:openLogFolder',
      backupNow: 'system:backupNow',
      showOpenDialog: 'system:showOpenDialog',
      showSaveDialog: 'system:showSaveDialog',
      sendTestNotification: 'system:sendTestNotification',
      setAutoStart: 'system:setAutoStart',
    },
  },
  renderer: {
    timerTick: 'discipline/timer/tick',
    statusChanged: 'discipline/statusChanged',
    banner: 'discipline/banner',
    updater: 'discipline/updater',
    reflectionRequired: 'discipline/reflectionRequired',
    navigate: 'discipline/navigate',
    crashRecoveryPrompt: 'discipline/crashRecoveryPrompt',
  },
} as const
