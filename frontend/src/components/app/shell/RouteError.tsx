import { useNavigate } from "@/lib/router";
import { Owl } from "@/components/decor";
import { NoVoiceNote, Pill } from "@/components/ui";
import { ListenButton } from "@/components/page";
import { useSpeakOnEnter } from "@/hooks/useSpeakOnEnter";
import { useI18n } from "@/i18n";
import { Icon } from "@/components/Icon";

/** Friendly full-screen owl with one big "घर जाएँ" button. Used by the 404 page and error boundaries. */
export function OwlHomeScreen({ title, speak, testId }: { title: string; speak: string; testId: string }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  useSpeakOnEnter(speak);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center" data-testid={testId}>
      <Owl mood="thinking" size={170} />
      <h1 className="font-heading text-3xl font-bold" tabIndex={-1}>
        {title}
      </h1>
      <NoVoiceNote text={speak} />
      <div className="flex w-full items-center gap-3">
        <ListenButton text={speak} />
        <Pill className="min-h-20 flex-1 text-2xl" onClick={() => navigate("/home", { replace: true })} icon={<span aria-hidden="true"><Icon name="home" /></span>}>
          {t("nav_go_home")}
        </Pill>
      </div>
    </div>
  );
}

/** Error boundary screen (app/(app)/error.tsx): a render error never blanks the app. */
export function RouteError({ error }: { error?: unknown }) {
  const { t } = useI18n();
  if (process.env.NODE_ENV === "development" && error) console.error(error);
  return (
    <div className="mx-auto flex min-h-[60dvh] w-full max-w-md flex-col px-4">
      <OwlHomeScreen title={t("nav_error_title")} speak={t("nav_error_speak")} testId="route-error" />
    </div>
  );
}
