"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
} from "lucide-react";

export function ResetPasswordView() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const urlError = searchParams.get("error") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    urlError === "INVALID_TOKEN"
      ? "重置链接无效或已过期，请返回首页重新发起邮箱找回。"
      : null
  );
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!token) {
      setErrorMsg("缺少有效的重置凭证（token），请重新通过邮箱获取重置链接。");
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg("新密码至少需要 8 位字符。");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("两次输入的密码不一致，请核对后重试。");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authClient.resetPassword({
        newPassword,
        token,
      });
      if (res.error) {
        const msg = (res.error.message || "").toLowerCase();
        setErrorMsg(
          msg.includes("invalid") || msg.includes("expired")
            ? "重置链接无效或已过期，请重新发送找回邮件。"
            : res.error.message || "重置密码失败，请稍后重试。"
        );
        return;
      }
      setDone(true);
    } catch {
      setErrorMsg("网络请求异常，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 bg-card/85 border-border/80 space-y-5">
        <div>
          <h1 className="font-guofeng text-xl font-bold text-amber-100">
            清徽雅韵 · 重置密码
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            为您的账号设置新的登录密码，完成后即可返回曲库重新登录。
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300 flex items-start gap-2">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {done ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-3 text-xs text-teal-200 flex items-start gap-2">
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              <span>密码重置成功！您现在可以使用用户名或邮箱配合新密码登录。</span>
            </div>
            <Link
              href="/"
              className="inline-flex items-center justify-center w-full h-9 rounded-md bg-amber-500 text-zinc-950 hover:bg-amber-400 text-sm font-medium transition-colors"
            >
              返回首页并登录
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground block">
                新密码
              </label>
              <div className="relative">
                <KeyRound className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="至少 8 位字符"
                  autoComplete="new-password"
                  className="pl-9"
                  disabled={submitting || !token}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground block">
                确认新密码
              </label>
              <div className="relative">
                <KeyRound className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入新密码"
                  autoComplete="new-password"
                  className="pl-9"
                  disabled={submitting || !token}
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={submitting || !token}
              className="w-full bg-amber-500 text-zinc-950 hover:bg-amber-400 font-medium"
            >
              {submitting && <Loader2 className="size-4 mr-1.5 animate-spin" />}
              确认重置密码
            </Button>

            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground pt-1"
            >
              <ArrowLeft className="size-3.5" />
              返回曲库首页
            </Link>
          </form>
        )}
      </Card>
    </main>
  );
}
