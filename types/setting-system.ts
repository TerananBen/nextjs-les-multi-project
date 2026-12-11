export interface AlertSetting {
  name: string
  value: string
  check_box: string // "0" or "1"
  last_update: string
  type: string
}

export interface GetDataAlertStreetLightResponse {
  result: boolean
  apiName: string
  dateTime: string
  dataReturn: AlertSetting[]
}

export interface SettingAlertStreetLightResponse {
  result: boolean
  apiName: string
  dateTime: string
  dataReturn: boolean
}

export interface DailyAlertEmail {
  email: string
  isEnabled: boolean
}

export interface DailyAlertConfig {
  isConfigured?: boolean
  isEnabled: boolean
  notifyTime: string
  timeZoneId: string
  language: string
  rootGroupCode: string | null
  wattOver: number
  wattLess: number
  voltOver: number
  voltLess: number
  isLineEnabled: boolean
  lineAccessToken: string
  lineGroupId: string
  isTelegramEnabled: boolean
  telegramBotToken: string
  telegramChatId: string
  emails: DailyAlertEmail[]
}

export interface DailyAlertLanguageOption {
  code: string
  label: string
  isDefault?: boolean
}

export interface DailyAlertLogItem {
  id: string
  projectName: string
  targetDate: string
  status: string
  lineStatus: string | null
  telegramStatus: string | null
  emailSuccessCount: number
  emailFailedCount: number
  messagePreview: string | null
  errorMessage: string | null
  durationMs?: number
  executedAt: string
}

export interface TestDailyAlertPayload {
  sendLine: boolean
  sendTelegram: boolean
  sendEmail: boolean
  customMessage: string | null
}

export interface TriggerDailyAlertPayload {
  targetDate: string | null
}

export interface DailyAlertAdminItem extends DailyAlertConfig {
  id: number | string
  projectName: string
  isConfigured: boolean
  hangfireJobId?: string | null
  lastRunAt?: string | null
  lastRunStatus?: string | null
  lastRunMessage?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface DailyAlertTemplateItem {
  id?: number | string
  languageCode: string
  languageName: string
  isEnabled: boolean
  isDefault: boolean
  emailSubjectTemplate: string
  messageTemplate: string
  testEmailSubjectTemplate: string
  testMessageTemplate: string
  createdAt?: string | null
  updatedAt?: string | null
}

export interface SaveDailyAlertTemplatePayload {
  languageName: string
  isEnabled: boolean
  isDefault: boolean
  emailSubjectTemplate: string
  messageTemplate: string
  testEmailSubjectTemplate: string
  testMessageTemplate: string
}
