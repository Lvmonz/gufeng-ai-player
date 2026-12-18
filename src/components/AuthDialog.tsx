"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authClient } from "@/lib/auth-client";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  User,
} from "lucide-react";

type AuthTab = "login" | "register" | "forgot";

interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: AuthTab;
}

const USERNAME_REGEX = /^[\u4e00-\u9fa5a-zA-Z0-9_-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function translateAuthError(
  err: { code?: string; message?: string } | null | undefined,
  fallback: string
): string {
  const code = err?.code || "";
  const msg = (err?.message || "").toLowerCase();

  if (
    code === "INVALID_USERNAME_OR_PASSWORD" ||
    code === "INVALID_EMAIL_OR_PASSWORD" ||
    msg.includes("invalid username or password") ||
    msg.includes("invalid email or password")
  ) {
    return "用户名/邮箱或密码不正确，请核对后重试。";
  }
  if (
    code === "USERNAME_IS_ALREADY_TAKEN" ||
    msg.includes("username is already taken")
  ) {
    return "该用户名称已被使用，请更换其他名称。";
  }
  if (
    code === "USER_ALREADY_EXISTS" ||
    code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
    msg.includes("already exists")
  ) {
    return "该邮箱已注册账号，可直接登录或使用邮箱找回密码。";
  }
  if (code === "INVALID_USERNAME" || msg.includes("invalid username")) {
    return "用户名仅支持汉字、英文字母、数字、下划线或短横线。";
  }
  if (code === "USERNAME_TOO_SHORT") {
    return "用户名至少需要 2 个字符。";
  }
  if (code === "USERNAME_TOO_LONG") {
    return "用户名长度不能超过 24 个字符。";
  }
  if (code === "PASSWORD_TOO_SHORT") {
    return "密码长度至少需要 8 位。";
  }
  if (code === "PASSWORD_TOO_LONG") {
    return "密码长度不能超过 128 位。";
  }
  if (code === "INVALID_EMAIL" || msg.includes("invalid email")) {
    return "请输入有效的电子邮箱地址。";
  }
  if (code === "TOO_MANY_REQUESTS" || msg.includes("too many")) {
    return "操作过于频繁，请稍后再试。";
  }
  return err?.message || fallback;
}

export function AuthDialog({
  open,
  onOpenChange,
  defaultTab = "login",
}: AuthDialogProps) {
  const [tab, setTab] = useState<AuthTab>(defaultTab);

  // Login form state
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPwd, setShowLoginPwd] = useState(false);

  // Register form state
  const [regUsername, setRegUsername] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [showRegPwd, setShowRegPwd] = useState(false);

  // Forgot password form state
  const [forgotEmail, setForgotEmail] = useState("");
  const [mailConfigured, setMailConfigured] = useState<boolean | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevDefaultTab, setPrevDefaultTab] = useState(defaultTab);
  if (open !== prevOpen || defaultTab !== prevDefaultTab) {
    setPrevOpen(open);
    setPrevDefaultTab(defaultTab);
    if (open) {
      setTab(defaultTab);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }

  useEffect(() => {
    if (!open || tab !== "forgot") return;
    let active = true;
    fetch("/api/auth/mail-status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (active && data && typeof data.configured === "boolean") {
          setMailConfigured(data.configured);
        }
      })
      .catch(() => {
        if (active) setMailConfigured(null);
      });
    return () => {
      active = false;
    };
  }, [open, tab]);

  const handleTabChange = (val: string) => {
    setTab(val as AuthTab);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const identifier = loginIdentifier.trim();
    if (!identifier) {
      setErrorMsg("请输入用户名或绑定邮箱。");
      return;
    }
    if (!loginPassword) {
      setErrorMsg("请输入登录密码。");
      return;
    }

    setSubmitting(true);
    try {
      const result = identifier.includes("@")
        ? await authClient.signIn.email({
            email: identifier,
            password: loginPassword,
          })
        : await authClient.signIn.username({
            username: identifier,
            password: loginPassword,
          });

      if (result.error) {
        setErrorMsg(translateAuthError(result.error, "登录失败，请稍后重试。"));
        return;
      }

      setLoginPassword("");
      onOpenChange(false);
    } catch {
      setErrorMsg("网络请求异常，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const uname = regUsername.trim();
    const mail = regEmail.trim();

    if (uname.length < 2 || uname.length > 24) {
      setErrorMsg("用户名称长度需在 2～24 个字符之间。");
      return;
    }
    if (!USERNAME_REGEX.test(uname)) {
      setErrorMsg("用户名称仅支持汉字、英文字母、数字、下划线（_）与短横线（-）。");
      return;
    }
    if (regPassword.length < 8) {
      setErrorMsg("登录密码至少需要 8 位。");
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg("两次输入的密码不一致，请重新确认。");
      return;
    }
    if (!EMAIL_REGEX.test(mail)) {
      setErrorMsg("请填写有效的找回邮箱地址。");
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.signUp.email({
        email: mail,
        password: regPassword,
        name: uname,
        username: uname,
      });

      if (result.error) {
        setErrorMsg(translateAuthError(result.error, "注册失败，请稍后重试。"));
        return;
      }

      setRegPassword("");
      setRegConfirmPassword("");
      onOpenChange(false);
    } catch {
      setErrorMsg("网络请求异常，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const mail = forgotEmail.trim();
    if (!EMAIL_REGEX.test(mail)) {
      setErrorMsg("请输入您注册时填写的电子邮箱。");
      return;
    }

    if (mailConfigured === false) {
      setErrorMsg(
        "当前站点尚未配置邮件发送参数（SMTP_* 或 RESEND_API_KEY），暂时无法发送重置邮件。"
      );
      return;
    }

    setSubmitting(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const result = await authClient.requestPasswordReset({
        email: mail,
        redirectTo,
      });

      if (result.error) {
        setErrorMsg(
          translateAuthError(result.error, "发送重置邮件失败，请稍后重试。")
        );
        return;
      }

      setSuccessMsg(
        "如果该邮箱已在平台注册，密码重置链接已发送至您的邮箱，请在 1 小时内查收（如未收到请检查垃圾邮件箱）。"
      );
    } catch {
      setErrorMsg("发送邮件请求失败，请检查发信服务配置或稍后重试。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-card border-border/80">
        <DialogHeader>
          <DialogTitle className="font-guofeng text-lg text-amber-100">
            清徽雅韵 · 乐友账号
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            登录后可将您的「我的收藏」歌单实时同步至云端，跨设备无缝听歌。
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={handleTabChange} className="mt-1">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="login">账号登录</TabsTrigger>
            <TabsTrigger value="register">注册新账号</TabsTrigger>
            <TabsTrigger value="forgot">找回密码</TabsTrigger>
          </TabsList>

          {errorMsg && (
            <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mt-3 rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-xs text-teal-200 flex items-start gap-2">
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <TabsContent value="login" className="mt-3">
            <form onSubmit={handleLogin} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground block">
                  用户名或绑定邮箱
                </label>
                <div className="relative">
                  <User className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="输入用户名或邮箱"
                    autoComplete="username"
                    className="pl-9"
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-muted-foreground">登录密码</label>
                  <button
                    type="button"
                    onClick={() => handleTabChange("forgot")}
                    className="text-[11px] text-amber-300 hover:text-amber-200"
                  >
                    忘记密码？通过邮箱找回
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type={showLoginPwd ? "text" : "password"}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="输入登录密码"
                    autoComplete="current-password"
                    className="pl-9 pr-9"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showLoginPwd ? "隐藏密码" : "显示密码"}
                  >
                    {showLoginPwd ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-amber-500 text-zinc-950 hover:bg-amber-400 font-medium"
              >
                {submitting && <Loader2 className="size-4 mr-1.5 animate-spin" />}
                立即登录
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="register" className="mt-3">
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground block">
                  用户名称
                </label>
                <div className="relative">
                  <User className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="2～24位中文、字母、数字或下划线"
                    autoComplete="username"
                    className="pl-9"
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground block">
                  登录密码
                </label>
                <div className="relative">
                  <KeyRound className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type={showRegPwd ? "text" : "password"}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="至少 8 位密码"
                    autoComplete="new-password"
                    className="pl-9 pr-9"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label={showRegPwd ? "隐藏密码" : "显示密码"}
                  >
                    {showRegPwd ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground block">
                  确认密码
                </label>
                <div className="relative">
                  <KeyRound className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type={showRegPwd ? "text" : "password"}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="再次输入密码"
                    autoComplete="new-password"
                    className="pl-9"
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground block">
                  找回邮箱{" "}
                  <span className="text-[11px] text-amber-300/80">
                    （用于忘记密码时接收重置邮件）
                  </span>
                </label>
                <div className="relative">
                  <Mail className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="example@qq.com"
                    autoComplete="email"
                    className="pl-9"
                    disabled={submitting}
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-amber-500 text-zinc-950 hover:bg-amber-400 font-medium"
              >
                {submitting && <Loader2 className="size-4 mr-1.5 animate-spin" />}
                创建账号并同步收藏
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="forgot" className="mt-3">
            <form onSubmit={handleForgotPassword} className="space-y-3">
              {mailConfigured === false && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
                  提示：管理员尚未在部署环境中配置发信环境变量（如{" "}
                  <code className="font-mono">SMTP_HOST</code> /{" "}
                  <code className="font-mono">SMTP_USER</code> /{" "}
                  <code className="font-mono">SMTP_PASS</code> 或{" "}
                  <code className="font-mono">RESEND_API_KEY</code>
                  ），配置后即可向注册邮箱自动发送密码重置链接。
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground block">
                  注册时绑定的邮箱地址
                </label>
                <div className="relative">
                  <Mail className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="输入您的绑定邮箱"
                    autoComplete="email"
                    className="pl-9"
                    disabled={submitting}
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={submitting || mailConfigured === false}
                className="w-full bg-amber-500 text-zinc-950 hover:bg-amber-400 font-medium"
              >
                {submitting && <Loader2 className="size-4 mr-1.5 animate-spin" />}
                发送密码重置邮件
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
