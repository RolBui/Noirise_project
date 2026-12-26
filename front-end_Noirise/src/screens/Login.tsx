"use client";

import { type FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "react-toastify";
import {
  ActionButton,
  Field,
  IconButton,
  LoginShell,
  TextInput,
} from "@noirise/ui";
import { useAuth } from "../lib/auth";
import { postLoginDestination } from "../lib/workspaces";

export function Login() {
  const { login, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = searchParams.get("next");

  useEffect(() => {
    if (user) {
      router.replace(postLoginDestination(user, from));
    }
  }, [user, router, from]);

  if (user) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const authenticatedUser = await login(email, password);
      toast.success("Đăng nhập thành công.");
      router.replace(postLoginDestination(authenticatedUser, from));
    } catch (loginError) {
      const message =
        loginError instanceof Error
          ? loginError.message
          : "Không thể đăng nhập.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LoginShell
      title="Đăng nhập"
      description="Đăng nhập bằng tài khoản đã được cấp, hoặc gửi yêu cầu đăng ký quản trị."
      separatorLabel="hoặc đăng nhập bằng tài khoản được cấp"
      cover={
        <Image
          src="/image/bia1.webp"
          alt=""
          width={1280}
          height={956}
          priority
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="kf-login-cover-image"
        />
      }
      topAction={
        <ActionButton
          type="button"
          variant="primary"
          className="kf-login-google"
          aria-label="Đăng ký quản trị bằng Google"
        >
          <Image
            src="/image/gg.png"
            alt=""
            width={34}
            height={34}
            className="kf-login-google-mark"
          />
          <span>Đăng ký quản trị bằng Google</span>
        </ActionButton>
      }
    >
      <form onSubmit={handleSubmit} className="kf-login-form">
        <Field label="Tài khoản đăng nhập" className="kf-login-field">
          <TextInput
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            autoComplete="username"
            placeholder="Nhập tài khoản hoặc email"
            className="kf-login-input"
          />
        </Field>

        <Field label="Mật khẩu" className="kf-login-field">
          <div className="kf-login-password-wrap">
            <TextInput
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu của bạn"
              className="kf-login-input"
            />
            <IconButton
              type="button"
              label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              variant="ghost"
              className="kf-login-password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </IconButton>
          </div>
        </Field>

        {error ? (
          <p className="kf-login-error" role="alert">
            {error}
          </p>
        ) : null}

        <ActionButton
          type="submit"
          variant="primary"
          disabled={isSubmitting || !email || !password}
          className="kf-login-submit"
        >
          {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
        </ActionButton>
      </form>
    </LoginShell>
  );
}
