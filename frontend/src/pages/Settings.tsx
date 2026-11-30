// /settings — reading language, app language, speech rate, server status, delete data (Agent 4).
import { Link, useNavigate } from "react-router-dom";
import { DeleteAllData, ServerStatusPanel } from "@/components/dashboard/ServerStatus";
import { LangToggle } from "@/components/LangToggle";
import { ReadingLangSwitch } from "@/components/ReadingLang";
import { useScreenMeta } from "@/components/shell/screenMeta";
import { Avatar } from "@/components/avatars/Avatar";
import { BrowserAICard } from "@/components/BrowserAICard";
import { ListenButton, PageContainer, PageHeader } from "@/components/page";
import { NoVoiceNote, Pill } from "@/components/ui";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { useApp } from "@/state/context";
import { Icon } from "@/components/Icon";

export default function Settings() {
  const { t } = useI18n();
  const { prefs, updatePrefs, demo, exitDemo, say, mode, child, children, user, logout } = useApp();
  const navigate = useNavigate();
  const spoken = t("settingsSpeak");
  useScreenMeta({ title: t("settings"), speak: spoken });
  useSpeakOnEnter(spoken);

  return (
    <PageContainer data-testid="settings-page">
      <PageHeader title={t("settings")} subtitle={t("web_settings_sub")} actions={<ListenButton text={spoken} />} />
      <NoVoiceNote text={spoken} />
      <div className="grid items-start gap-5 lg:grid-cols-12 lg:gap-6">
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">

      {child && (
        <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6">
          <h2 className="font-heading text-xl font-semibold">
            <Icon name="book" /> {t("readingLanguage")} <span className="font-normal text-muted">· {child.name}</span>
          </h2>
          <ReadingLangSwitch className="bg-soft!" />
          <p className="text-sm text-muted">{t("readingLangHint")}</p>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6">
        <h2 className="font-heading text-xl font-semibold"><Icon name="language" /> {t("language")}</h2>
        <LangToggle />
      </section>

      <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6">
        <label htmlFor="rate" className="font-heading text-xl font-semibold">
          <Icon name="speaker" /> {t("speechRate")} <span className="text-muted">({prefs.rate.toFixed(1)}×)</span>
        </label>
        <div className="flex items-center gap-3">
          <span aria-hidden="true"><Icon name="slow" /></span>
          <input
            id="rate"
            type="range"
            min={0.6}
            max={1.2}
            step={0.1}
            value={prefs.rate}
            onChange={(e) => updatePrefs({ rate: Number(e.target.value) })}
            className="h-16 flex-1 accent-[#F59E0B]"
            aria-valuetext={`${prefs.rate.toFixed(1)}`}
          />
          <span aria-hidden="true"><Icon name="fast" /></span>
        </div>
        <Pill tone="soft" onClick={() => void say(t("testVoiceText"))} icon={<span aria-hidden="true"><Icon name="speaker" /></span>}>
          {t("testVoice")}
        </Pill>
      </section>

      {user && (
        <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6" data-testid="settings-account">
          <h2 className="font-heading text-xl font-semibold"><Icon name="user" /> {t("acc_section")}</h2>
          <p className="font-heading text-lg">{t("acc_signed_in_as", { name: user.name, login: user.login })}</p>
          <Pill
            tone="soft"
            className="self-start"
            icon={<span aria-hidden="true"><Icon name="logout" /></span>}
            onClick={async () => {
              await logout();
              void say(t("acc_logout_speak"));
              navigate("/login", { replace: true });
            }}
            data-testid="logout"
          >
            {t("acc_logout")}
          </Pill>
        </section>
      )}

      {children && children.length > 0 && (
        <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6" data-testid="settings-children">
          <h2 className="font-heading text-xl font-semibold"><Icon name="users" /> {t("web_settings_children")}</h2>
          <ul className="flex flex-wrap gap-3">
            {children.map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-full bg-soft py-1 pl-1 pr-4">
                <Avatar id={c.avatar} size={40} />
                <span className="font-heading text-lg font-semibold">{c.name}</span>
              </li>
            ))}
          </ul>
          <Link
            to="/children"
            className="inline-flex min-h-12 items-center gap-2 self-start rounded-full bg-primary px-6 font-heading text-lg font-semibold text-on-primary shadow-card hover:bg-primary-hover"
          >
            <span aria-hidden="true"><Icon name="settings" /></span> {t("web_manage_children")}
          </Link>
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-card bg-card p-5 shadow-card md:p-6">
        <DeleteAllData onDeleted={() => navigate("/start", { replace: true })} />
        <p className="text-sm text-muted">
          <Icon name="lock" /> {t("privacyNote")} {mode === "browser" && `· 💻 ${t("savedOnPhone")}`}
        </p>
      </section>

      {demo && (
        <Pill
          tone="periwinkle"
          onClick={() => {
            exitDemo();
            navigate("/start", { replace: true });
          }}
        >
          <Icon name="demo" /> {t("exitDemo")}
        </Pill>
      )}

      <Link to="/" data-testid="about-link" className="flex min-h-16 items-center justify-center font-heading text-lg text-muted underline">
        <Icon name="info" /> {t("web_nav_about")}
      </Link>
      </div>
      <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24 lg:col-span-5">
        <ServerStatusPanel />
        <BrowserAICard />
      </div>
      </div>
    </PageContainer>
  );
}
