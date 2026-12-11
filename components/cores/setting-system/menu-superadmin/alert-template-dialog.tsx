"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { FileText, FlaskConical, Loader2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  getAdminAlertTemplateDetailAction,
  saveAdminAlertTemplateAction,
} from "@/app/actions/daily-alerts-admin"
import { cn } from "@/lib/utils"
import type { DailyAlertTemplateItem } from "@/types/setting-system"

interface AlertTemplateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  template: DailyAlertTemplateItem | null
  existingCodes?: string[]
  onSaved?: () => void
}

const LANG_CODE_REGEX = /^[a-z0-9_-]{2,20}$/

const TEMPLATE_PLACEHOLDERS = [
  "{ProjectName}",
  "{Date}",
  "{DateTime}",
  "{TotalLostImei}",
  "{TotalLampLose}",
  "{TotalVoltageWattLose}",
  "{TotalRTULose}",
  "{TotalInternetLose}",
] as const

interface TemplateFormState {
  languageCode: string
  languageName: string
  isEnabled: boolean
  isDefault: boolean
  emailSubjectTemplate: string
  messageTemplate: string
  testEmailSubjectTemplate: string
  testMessageTemplate: string
}

const EMPTY_FORM: TemplateFormState = {
  languageCode: "",
  languageName: "",
  isEnabled: true,
  isDefault: false,
  emailSubjectTemplate: "",
  messageTemplate: "",
  testEmailSubjectTemplate: "",
  testMessageTemplate: "",
}

const toFormState = (item: DailyAlertTemplateItem): TemplateFormState => ({
  languageCode: item.languageCode,
  languageName: item.languageName,
  isEnabled: item.isEnabled,
  isDefault: item.isDefault,
  emailSubjectTemplate: item.emailSubjectTemplate,
  messageTemplate: item.messageTemplate,
  testEmailSubjectTemplate: item.testEmailSubjectTemplate,
  testMessageTemplate: item.testMessageTemplate,
})

