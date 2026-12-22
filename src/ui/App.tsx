import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { PackProvider } from './hooks';
import { Home } from './pages/Home';
import { Progress } from './pages/Progress';
import { Chapter, Quests, QuestPage } from './pages/Quests';
import { Items, ItemPage, ModPage } from './pages/Items';
import { Companion } from './pages/Companion';
import { Settings } from './pages/Settings';

const TABS = [['/', 'Home'], ['/ai', 'AI'], ['/quests', 'Quests'], ['/items', 'Items & Mods'], ['/progress', 'Progress']] as const;

export function App() {
  return (
    <PackProvider>
      <div className="shell">
        <nav className="tabs" aria-label="Main">
          <span className="brand">ATM10 Companion</span>
          {TABS.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>)}
          <NavLink to="/settings" className="wide-only">Settings</NavLink>
        </nav>
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/ai" element={<Companion />} />
            <Route path="/quests" element={<Quests />} />
            <Route path="/quests/chapter/:id" element={<Chapter />} />
            <Route path="/quests/:id" element={<QuestPage />} />
            <Route path="/items" element={<Items />} />
            <Route path="/items/mod/:ns" element={<ModPage />} />
            <Route path="/items/:id" element={<ItemPage />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<p>That page doesn’t exist. <Link to="/">Go home</Link></p>} />
          </Routes>
        </main>
      </div>
    </PackProvider>
  );
}
