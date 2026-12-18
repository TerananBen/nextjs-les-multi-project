"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useTranslations } from "next-intl"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Check, Eye, EyeOff, Loader2, Upload, X } from "lucide-react"
import { updatePersonalProfile, UpdatePersonalProfileParams } from "@/app/actions/personal"
import { cn } from "@/lib/utils"

const ALLOWED_AVATAR_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"]
const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024

const createFormSchema = (t: ReturnType<typeof useTranslations>) =>
  z
    .object({
      firstName: z.string().min(1, t("form.firstNameRequired")),
      lastName: z.string().min(1, t("form.lastNameRequired")),
      newPassword: z.string().optional(),
      confirmNewPassword: z.string().optional(),
      currentPassword: z.string().min(1, t("form.currentPasswordRequired")),
    })
    .superRefine((data, ctx) => {
      const newPwd = data.newPassword?.trim() || ""
      const confirmPwd = data.confirmNewPassword?.trim() || ""

      if (confirmPwd.length > 0 && newPwd.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t("form.passwordRequiredWhenConfirm"),
          path: ["newPassword"],
        })
        return
      }

      if (newPwd.length > 0) {
        // 1. Min 8 characters
        if (newPwd.length < 8) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("form.passwordMinLength"),
            path: ["newPassword"],
          })
        }
        // 2. Uppercase >= 1
        if (!/[A-Z]/.test(newPwd)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("form.passwordUppercase"),
            path: ["newPassword"],
          })
        }
        // 3. Lowercase >= 1
        if (!/[a-z]/.test(newPwd)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("form.passwordLowercase"),
            path: ["newPassword"],
          })
        }
        // 4. Number >= 1
        if (!/[0-9]/.test(newPwd)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("form.passwordNumber"),
            path: ["newPassword"],
          })
        }
        // 5. Passwords match
        if (newPwd !== confirmPwd) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("form.passwordMismatch"),
            path: ["confirmNewPassword"],
          })
        }
      }
    })

type ProfileFormValues = z.infer<ReturnType<typeof createFormSchema>>

export interface ProfileDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user?: {
    userId?: string
    firstName?: string
    lastName?: string
    userName?: string
    name?: string
    email?: string
    role?: string
    avatar?: string
  }
}

