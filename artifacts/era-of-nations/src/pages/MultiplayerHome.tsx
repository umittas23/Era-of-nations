import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

export default function MultiplayerHome() {
  const [, navigate] = useLocation();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen w-full bg-background flex flex-col items-center justify-center gap-8 px-4">
      <div className="absolute top-6 left-6">
        <Button variant="ghost" size="icon" onClick={() => navigate("/")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
      </div>

      <h1 className="text-3xl font-serif text-primary tracking-wide">{t.mp.title}</h1>

      <div className="flex flex-col gap-4 w-64">
        <Button size="lg" onClick={() => navigate("/coklu/oda-kur")} data-testid="button-create-room">
          {t.mp.createRoom}
        </Button>
        <Button size="lg" variant="secondary" onClick={() => navigate("/coklu/odaya-katil")} data-testid="button-join-room">
          {t.mp.joinRoom}
        </Button>
      </div>
    </div>
  );
}
