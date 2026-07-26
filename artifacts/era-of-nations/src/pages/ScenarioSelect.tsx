import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

export default function ScenarioSelect() {
  const [, navigate] = useLocation();
  const { t } = useLanguage();

  const SCENARIOS = [
    { id: "modern-world", name: t.scenario.modernWorld, description: t.scenario.modernWorldDesc },
  ];

  return (
    <div className="min-h-screen w-full bg-background flex flex-col items-center px-4 py-10 gap-8">
      <div className="w-full max-w-3xl flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/")} data-testid="button-back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-serif text-primary tracking-wide">{t.scenario.title}</h1>
      </div>

      <div className="w-full max-w-3xl grid gap-4">
        {SCENARIOS.map((s) => (
          <Card key={s.id} className="p-6 flex items-center justify-between border-border">
            <div>
              <h2 className="text-lg font-serif text-foreground">{s.name}</h2>
              <p className="text-sm text-muted-foreground mt-1">{s.description}</p>
            </div>
            <Button
              onClick={() => navigate(`/ulke-sec/${s.id}`)}
              data-testid={`button-play-${s.id}`}
            >
              {t.scenario.play}
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
