"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { authClient } from "@/lib/auth-client";
import {
  AlertCircle,
  CheckCircle2,
  CloudCheck,
  Heart,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  User,
} from "lucide-react";

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: {
    name: string;
    email: string;
    username?: string | null;
    displayUsername?: string | null;
  };
  favoriteCount: number;
}

export function AccountDialog({
  open,
  onOpenChange,
  user,
  favoriteCount,
}: AccountDialogProps) {
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const displayName = user.displayUsername || user.username || user.name;

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!currentPassword) {
      setErrorMsg("请输入当前密码。");
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg("新密码至少需要 8 位字符。");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg("两次输入的新密码不一致。");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });
      if (res.error) {
        const msg = (res.error.message || "").toLowerCase();
        setErrorMsg(
          msg.includes("invalid password")
            ? "当前密码不正确，请核对后重试。"
            : res.error.message || "修改密码失败。"
        );
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setSuccessMsg("登录密码已更新。");
      setShowChangePwd(false);
    } catch {
      setErrorMsg("请求失败，请稍后重试。");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      onOpenChange(false);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-card border-border/80">
        <DialogHeader>
          <DialogTitle className="font-guofeng text-lg text-amber-100 flex items-center gap-2">
            个人账号中心
            <Badge className="bg-teal-500/15 text-teal-300 border-teal-500/30 text-[10px]">
              <CloudCheck className="size-3 mr-1" />
              云端已连接
            </Badge>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            管理您的登录凭据与多端云同步收藏列表。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm mt-1">
          <div className="rounded-lg border border-border/70 bg-muted/25 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <User className="size-3.5" />
                用户名称
              </span>
              <span className="font-medium text-foreground">@{displayName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Mail className="size-3.5" />
                找回邮箱
              </span>
              <span className="font-mono text-foreground/90 truncate max-w-[220px]">
                {user.email}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Heart className="size-3.5 text-rose-400" />
                云端收藏数
              </span>
              <span className="font-mono text-rose-300 font-medium">
                {favoriteCount} 首
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-xs text-teal-200 flex items-start gap-2">
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {showChangePwd ? (
            <form
              onSubmit={handleChangePassword}
              className="rounded-lg border border-border/70 p-3 space-y-2.5 bg-background/40"
            >
              <div className="text-xs font-medium text-foreground/90">
                修改登录密码
              </div>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="当前密码"
                autoComplete="current-password"
                disabled={submitting}
              />
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="新密码（至少 8 位）"
                autoComplete="new-password"
                disabled={submitting}
              />
              <Input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="确认新密码"
                autoComplete="new-password"
                disabled={submitting}
              />
              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowChangePwd(false);
                    setErrorMsg(null);
                  }}
                >
                  取消
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  className="bg-amber-500 text-zinc-950 hover:bg-amber-400"
                >
                  {submitting && <Loader2 className="size-3.5 mr-1 animate-spin" />}
                  保存新密码
                </Button>
              </div>
            </form>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setShowChangePwd(true);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="w-full justify-start"
            >
              <KeyRound className="size-3.5 mr-2" />
              修改登录密码
            </Button>
          )}

          <Separator />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={signingOut}
            onClick={handleSignOut}
            className="w-full text-rose-300 hover:text-rose-200 hover:bg-rose-500/10"
          >
            {signingOut ? (
              <Loader2 className="size-3.5 mr-2 animate-spin" />
            ) : (
              <LogOut className="size-3.5 mr-2" />
            )}
            退出登录
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
