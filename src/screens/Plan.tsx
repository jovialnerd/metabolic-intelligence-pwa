import { DayPlanCard } from './DayPlan';
import { FuelCards, NewToStack } from './Fuel';
import { PlanHead } from './PlanHead';
import { TestSlot } from './Pairs';
import { lazyPart } from '../app/lazy';
import { hasLifestyle } from '../lifestyle/has';

// The daily layer (board 152, staging builds): the timed rules load with the Playbook's engine.
const DayTimed = lazyPart(() => import('./DayTimed').then((m) => m.DayTimed));

/** Plan › Day: the day plan that was Today › Plan before 1.10.0-alpha.30; fuel by the day's work since alpha.38. */
export function Plan() {
  return (
    <main class="screen">
      <PlanHead current="day" />
      <TestSlot />
      {hasLifestyle() && <DayTimed />}
      <FuelCards />
      <DayPlanCard />
      <NewToStack />
    </main>
  );
}
