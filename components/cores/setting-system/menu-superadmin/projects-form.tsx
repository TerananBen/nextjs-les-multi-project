"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { ProjectConfig, ColorPreset, ProjectType } from "@/config/projects/types"
import {
  SaveProjectPayload,
  uploadProjectAsset,
  checkProjectId,
} from "@/app/actions/project-management"
import { useTranslations } from "next-intl"
import { COLOR_PRESET_BG_CLASSES } from "@/config/projects/helper"
import { cn } from "@/lib/utils"
import { Upload, Loader2, Image as ImageIcon, Info } from "lucide-react"
import { toast } from "sonner"

const COLOR_OPTIONS: ColorPreset[] = [
  "blue",
  "slate",
  "emerald",
  "indigo",
  "red",
  "rose",
  "orange",
  "green",
  "cyan",
  "navy",
  "charcoal",
]

const PROJECT_TYPE_OPTIONS: ProjectType[] = ["outdoor", "indoor"]
const PROJECT_ID_REGEX = /^[a-zA-Z0-9_-]{2,50}$/

const createFormSchema = (t: (key: string) => string, isEdit: boolean) =>
  z.object({
    id: isEdit
      ? z.string().optional()
      : z
          .string({ error: t("form.idRequired") })
          .refine((v) => v.trim().length > 0, { error: t("form.idRequired") })
          .refine((v) => PROJECT_ID_REGEX.test(v.trim()), { error: t("form.idInvalid") }),
    name: z
      .string({ error: t("form.nameRequired") })
      .refine((v) => v.trim().length > 0, { error: t("form.nameRequired") }),
    domain: z
      .string({ error: t("form.domainRequired") })
      .refine((v) => v.trim().length > 0, { error: t("form.domainRequired") }),
    projectType: z.enum(["outdoor", "indoor"], { error: t("form.selectProjectType") }),
    logo: z.string().optional(),
    appIcon: z.string().optional(),
    color: z
      .enum(
        [
          "blue",
          "slate",
          "emerald",
          "indigo",
          "red",
          "rose",
          "orange",
          "green",
          "teal",
          "cyan",
          "navy",
          "charcoal",
          "gray",
          "pink",
          "purple",
          "amber",
          "skyblue",
        ],
        { error: t("form.selectColor") }
      )
      .optional(),
    enableLoginOtp: z.boolean(),
  })

export type ProjectFormValues = z.infer<ReturnType<typeof createFormSchema>>

interface ProjectFormProps {
  initialData?: ProjectConfig | null
  onSubmit: (values: SaveProjectPayload) => void
  onCancel: () => void
  isLoading?: boolean
}