export function ProfileDialog({ open, onOpenChange, user }: ProfileDialogProps) {
  const router = useRouter()
  const [isLoading, setIsLoading] = React.useState(false)
  const t = useTranslations("Personal")

  const [showCurrentPassword, setShowCurrentPassword] = React.useState(false)
  const [showNewPassword, setShowNewPassword] = React.useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false)
  const [pendingAvatarFile, setPendingAvatarFile] = React.useState<File | null>(null)
  const [avatarPreviewUrl, setAvatarPreviewUrl] = React.useState<string>("")
  const avatarInputRef = React.useRef<HTMLInputElement>(null)
  const previewUrlRef = React.useRef<string>("")

  const revokeAvatarPreview = React.useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = ""
    }
  }, [])

  React.useEffect(() => {
    return () => {
      revokeAvatarPreview()
    }
  }, [revokeAvatarPreview])

  const tSafe = React.useCallback(
    (key: string, fallback: string) => (t.has(key) ? t(key) : fallback),
    [t]
  )

  const handleAvatarFileSelect = (file: File) => {
    const dotIndex = file.name.lastIndexOf(".")
    const ext = dotIndex >= 0 ? file.name.slice(dotIndex).toLowerCase() : ""
    if (!ALLOWED_AVATAR_EXTENSIONS.includes(ext) || file.size > MAX_AVATAR_SIZE_BYTES) {
      toast.error(
        tSafe("form.avatarInvalidFile", "รองรับเฉพาะไฟล์ .png, .jpg, .jpeg, .webp และขนาดไม่เกิน 5MB")
      )
      return
    }
    revokeAvatarPreview()
    const objectUrl = URL.createObjectURL(file)
    previewUrlRef.current = objectUrl
    setAvatarPreviewUrl(objectUrl)
    setPendingAvatarFile(file)
  }

  const handleAvatarInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleAvatarFileSelect(file)
    }
    e.target.value = ""
  }

  const handleClearPendingAvatar = () => {
    revokeAvatarPreview()
    setAvatarPreviewUrl("")
    setPendingAvatarFile(null)
  }

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/)
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase()
    }
    return name.slice(0, 2).toUpperCase() || "U"
  }

  const formSchema = React.useMemo(() => createFormSchema(t), [t])

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: user?.firstName || "",
      lastName: user?.lastName || "",
      newPassword: "",
      confirmNewPassword: "",
      currentPassword: "",
    },
  })

  const newPasswordValue = form.watch("newPassword") || ""
  const confirmPasswordValue = form.watch("confirmNewPassword") || ""

  const isChangingPassword = newPasswordValue.length > 0 || confirmPasswordValue.length > 0

  const hasMinLength = newPasswordValue.trim().length >= 8
  const hasUppercase = /[A-Z]/.test(newPasswordValue)
  const hasLowercase = /[a-z]/.test(newPasswordValue)
  const hasNumber = /[0-9]/.test(newPasswordValue)
  const isMatched = newPasswordValue.length > 0 && newPasswordValue === confirmPasswordValue

  React.useEffect(() => {
    if (open) {
      form.reset({
        firstName: user?.firstName || "",
        lastName: user?.lastName || "",
        newPassword: "",
        confirmNewPassword: "",
        currentPassword: "",
      })
      setShowCurrentPassword(false)
      setShowNewPassword(false)
      setShowConfirmPassword(false)
      revokeAvatarPreview()
      setAvatarPreviewUrl("")
      setPendingAvatarFile(null)
    }
  }, [open, user, form, revokeAvatarPreview])

  async function onSubmit(data: ProfileFormValues) {
    setIsLoading(true)
    try {
      const payload: UpdatePersonalProfileParams = {
        firstname: data.firstName.trim(),
        lastname: data.lastName.trim(),
        password_confirm: data.currentPassword,
        password_new: data.newPassword?.trim() ? data.newPassword.trim() : undefined,
        userId: user?.userId,
      }

      let avatarFormData: FormData | undefined
      if (pendingAvatarFile) {
        avatarFormData = new FormData()
        avatarFormData.append("file", pendingAvatarFile)
      }

      const res = await updatePersonalProfile(payload, avatarFormData)
      if (res.result) {
        toast.success(res.message || t("messages.successUpdate"))
        onOpenChange(false)
        if (res.requireRelogin) {
          toast.info(t("form.reloginWarning"))
          setTimeout(() => {
            window.location.href = "/api/auth/logout"
          }, 1000)
        } else {
          router.refresh()
        }
      } else {
        toast.error(res.message || t("messages.errorSave"))
        if (res.message) {
          if (res.message.includes("รหัสผ่านปัจจุบัน")) {
            form.setError("currentPassword", { message: res.message })
          } else if (
            res.message.toLowerCase().includes("blacklist") ||
            res.message.includes("รหัสผ่านใหม่") ||
            res.message.includes("รหัสผ่านนี้อยู่ในรายการ") ||
            res.message.includes("ไม่ปลอดภัย")
          ) {
            form.setError("newPassword", { message: res.message })
          }
        }
      }
    } catch (error) {
      console.error("Profile update failed:", error)
      toast.error(t("messages.errorGeneric"))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[85vh] p-0 gap-0 overflow-hidden flex flex-col">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/40 shrink-0">
          <DialogTitle>{t("form.profileHeader")}</DialogTitle>
          <DialogDescription className="sr-only">{t("form.profileHeader")}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col flex-1 overflow-hidden"
          >
            <div className="px-6 py-4 space-y-4 overflow-y-auto flex-1 max-h-[calc(85vh-130px)]">
              {/* 0. Profile Avatar Upload */}
              <div className="flex items-center gap-4 rounded-lg border border-border/80 bg-muted/20 p-3 shadow-2xs">
                <Avatar className="h-16 w-16 rounded-full border border-border shrink-0">
                  <AvatarImage
                    src={avatarPreviewUrl || user?.avatar}
                    alt={user?.name || "Profile"}
                    className="object-cover"
                  />
                  <AvatarFallback className="text-base font-semibold">
                    {getInitials(user?.name || user?.userName || "U")}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="text-xs font-medium text-foreground">
                    {tSafe("form.avatar", "รูปโปรไฟล์")}
                  </div>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={handleAvatarInputChange}
                    disabled={isLoading}
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={isLoading}
                      className="h-8 px-3 text-xs cursor-pointer shadow-2xs"
                    >
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      {avatarPreviewUrl ||
                      (user?.avatar && user.avatar !== "/avatars/user-avatar.svg")
                        ? tSafe("form.changeAvatar", "เปลี่ยนรูปโปรไฟล์")
                        : tSafe("form.uploadAvatar", "อัปโหลดรูปโปรไฟล์")}
                    </Button>
                    {pendingAvatarFile && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={handleClearPendingAvatar}
                        disabled={isLoading}
                        className="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {pendingAvatarFile
                      ? pendingAvatarFile.name
                      : tSafe(
                          "form.avatarFormats",
                          "รองรับไฟล์ .png, .jpg, .jpeg, .webp (ขนาดไม่เกิน 5MB)"
                        )}
                  </p>
                </div>
              </div>

              {/* 1. First Name & 2. Last Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t("form.firstName")} <span className="text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t("form.firstName")}
                          {...field}
                          disabled={isLoading}
                          className="h-9 text-sm"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {t("form.lastName")} <span className="text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t("form.lastName")}
                          {...field}
                          disabled={isLoading}
                          className="h-9 text-sm"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* 3. New Password */}
              <FormField
                control={form.control}
                name="newPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5 flex-wrap">
                      <span>{t("form.newPassword")}</span>
                      <span className="text-xs text-muted-foreground font-normal">
                        {t("form.passwordHint")}
                      </span>
                    </FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          type={showNewPassword ? "text" : "password"}
                          placeholder={t("form.passwordPlaceholder")}
                          {...field}
                          disabled={isLoading}
                          className="h-9 pr-10 text-sm"
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-muted-foreground hover:text-foreground cursor-pointer"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        disabled={isLoading}
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* 4. Confirm New Password */}
              <FormField
                control={form.control}
                name="confirmNewPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("form.confirmNewPassword")}</FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          type={showConfirmPassword ? "text" : "password"}
                          placeholder={t("form.confirmNewPassword")}
                          {...field}
                          disabled={isLoading}
                          className="h-9 pr-10 text-sm"
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-muted-foreground hover:text-foreground cursor-pointer"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        disabled={isLoading}
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Password Policy Card (login-update-password.ftl) */}
              <div className="password-policy-card">
                <ul className="policy-list">
                  <li className={cn("policy-item", isChangingPassword && hasMinLength && "valid")}>
                    <span className="policy-icon">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="rule-label">{t("form.policyMinLength")}</span>
                  </li>
                  <li className={cn("policy-item", isChangingPassword && hasUppercase && "valid")}>
                    <span className="policy-icon">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="rule-label">{t("form.policyUppercase")}</span>
                  </li>
                  <li className={cn("policy-item", isChangingPassword && hasLowercase && "valid")}>
                    <span className="policy-icon">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="rule-label">{t("form.policyLowercase")}</span>
                  </li>
                  <li className={cn("policy-item", isChangingPassword && hasNumber && "valid")}>
                    <span className="policy-icon">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="rule-label">{t("form.policyNumber")}</span>
                  </li>
                  <li className={cn("policy-item", isChangingPassword && isMatched && "valid")}>
                    <span className="policy-icon">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="rule-label">{t("form.policyMatch")}</span>
                  </li>
                </ul>
              </div>

              {/* 5. Current Password */}
              <FormField
                control={form.control}
                name="currentPassword"
                render={({ field }) => (
                  <FormItem className="pt-1">
                    <FormLabel>
                      {t("form.currentPassword")} <span className="text-destructive">*</span>
                    </FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          type={showCurrentPassword ? "text" : "password"}
                          placeholder={t("form.currentPasswordPlaceholder")}
                          {...field}
                          disabled={isLoading}
                          className="h-9 pr-10 text-sm"
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-muted-foreground hover:text-foreground cursor-pointer"
                        onClick={() => setShowCurrentPassword((prev) => !prev)}
                        disabled={isLoading}
                      >
                        {showCurrentPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Footer Buttons */}
            <div className="border-t border-border/40 bg-muted/20 px-6 py-3 flex items-center justify-end gap-2 shrink-0 rounded-b-lg">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={isLoading}
                className="cursor-pointer h-9 px-4 text-xs shadow-2xs"
              >
                {t("form.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isLoading}
                className={cn(
                  "cursor-pointer h-9 px-4 text-xs font-medium shadow-2xs",
                  isLoading && "opacity-50 cursor-not-allowed"
                )}
              >
                {isLoading ? (
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("form.saving")}
                  </span>
                ) : (
                  t("form.save")
                )}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
