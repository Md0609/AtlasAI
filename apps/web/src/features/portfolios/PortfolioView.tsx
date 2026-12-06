import { useState } from 'react';
import type { Portfolio } from '../../api';
import { Button } from '../../components/Button';
import { focusTab, Tabs, type TabItem } from '../../components/Tabs';
import { ThemeToggle } from '../../components/ThemeToggle';
import { Exposure } from '../exposure/Exposure';
import { ImportCsv } from '../import/ImportCsv';
import { Performance } from '../performance/Performance';
import { Positions } from '../positions/Positions';
import { Summary } from '../summary';

type Tab = 'summary' | 'positions' | 'exposure' | 'performance' | 'import';

// Labels unchanged from before AT-8; only the semantics and keyboard model change.
const TABS: ReadonlyArray<TabItem<Tab>> = (['summary', 'positions', 'exposure', 'performance', 'import'] as Tab[]).map(
  (key) => ({ key, label: key }),
);

export function PortfolioView({ portfolio, onBack }: { portfolio: Portfolio; onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('summary');
  const idPrefix = `portfolio-${portfolio.id}`;
  // After an import the button that triggered it disappears; keep keyboard focus on the Summary tab
  // instead of letting it fall back to <body>.
  const backToSummary = () => {
    setTab('summary');
    focusTab(idPrefix, 'summary');
  };
  return (
    <div className="shell">
      <header>
        <Button variant="link" onClick={onBack}>← Portfolios</Button>
        <h1>{portfolio.name} <span className="muted">{portfolio.base_currency}</span></h1>
        <ThemeToggle />
      </header>
      <Tabs label="Portfolio views" idPrefix={idPrefix} tabs={TABS} selected={tab} onSelect={setTab}>
        {tab === 'summary' && <Summary key={portfolio.id} portfolio={portfolio} />}
        {tab === 'positions' && <Positions portfolio={portfolio} />}
        {tab === 'exposure' && <Exposure portfolio={portfolio} />}
        {tab === 'performance' && <Performance portfolio={portfolio} />}
        {tab === 'import' && <ImportCsv portfolio={portfolio} onDone={backToSummary} />}
      </Tabs>
    </div>
  );
}