export function ProjectForm({ initialData, onSubmit, onCancel, isLoading }: ProjectFormProps) {
  const t = useTranslations("ProjectSettings")

  const formSchema = React.useMemo(
    () => createFormSchema(t, Boolean(initialData)),
    [t, initialData]
  )

  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      id: initialData?.code || initialData?.id || "",
      name: initialData?.name || "",
      domain: initialData?.domain || "",
      projectType: initialData?.projectType === "indoor" ? "indoor" : "outdoor",
      logo: initialData?.logo || "",
      appIcon: initialData?.appIcon || "",
      color: (initialData?.color as ColorPreset) || "blue",
      enableLoginOtp: initialData?.enableLoginOtp ?? false,
    },
  })

  const [uploadingField, setUploadingField] = React.useState<"logo" | "appIcon" | null>(null)
  const [isUploading, setIsUploading] = React.useState(false)
  const [isCheckingId, setIsCheckingId] = React.useState(false)
  const [pendingFiles, setPendingFiles] = React.useState<{ logo?: File; appIcon?: File }>({})
  const [logoError, setLogoError] = React.useState(false)
  const [appIconError, setAppIconError] = React.useState(false)
  const logoInputRef = React.useRef<HTMLInputElement>(null)
  const appIconInputRef = React.useRef<HTMLInputElement>(null)
  const previewUrlsRef = React.useRef<{ logo?: string; appIcon?: string }>({})

  const revokePreviewUrl = React.useCallback((fieldName?: "logo" | "appIcon") => {
    const fields: ("logo" | "appIcon")[] = fieldName ? [fieldName] : ["logo", "appIcon"]
    for (const f of fields) {
      const existing = previewUrlsRef.current[f]
      if (existing) {
        URL.revokeObjectURL(existing)
        delete previewUrlsRef.current[f]
      }
    }
  }, [])

  React.useEffect(() => {
    return () => {
      revokePreviewUrl()
    }
  }, [revokePreviewUrl])

  const processFile = (file: File, fieldName: "logo" | "appIcon") => {
    const allowedExtensions = [".png", ".jpg", ".jpeg", ".svg", ".webp", ".ico"]
    const dotIndex = file.name.lastIndexOf(".")
    const ext = dotIndex >= 0 ? file.name.slice(dotIndex).toLowerCase() : ""

    if (!allowedExtensions.includes(ext)) {
      toast.error(t("form.uploadError"))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("form.uploadError"))
      return
    }

    revokePreviewUrl(fieldName)
    const objectUrl = URL.createObjectURL(file)
    previewUrlsRef.current[fieldName] = objectUrl
    setPendingFiles((prev) => ({ ...prev, [fieldName]: file }))
    form.setValue(fieldName, objectUrl, { shouldValidate: true, shouldDirty: true })
    if (fieldName === "logo") setLogoError(false)
    if (fieldName === "appIcon") setAppIconError(false)
  }

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    fieldName: "logo" | "appIcon"
  ) => {
    const file = e.target.files?.[0]
    if (file) {
      processFile(file, fieldName)
    }
    e.target.value = ""
  }

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>, fieldName: "logo" | "appIcon") => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) {
      processFile(file, fieldName)
    }
  }

  React.useEffect(() => {
    revokePreviewUrl()
    setPendingFiles({})
    setLogoError(false)
    setAppIconError(false)
    if (initialData) {
      form.reset({
        id: initialData.code || initialData.id,
        name: initialData.name,
        domain: initialData.domain,
        projectType: initialData.projectType === "indoor" ? "indoor" : "outdoor",
        logo: initialData.logo || "",
        appIcon: initialData.appIcon || "",
        color: initialData.color || "blue",
        enableLoginOtp: initialData.enableLoginOtp ?? false,
      })
    } else {
      form.reset({
        id: "",
        name: "",
        domain: "",
        projectType: "outdoor",
        logo: "",
        appIcon: "",
        color: "blue",
        enableLoginOtp: false,
      })
    }
  }, [initialData, form, revokePreviewUrl])

  const isBusy = Boolean(isLoading || isUploading || isCheckingId)

  const handleSubmit = async (values: ProjectFormValues) => {
    if (!initialData) {
      const cleanId = values.id?.trim()
      if (!cleanId) {
        form.setError("id", { message: t("form.idRequired") })
        return
      }
      if (!PROJECT_ID_REGEX.test(cleanId)) {
        form.setError("id", { message: t("form.idInvalid") })
        return
      }
      setIsCheckingId(true)
      try {
        const check = await checkProjectId(cleanId)
        if (check.exists) {
          form.setError("id", { message: t("form.idExists") })
          return
        }
      } finally {
        setIsCheckingId(false)
      }
    }

    const enteredCode = values.id?.trim().toLowerCase() || ""
    const projectCode =
      initialData?.code || enteredCode || (values.domain ? values.domain.split(".")[0] : "")

    let finalLogo = values.logo || ""
    let finalAppIcon = values.appIcon || ""

    if (pendingFiles.logo || pendingFiles.appIcon) {
      setIsUploading(true)
      try {
        if (pendingFiles.logo) {
          setUploadingField("logo")
          const formData = new FormData()
          formData.append("file", pendingFiles.logo)
          formData.append("type", "logo")
          if (projectCode) formData.append("projectCode", projectCode)
          const res = await uploadProjectAsset(formData)
          if (!res.success || !res.url) {
            toast.error(res.message || t("form.uploadError"))
            return
          }
          finalLogo = res.url
        }

        if (pendingFiles.appIcon) {
          setUploadingField("appIcon")
          const formData = new FormData()
          formData.append("file", pendingFiles.appIcon)
          formData.append("type", "appIcon")
          if (projectCode) formData.append("projectCode", projectCode)
          const res = await uploadProjectAsset(formData)
          if (!res.success || !res.url) {
            toast.error(res.message || t("form.uploadError"))
            return
          }
          finalAppIcon = res.url
        }
      } finally {
        setUploadingField(null)
        setIsUploading(false)
      }
    }

    onSubmit({
      ...values,
      logo: finalLogo,
      appIcon: finalAppIcon,
      color: values.color || "blue",
      code: projectCode,
      id: initialData?.id || enteredCode || "",
      actionData: initialData ? "EDIT" : "ADD",
    })
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="flex flex-col flex-1 min-h-0 overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3.5 max-h-[calc(85vh-130px)]">
          {/* Row 1: Project Name (Full Width) */}
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-xs font-medium">
                  {t("form.name")} <span className="text-destructive">*</span>
                </FormLabel>
                <FormControl>
                  <Input
                    className="h-9 text-xs sm:text-sm shadow-2xs"
                    placeholder={t("form.namePlaceholder")}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Row 2: Domain & Project Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="domain"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium">
                    {t("form.domain")} <span className="text-destructive">*</span>
                  </FormLabel>
                  <FormControl>
                    <Input
                      className="h-9 text-xs sm:text-sm shadow-2xs"
                      placeholder={t("form.domainPlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="projectType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium">
                    {t("form.projectType")} <span className="text-destructive">*</span>
                  </FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full h-9 text-xs sm:text-sm cursor-pointer shadow-2xs">
                        <SelectValue placeholder={t("form.selectProjectType")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PROJECT_TYPE_OPTIONS.map((type) => (
                        <SelectItem key={type} value={type} className="cursor-pointer text-xs">
                          {t(`form.projectTypes.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium">
                    {t("form.id")} {!initialData && <span className="text-destructive">*</span>}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t("form.idPlaceholder")}
                      {...field}
                      value={field.value || ""}
                      disabled={Boolean(initialData)}
                      className={cn(
                        "h-9 text-xs sm:text-sm shadow-2xs",
                        initialData && "bg-muted cursor-not-allowed text-muted-foreground"
                      )}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="color"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium">{t("form.color")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-full h-9 text-xs sm:text-sm cursor-pointer shadow-2xs">
                        <SelectValue placeholder={t("form.selectColor")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {COLOR_OPTIONS.map((color) => (
                        <SelectItem key={color} value={color} className="cursor-pointer text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "h-3 w-3 rounded-full border border-border/70 shadow-2xs shrink-0",
                                COLOR_PRESET_BG_CLASSES[color]
                              )}
                            />
                            <span>{t(`colors.${color}`)}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="logo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium">{t("form.logo")}</FormLabel>
                  <FormControl>
                    <div
                      className="border border-dashed border-border/80 rounded-lg p-3 bg-muted/20 hover:bg-muted/30 transition-colors flex flex-col items-center justify-between min-h-[142px] text-center"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleFileDrop(e, "logo")}
                    >
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept=".png,.jpg,.jpeg,.svg,.webp,.ico"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, "logo")}
                        disabled={isBusy}
                      />
                      <div className="flex-1 flex flex-col items-center justify-center py-1.5 w-full">
                        {field.value ? (
                          <div className="w-full flex flex-col items-center">
                            <div className="h-12 w-full flex items-center justify-center p-1 bg-background/50 rounded border border-border/40">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={field.value}
                                alt="Logo Preview"
                                className={cn(
                                  "max-h-10 max-w-full object-contain",
                                  logoError && "hidden"
                                )}
                                onError={() => setLogoError(true)}
                                onLoad={() => setLogoError(false)}
                              />
                              {logoError && (
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <ImageIcon className="h-4 w-4 opacity-50" />
                                  <span className="truncate max-w-[180px]">
                                    {pendingFiles.logo?.name || field.value}
                                  </span>
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground truncate max-w-[210px] mt-1.5 font-mono">
                              {pendingFiles.logo?.name || field.value}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center text-muted-foreground py-2">
                            <ImageIcon className="h-8 w-8 stroke-[1.5] mb-1 opacity-50" />
                            <span className="text-xs">{t("form.dragOrClick")}</span>
                          </div>
                        )}
                      </div>
                      <div className="w-full pt-2 border-t border-border/40">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full h-8 text-xs cursor-pointer shadow-2xs"
                          onClick={() => logoInputRef.current?.click()}
                          disabled={isBusy}
                        >
                          {uploadingField === "logo" ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                              {t("form.uploading")}
                            </>
                          ) : (
                            <>
                              <Upload className="h-3.5 w-3.5 mr-1.5" />
                              {field.value ? t("form.changeImage") : t("form.uploadButton")}
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="appIcon"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-medium">{t("form.appIcon")}</FormLabel>
                  <FormControl>
                    <div
                      className="border border-dashed border-border/80 rounded-lg p-3 bg-muted/20 hover:bg-muted/30 transition-colors flex flex-col items-center justify-between min-h-[142px] text-center"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleFileDrop(e, "appIcon")}
                    >
                      <input
                        ref={appIconInputRef}
                        type="file"
                        accept=".png,.jpg,.jpeg,.svg,.webp,.ico"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, "appIcon")}
                        disabled={isBusy}
                      />
                      <div className="flex-1 flex flex-col items-center justify-center py-1.5 w-full">
                        {field.value ? (
                          <div className="w-full flex flex-col items-center">
                            <div className="h-12 w-full flex items-center justify-center p-1 bg-background/50 rounded border border-border/40">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={field.value}
                                alt="Favicon Preview"
                                className={cn("h-7 w-7 object-contain", appIconError && "hidden")}
                                onError={() => setAppIconError(true)}
                                onLoad={() => setAppIconError(false)}
                              />
                              {appIconError && (
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <ImageIcon className="h-4 w-4 opacity-50" />
                                  <span className="truncate max-w-[180px]">
                                    {pendingFiles.appIcon?.name || field.value}
                                  </span>
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground truncate max-w-[210px] mt-1.5 font-mono">
                              {pendingFiles.appIcon?.name || field.value}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center text-muted-foreground py-2">
                            <ImageIcon className="h-8 w-8 stroke-[1.5] mb-1 opacity-50" />
                            <span className="text-xs">{t("form.dragOrClick")}</span>
                          </div>
                        )}
                      </div>
                      <div className="w-full pt-2 border-t border-border/40">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full h-8 text-xs cursor-pointer shadow-2xs"
                          onClick={() => appIconInputRef.current?.click()}
                          disabled={isBusy}
                        >
                          {uploadingField === "appIcon" ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                              {t("form.uploading")}
                            </>
                          ) : (
                            <>
                              <Upload className="h-3.5 w-3.5 mr-1.5" />
                              {field.value ? t("form.changeImage") : t("form.uploadButton")}
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-border/80 px-3 py-2.5 bg-muted/20 shadow-2xs text-xs text-muted-foreground">
            <Info className="h-4 w-4 shrink-0" />
            <span>{t("form.supportedFormats")}</span>
          </div>

          <FormField
            control={form.control}
            name="enableLoginOtp"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center justify-between rounded-lg border border-border/80 p-3 bg-muted/20 shadow-2xs">
                <div className="space-y-0.5 pr-4">
                  <FormLabel className="text-xs font-medium cursor-pointer">
                    {t("form.enableLoginOtp")}
                  </FormLabel>
                  <FormDescription className="text-xs text-muted-foreground">
                    {t("form.enableLoginOtpDesc")}
                  </FormDescription>
                </div>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isBusy}
                    className="cursor-pointer"
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        <div className="border-t border-border/40 bg-muted/20 px-6 py-3 flex items-center justify-end gap-2 shrink-0 rounded-b-lg">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={isBusy}
            className="cursor-pointer h-9 px-4 text-xs shadow-2xs"
          >
            {t("form.cancel")}
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isBusy}
            className="cursor-pointer h-9 px-4 text-xs font-medium shadow-2xs"
          >
            {isUploading
              ? t("form.uploading")
              : isLoading || isCheckingId
                ? t("form.saving")
                : t("form.save")}
          </Button>
        </div>
      </form>
    </Form>
  )
}
