import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { initAudioOnFirstGesture } from '@/lib/soundEngine';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import MainMenu from '@/pages/MainMenu';
import ScenarioSelect from '@/pages/ScenarioSelect';
import CountrySelect from '@/pages/CountrySelect';
import Game from '@/pages/Game';
import MultiplayerHome from '@/pages/MultiplayerHome';
import CreateRoom from '@/pages/CreateRoom';
import JoinRoom from '@/pages/JoinRoom';
import Lobby from '@/pages/Lobby';
import MultiplayerGame from '@/pages/MultiplayerGame';
import { LanguageProvider } from '@/lib/i18n';
import { GraphicsProvider } from '@/lib/graphicsSettings';
const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={MainMenu} />
      <Route path="/senaryo" component={ScenarioSelect} />
      <Route path="/ulke-sec/:scenarioId" component={CountrySelect} />
      <Route path="/oyun" component={Game} />
      <Route path="/coklu" component={MultiplayerHome} />
      <Route path="/coklu/oda-kur" component={CreateRoom} />
      <Route path="/coklu/odaya-katil" component={JoinRoom} />
      <Route path="/coklu/lobi/:roomId" component={Lobby} />
      <Route path="/coklu/oyun/:roomId" component={MultiplayerGame} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => { initAudioOnFirstGesture(); }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <GraphicsProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </GraphicsProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
