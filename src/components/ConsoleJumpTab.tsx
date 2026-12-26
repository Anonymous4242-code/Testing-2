import { useMemo } from 'react';
import type { Gym, Modifiers, Stats } from '../lib/gym';
import { STAT_KEYS, STAT_LABELS, formatNum } from '../lib/gym';
import { computeJump, type JumpSettings } from '../lib/happyJump';

interface Props {
  stats: Stats;
  buildRatios: Record<string, number>;
  gyms: Gym[];
  mods: Modifiers;
  jump: JumpSettings;
}

export function ConsoleJumpTab({ stats, buildRatios, gyms, mods, jump }: Props) {
  const result = useMemo(() => computeJump(jump, stats, buildRatios as any, gyms, mods), [jump, stats, buildRatios, gyms, mods]);

  const lines: string[] = [];
  lines.push('=== HAPPY JUMP CONSOLE ===');
  lines.push(`Type: ${jump.type}`);
  lines.push(`Current happy: ${jump.currentHappy}  Soft cap: ${jump.softCap}`);
  lines.push(`Base happy: ${result.baseHappy}`);
  lines.push(`Candy: ${jump.candyCount} x ${jump.candyHappy} = ${jump.candyCount * jump.candyHappy}`);
  lines.push(`eDVDs: ${result.edvdCount} x ${result.edvdHappy} = ${result.edvdCount * result.edvdHappy}`);
  lines.push(`Happy after items: ${result.happyAfterItems}`);
  lines.push(`Ecstasy: ${jump.ecstasy ? 'yes (x2)' : 'no'} -> ${result.happyAfterXTC}`);
  lines.push(`Energy: bar ${jump.donator ? 150 : 100} + xanax ${jump.xanax}*250 + refill ${jump.refill ? 150 : 0} = ${result.energy}`);
  lines.push(`Cost: $${result.cost.toLocaleString()}`);
  lines.push(`Threshold: ${result.threshold}`);
  lines.push('');
  lines.push('--- Jump plan ---');
  for (const k of STAT_KEYS) {
    lines.push(`${STAT_LABELS[k]}: energy ${result.jumpPlan.byStat[k]}, trains ${result.jumpPlan.trainsByStat[k]}, gain ${result.jumpPlan.estimatedGain[k].toFixed(0)}`);
  }
  lines.push(`Total gain: ${result.totalGainJump.toFixed(0)}`);
  lines.push(`Same energy normal happy gain: ${result.totalGainSame.toFixed(0)}`);
  lines.push(`Additional gain: ${result.additionalGain.toFixed(0)}`);
  lines.push(`36h no-jump gain: ${result.totalGainStack.toFixed(0)}`);
  lines.push('');
  lines.push('--- Where to put your jump ---');
  for (const k of STAT_KEYS) {
    lines.push(`${STAT_LABELS[k]}: energy ${result.wherePlan.byStat[k]}, trains ${result.wherePlan.trainsByStat[k]}, gain ${result.wherePlan.estimatedGain[k].toFixed(0)}`);
    lines.push(`  ${result.reasons[k]}`);
  }
  lines.push('');
  lines.push('--- Build ratios ---');
  for (const k of STAT_KEYS) lines.push(`${STAT_LABELS[k]}: ${((buildRatios[k] || 0) * 100).toFixed(2)}%`);

  return (
    <div className="page gym-page">
      <section className="card gym-section">
        <div className="card-head">
          <div><span className="eyebrow">Console jump</span><h2>Calculation log</h2></div>
        </div>
        <pre className="gym-console">{lines.join('\n')}</pre>
      </section>
    </div>
  );
}
