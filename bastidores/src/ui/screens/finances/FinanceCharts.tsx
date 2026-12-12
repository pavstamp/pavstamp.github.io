import { Group } from "@visx/group";
import { scaleBand, scaleLinear } from "@visx/scale";
import { Bar, LinePath } from "@visx/shape";
import { useTranslation } from "react-i18next";
import type { Cents } from "../../../engine";
import { formatMoney } from "../../format";
import styles from "./FinancesScreen.module.css";

const W = 520;
const H = 200;
const M = { top: 12, right: 8, bottom: 24, left: 64 };
const IW = W - M.left - M.right;
const IH = H - M.top - M.bottom;

/** Teto "redondo" para o eixo: 1, 2 ou 5 × 10ⁿ. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function monthLabel(key: number, months: readonly string[]): string {
  return months[(key % 100) - 1] ?? "";
}

/** Receitas e despesas realizadas por mês (últimos 12). */
export function MonthlyBars({
  months,
}: {
  months: readonly { month: number; income: Cents; expense: Cents }[];
}) {
  const { t, i18n } = useTranslation();
  const names = t("format.monthsShort", {
    returnObjects: true,
  }) as unknown as string[];
  const max = niceMax(
    Math.max(...months.map((m) => Math.max(m.income, m.expense)), 0),
  );
  const x = scaleBand({
    domain: months.map((m) => m.month),
    range: [0, IW],
    padding: 0.3,
  });
  const y = scaleLinear({ domain: [0, max], range: [IH, 0] });
  const band = x.bandwidth();
  const half = band / 2;
  const ticks = [0, max / 2, max];
  const totalIn = months.reduce((a, m) => a + m.income, 0);
  const totalOut = months.reduce((a, m) => a + m.expense, 0);
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={t("finance.chart.barsLabel", {
        income: money(totalIn),
        expense: money(totalOut),
      })}
    >
      <Group left={M.left} top={M.top}>
        {ticks.map((v) => (
          <g key={v}>
            <line className={styles.grid} x1={0} x2={IW} y1={y(v)} y2={y(v)} />
            <text
              className={styles.tick}
              x={-8}
              y={y(v)}
              dy="0.32em"
              textAnchor="end"
            >
              {money(v)}
            </text>
          </g>
        ))}
        {months.map((m) => {
          const x0 = x(m.month) ?? 0;
          return (
            <g key={m.month}>
              <Bar
                className={styles.barIncome ?? ""}
                x={x0}
                y={y(m.income)}
                width={half - 1}
                height={IH - y(m.income)}
                rx={1}
              />
              <Bar
                className={styles.barExpense ?? ""}
                x={x0 + half + 1}
                y={y(m.expense)}
                width={half - 1}
                height={IH - y(m.expense)}
                rx={1}
              />
              <text
                className={styles.tick}
                x={x0 + half}
                y={IH + 16}
                textAnchor="middle"
              >
                {monthLabel(m.month, names)}
              </text>
            </g>
          );
        })}
      </Group>
    </svg>
  );
}

/** Saldo previsto no fim de cada mês (próximos 12), com a linha do zero. */
export function ProjectionLine({
  projection,
}: {
  projection: readonly { month: number; balance: Cents }[];
}) {
  const { t, i18n } = useTranslation();
  const names = t("format.monthsShort", {
    returnObjects: true,
  }) as unknown as string[];
  const values = projection.map((p) => p.balance as number);
  const hi = niceMax(Math.max(...values, 0));
  const lo = -niceMax(Math.max(...values.map((v) => -v), 0));
  const domainLo = Math.min(...values) < 0 ? lo : 0;
  const x = scaleBand({
    domain: projection.map((p) => p.month),
    range: [0, IW],
    padding: 0.3,
  });
  const y = scaleLinear({ domain: [domainLo, hi], range: [IH, 0] });
  const cx = (m: number) => (x(m) ?? 0) + x.bandwidth() / 2;
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const ticks = domainLo < 0 ? [domainLo, 0, hi] : [0, hi / 2, hi];
  const last = projection[projection.length - 1];
  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={
        last
          ? t("finance.chart.lineLabel", {
              amount: money(last.balance),
              month: monthLabel(last.month, names),
            })
          : undefined
      }
    >
      <Group left={M.left} top={M.top}>
        {ticks.map((v) => (
          <g key={v}>
            <line
              className={v === 0 ? styles.zero : styles.grid}
              x1={0}
              x2={IW}
              y1={y(v)}
              y2={y(v)}
            />
            <text
              className={styles.tick}
              x={-8}
              y={y(v)}
              dy="0.32em"
              textAnchor="end"
            >
              {money(v)}
            </text>
          </g>
        ))}
        <LinePath
          className={styles.line ?? ""}
          data={[...projection]}
          x={(p) => cx(p.month)}
          y={(p) => y(p.balance)}
        />
        {projection.map((p) => (
          <g key={p.month}>
            <circle
              className={p.balance < 0 ? styles.dotNeg : styles.dot}
              cx={cx(p.month)}
              cy={y(p.balance)}
              r={3}
            />
            <text
              className={styles.tick}
              x={cx(p.month)}
              y={IH + 16}
              textAnchor="middle"
            >
              {monthLabel(p.month, names)}
            </text>
          </g>
        ))}
      </Group>
    </svg>
  );
}