export const AlertTemplateDialog = ({
  open,
  onOpenChange,
  template,
  existingCodes = [],
  onSaved,
}: AlertTemplateDialogProps) => {
  const t = useTranslations("AlertTemplatesAdmin")
  const isEditMode = template !== null

  const [form, setForm] = React.useState<TemplateFormState>(EMPTY_FORM)
  const [errors, setErrors] = React.useState<Partial<Record<keyof TemplateFormState, string>>>({})
  const [loadingDetail, setLoadingDetail] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  const clearFieldError = React.useCallback((field: keyof TemplateFormState) => {
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }, [])

  React.useEffect(() => {
    if (!open) return

    setErrors({})

    if (!template) {
      setForm(EMPTY_FORM)
      setLoadingDetail(false)
      return
    }

    setForm(toFormState(template))

    let cancelled = false
    setLoadingDetail(true)
    getAdminAlertTemplateDetailAction(template.languageCode)
      .then((detail) => {
        if (cancelled) return
        if (detail) {
          setForm(toFormState(detail))
        } else {
          toast.error(t("loadDetailError"))
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, template, t])

  const handleSave = async () => {
    const cleanCode = form.languageCode.trim().toLowerCase()
    const cleanName = form.languageName.trim()
    const nextErrors: Partial<Record<keyof TemplateFormState, string>> = {}

    if (!cleanCode) {
      nextErrors.languageCode = t("codeRequired")
    } else if (!isEditMode && !LANG_CODE_REGEX.test(cleanCode)) {
      nextErrors.languageCode = t("codeInvalid")
    } else if (!isEditMode && existingCodes.includes(cleanCode)) {
      nextErrors.languageCode = t("codeDuplicate")
    }
    if (!cleanName) nextErrors.languageName = t("nameRequired")
    if (!form.emailSubjectTemplate.trim()) {
      nextErrors.emailSubjectTemplate = t("emailSubjectRequired")
    }
    if (!form.messageTemplate.trim()) {
      nextErrors.messageTemplate = t("messageRequired")
    }
    if (!form.testEmailSubjectTemplate.trim()) {
      nextErrors.testEmailSubjectTemplate = t("testEmailSubjectRequired")
    }
    if (!form.testMessageTemplate.trim()) {
      nextErrors.testMessageTemplate = t("testMessageRequired")
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setErrors({})
    setSaving(true)
    try {
      const res = await saveAdminAlertTemplateAction(
        cleanCode,
        {
          languageName: cleanName,
          isEnabled: form.isEnabled,
          isDefault: form.isDefault,
          emailSubjectTemplate: form.emailSubjectTemplate,
          messageTemplate: form.messageTemplate,
          testEmailSubjectTemplate: form.testEmailSubjectTemplate,
          testMessageTemplate: form.testMessageTemplate,
        },
        isEditMode
      )
      if (res.success) {
        toast.success(t("saveSuccess"))
        onSaved?.()
        onOpenChange(false)
      } else {
        toast.error(res.message || t("saveError"))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-3xl max-h-[92vh] flex flex-col p-0 gap-0"
      >
        <DialogHeader className="px-5 py-4 border-b shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <span>{isEditMode ? t("editTitle") : t("addTitle")}</span>
            {loadingDetail && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Language Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="template-lang-code" className="text-xs font-medium">
                {t("languageCode")}{" "}
                {!isEditMode && <span className="text-destructive">*</span>}
              </Label>
              <Input
                id="template-lang-code"
                required
                aria-invalid={Boolean(errors.languageCode)}
                value={form.languageCode}
                disabled={isEditMode || saving}
                onChange={(e) => {
                  clearFieldError("languageCode")
                  setForm((prev) => ({ ...prev, languageCode: e.target.value }))
                }}
                placeholder={t("languageCodePlaceholder")}
                className={cn(
                  "h-9 text-sm font-mono bg-background",
                  errors.languageCode && "border-destructive focus-visible:ring-destructive"
                )}
              />
              {errors.languageCode && (
                <p className="text-xs text-destructive">{errors.languageCode}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="template-lang-name" className="text-xs font-medium">
                {t("languageName")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="template-lang-name"
                required
                aria-invalid={Boolean(errors.languageName)}
                value={form.languageName}
                disabled={saving}
                onChange={(e) => {
                  clearFieldError("languageName")
                  setForm((prev) => ({ ...prev, languageName: e.target.value }))
                }}
                placeholder={t("languageNamePlaceholder")}
                className={cn(
                  "h-9 text-sm bg-background",
                  errors.languageName && "border-destructive focus-visible:ring-destructive"
                )}
              />
              {errors.languageName && (
                <p className="text-xs text-destructive">{errors.languageName}</p>
              )}
            </div>
          </div>

          {/* Status Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5">
              <Label
                htmlFor="template-is-enabled"
                className="text-xs font-medium cursor-pointer"
              >
                {t("isEnabled")}
              </Label>
              <Switch
                id="template-is-enabled"
                checked={form.isEnabled}
                disabled={saving}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, isEnabled: checked }))
                }
                className="cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5">
              <Label
                htmlFor="template-is-default"
                className="text-xs font-medium cursor-pointer"
              >
                {t("isDefault")}
              </Label>
              <Switch
                id="template-is-default"
                checked={form.isDefault}
                disabled={saving}
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, isDefault: checked }))
                }
                className="cursor-pointer"
              />
            </div>
          </div>

          {/* Available Placeholders */}
          <div className="rounded-lg border bg-muted/30 px-3 py-2.5 space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t("placeholdersLabel")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_PLACEHOLDERS.map((placeholder) => (
                <Badge
                  key={placeholder}
                  variant="secondary"
                  className="font-mono text-[11px] font-normal"
                >
                  {placeholder}
                </Badge>
              ))}
            </div>
          </div>

          {/* Production Templates Section */}
          <div className="rounded-lg border bg-card p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileText className="h-4 w-4 text-primary shrink-0" />
              <span>{t("productionSection")}</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="template-email-subject" className="text-xs font-medium">
                {t("emailSubjectTemplate")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="template-email-subject"
                required
                aria-invalid={Boolean(errors.emailSubjectTemplate)}
                value={form.emailSubjectTemplate}
                disabled={saving}
                onChange={(e) => {
                  clearFieldError("emailSubjectTemplate")
                  setForm((prev) => ({
                    ...prev,
                    emailSubjectTemplate: e.target.value,
                  }))
                }}
                placeholder={t("emailSubjectPlaceholder")}
                className={cn(
                  "h-9 text-sm bg-background",
                  errors.emailSubjectTemplate &&
                    "border-destructive focus-visible:ring-destructive"
                )}
              />
              {errors.emailSubjectTemplate && (
                <p className="text-xs text-destructive">{errors.emailSubjectTemplate}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="template-message" className="text-xs font-medium">
                {t("messageTemplate")} <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="template-message"
                required
                aria-invalid={Boolean(errors.messageTemplate)}
                rows={7}
                value={form.messageTemplate}
                disabled={saving}
                onChange={(e) => {
                  clearFieldError("messageTemplate")
                  setForm((prev) => ({ ...prev, messageTemplate: e.target.value }))
                }}
                placeholder={t("messageTemplatePlaceholder")}
                className={cn(
                  "text-sm font-mono bg-background resize-y",
                  errors.messageTemplate && "border-destructive focus-visible:ring-destructive"
                )}
              />
              {errors.messageTemplate && (
                <p className="text-xs text-destructive">{errors.messageTemplate}</p>
              )}
            </div>
          </div>

          {/* Test Templates Section */}
          <div className="rounded-lg border bg-card p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FlaskConical className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
              <span>{t("testSection")}</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="template-test-subject" className="text-xs font-medium">
                {t("testEmailSubjectTemplate")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="template-test-subject"
                required
                aria-invalid={Boolean(errors.testEmailSubjectTemplate)}
                value={form.testEmailSubjectTemplate}
                disabled={saving}
                onChange={(e) => {
                  clearFieldError("testEmailSubjectTemplate")
                  setForm((prev) => ({
                    ...prev,
                    testEmailSubjectTemplate: e.target.value,
                  }))
                }}
                placeholder={t("testEmailSubjectPlaceholder")}
                className={cn(
                  "h-9 text-sm bg-background",
                  errors.testEmailSubjectTemplate &&
                    "border-destructive focus-visible:ring-destructive"
                )}
              />
              {errors.testEmailSubjectTemplate && (
                <p className="text-xs text-destructive">{errors.testEmailSubjectTemplate}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="template-test-message" className="text-xs font-medium">
                {t("testMessageTemplate")} <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="template-test-message"
                required
                aria-invalid={Boolean(errors.testMessageTemplate)}
                rows={5}
                value={form.testMessageTemplate}
                disabled={saving}
                onChange={(e) => {
                  clearFieldError("testMessageTemplate")
                  setForm((prev) => ({
                    ...prev,
                    testMessageTemplate: e.target.value,
                  }))
                }}
                placeholder={t("testMessageTemplatePlaceholder")}
                className={cn(
                  "text-sm font-mono bg-background resize-y",
                  errors.testMessageTemplate &&
                    "border-destructive focus-visible:ring-destructive"
                )}
              />
              {errors.testMessageTemplate && (
                <p className="text-xs text-destructive">{errors.testMessageTemplate}</p>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-border/40 bg-muted/20 px-5 py-3 flex flex-row items-center justify-end gap-2 shrink-0 rounded-b-lg">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="cursor-pointer h-9 px-4 text-xs shadow-2xs"
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving || loadingDetail}
            className="cursor-pointer h-9 px-4 text-xs font-medium shadow-2xs"
          >
            {saving ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                {t("saving")}
              </>
            ) : (
              t("save")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
