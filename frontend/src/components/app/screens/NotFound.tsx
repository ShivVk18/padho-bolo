import { OwlHomeScreen } from "@/components/app/shell/RouteError";
import { useScreenMeta } from "@/components/app/shell/screenMeta";
import { useI18n } from "@/i18n";

/** Friendly 404: owl + one big spoken "घर जाएँ" → /home. */
export default function NotFound() {
  const { t } = useI18n();
  const speak = t("nav_notfound_speak");
  useScreenMeta({ title: t("nav_title_notfound"), speak });
  return <OwlHomeScreen title={t("nav_notfound_title")} speak={speak} testId="not-found" />;
}
