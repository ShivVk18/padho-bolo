// Register / log-in form (v4 parent accounts). Big labelled fields, spoken instructions and errors.
import { useId, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Owl } from "@/components/decor";
import { Card, ListenButton, PageContainer } from "@/components/page";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { NoVoiceNote, Pill } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { api, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

const field =
  "min-h-14 w-full rounded-2xl border-2 border-soft bg-cream px-4 font-heading text-xl outline-none transition focus-visible:border-periwinkle";

function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-heading text-lg font-semibold">
        {label}
      </label>
      <input id={id} className={field} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function AuthForm({ mode }: { mode: "register" | "login" }) {
  const { t, lang } = useI18n();
  const { say, connection } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuth((s) => s.setAuth);
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const register = mode === "register";
  const next = (location.state as { next?: string } | null)?.next;

  const speak = register ? t("acc_register_speak") : t("acc_login_speak");
  useScreenMeta({ title: register ? t("acc_register_title") : t("acc_login_title"), speak });
  useSpeakOnEnter(speak);
  const offline = connection === "offline";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = register ? await api.register({ name, login, password }) : await api.login({ login, password });
      setAuth(res.token, res.user);
      const msg = register ? t("acc_created", { name: res.user.name }) : t("acc_welcome_back", { name: res.user.name });
      void say(res.claimed_children ? `${msg} ${t("acc_claimed", { n: res.claimed_children })}` : msg);
      navigate(next && next.startsWith("/") ? next : "/start", { replace: true });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? (lang === "hi" ? err.message_hi : err.message_en) || err.message
          : t("errorGeneric");
      setError(msg);
      void say(msg);
      setBusy(false);
    }
  };

  return (
    <PageContainer width="narrow" data-testid={register ? "register" : "login"}>
      <Card className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <Owl mood="idle" size={88} />
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-3xl font-bold leading-tight">
              {register ? t("acc_register_title") : t("acc_login_title")}
            </h1>
            <p className="text-muted">{register ? t("acc_register_sub") : t("acc_login_sub")}</p>
          </div>
          <ListenButton text={speak} variant="icon" />
        </div>
        <NoVoiceNote text={speak} />

        {offline && (
          <div role="note" className="flex flex-col gap-3 rounded-2xl bg-band-yellow p-4">
            <p className="font-heading text-lg"><Icon name="offline" /> {t("acc_offline")}</p>
            <Pill tone="soft" onClick={() => navigate("/welcome")}>
              {t("acc_offline_local")}
            </Pill>
          </div>
        )}

        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
          {register && (
            <Field
              label={t("acc_name")}
              placeholder={t("acc_name_ph")}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={60}
            />
          )}
          <Field
            label={t("acc_login_field")}
            placeholder={t("acc_login_ph")}
            autoComplete="username"
            inputMode="email"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            required
          />
          <div className="relative">
            <Field
              label={t("acc_password")}
              hint={register ? t("acc_password_hint") : undefined}
              placeholder={t("acc_password_ph")}
              type={show ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={register ? 8 : 1}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-pressed={show}
              className="absolute right-2 top-[2.6rem] min-h-10 rounded-xl px-3 font-heading text-base text-[#92400E] hover:bg-soft"
            >
              {show ? `🙈 ${t("acc_hide")}` : `👁 ${t("acc_show")}`}
            </button>
          </div>

          {error && (
            <p role="alert" className="rounded-2xl bg-band-red px-4 py-3 font-heading text-lg" data-testid="auth-error">
              {error}
            </p>
          )}

          <Pill
            type="submit"
            disabled={busy || offline || !login.trim() || !password || (register && (!name.trim() || password.length < 8))}
            icon={<span aria-hidden="true">{register ? "✨" : "🔑"}</span>}
          >
            {busy ? (register ? t("acc_creating") : t("acc_signing")) : register ? t("acc_create") : t("acc_signin")}
          </Pill>
        </form>

        <p className="text-center font-heading text-lg">
          {register ? t("acc_have_account") : t("acc_no_account")}{" "}
          <Link to={register ? "/login" : "/register"} state={location.state} className="font-semibold text-[#92400E] underline underline-offset-4">
            {register ? t("acc_go_login") : t("acc_go_register")}
          </Link>
        </p>
        <p className="text-center text-sm text-muted"><Icon name="lock" /> {t("acc_privacy")}</p>
        <Link to="/home?demo=1" className="text-center text-base text-muted underline underline-offset-4">
          <Icon name="demo" /> {t("acc_demo")}
        </Link>
      </Card>
    </PageContainer>
  );
}
