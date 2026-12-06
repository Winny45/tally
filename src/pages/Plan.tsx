import { useNavigate, useParams } from 'react-router-dom'
import { Chips, Page } from '../components/ui'
import { BillsSection } from './Bills'
import { ForecastSection } from './Forecast'
import { BudgetsSection, GoalsSection } from './Savings'

type Section = 'budgets' | 'bills' | 'goals' | 'forecast'
const SECTIONS: [Section, string][] = [['budgets', 'Budgets'], ['bills', 'Bills'], ['goals', 'Goals'], ['forecast', 'Forecast']]
const SUBTITLE: Record<Section, string> = {
  budgets: 'Limits for day-to-day spending, and ideas to save.',
  bills: 'What goes out regularly, and when.',
  goals: 'What you are saving for.',
  forecast: 'Where you are heading if things carry on like this.',
}

export default function Plan() {
  const { section } = useParams()
  const navigate = useNavigate()
  const current: Section = SECTIONS.some(([s]) => s === section) ? (section as Section) : 'budgets'
  return (
    <Page title="Plan" subtitle={SUBTITLE[current]}>
      <Chips<Section> label="Plan section" value={current} onChange={s => navigate(`/plan/${s}`, { replace: true })} options={SECTIONS} />
      {current === 'budgets' && <BudgetsSection />}
      {current === 'bills' && <BillsSection />}
      {current === 'goals' && <GoalsSection />}
      {current === 'forecast' && <ForecastSection />}
    </Page>
  )
}
