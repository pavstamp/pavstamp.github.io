import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  EXPENSE_KINDS,
  INCOME_KINDS,
  type Cents,
  type FinanceOverview,
} from "../../../engine";
import { Button } from "../../components/Button";
import {
  EmptyState,
  Panel,
  Screen,
  ScreenHeader,
  Section,
} from "../../components/Screen";
import { Tabs } from "../../components/Tabs";
import { useEngineQuery } from "../../hooks/useEngineQuery";
import { useGameActions } from "../../hooks/useGameActions";
import { useSession } from "../../stores/session";
import { formatDateMedium, formatDateShort, formatMoney } from "../../format";
import { MonthlyBars, ProjectionLine } from "./FinanceCharts";
import { BudgetForm, LoanForm, PricesForm } from "./FinanceForms";
import styles from "./FinancesScreen.module.css";

const pct = (v: number) => Math.round(v * 100);

/** Finanças (GDD 6): caixa, receitas, despesas, dívidas, orçamento e fair play. */
export function FinancesScreen() {
  const { t } = useTranslation();
  const view = useEngineQuery("financeOverview", {});
  if (view === undefined) return null;
  if (view === null) {
    return (
      <Screen>
        <ScreenHeader
          title={t("nav.items.finances")}
          subtitle={t("finance.subtitleNoClub")}
        />
        <Panel>
          <EmptyState text={t("finance.noClub")} />
        </Panel>
      </Screen>
    );
  }
  return <FinanceBody view={view} />;
}

function FinanceBody({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const money = (v: Cents | number) =>
    formatMoney(v as Cents, t, i18n.language);
  const names = t("format.monthsShort", {
    returnObjects: true,
  }) as unknown as string[];
  const monthName = (key: number) => names[(key % 100) - 1] ?? "";
  const result = view.season.totalIncome - view.season.totalExpense;
  const negative = view.projection.find((p) => p.balance < 0);
  const end = view.projection[view.projection.length - 1];
  const headline = negative
    ? t("finance.chart.negativeFrom", { month: monthName(negative.month) })
    : t("finance.chart.positive", {
        amount: money(end?.balance ?? view.balance),
        month: end ? monthName(end.month) : "",
      });
  const r = view.restrictions;

  return (
    <Screen>
      <ScreenHeader
        title={t("nav.items.finances")}
        subtitle={t("finance.subtitle", { year: view.season.year })}
      />

      {(r.transferBan ||
        r.garnishPct > 0 ||
        view.debt.arrears > 0 ||
        r.overdue.length > 0) && (
        <div className={styles.banners}>
          {r.transferBan && (
            <p className={styles.bannerNeg}>
              {t("finance.banner.ban", {
                reason: t(`finance.ban.${r.transferBan.reason}`),
                date: formatDateShort(r.transferBan.since, t),
              })}
            </p>
          )}
          {view.debt.arrears > 0 && (
            <p className={styles.bannerWarn}>
              {t("finance.banner.arrears", {
                amount: money(view.debt.arrears),
              })}
            </p>
          )}
          {r.garnishPct > 0 && (
            <p className={styles.bannerWarn}>
              {t("finance.banner.garnish", { pct: r.garnishPct })}
            </p>
          )}
          {r.overdue.map((o, i) => (
            <p key={i} className={styles.bannerWarn}>
              {t("finance.banner.overdue", {
                amount: money(o.amount),
                club: o.to.popularName,
                date: formatDateShort(o.since, t),
              })}
            </p>
          ))}
        </div>
      )}

      <dl className={styles.tiles}>
        <div className={styles.tile}>
          <dt>{t("finance.tiles.balance")}</dt>
          <dd className={`num ${view.balance < 0 ? styles.neg : ""}`}>
            {money(view.balance)}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt>{t("finance.tiles.result", { year: view.season.year })}</dt>
          <dd className={`num ${result < 0 ? styles.neg : styles.pos}`}>
            {money(result)}
          </dd>
        </div>
        <div className={styles.tile}>
          <dt>{t("finance.tiles.wageRatio")}</dt>
          <dd className={`num ${view.wages.alert ? styles.warn : ""}`}>
            {t("finance.pct", { value: pct(view.wages.ratio) })}
          </dd>
          <span className={styles.tileHint}>
            {t("finance.tiles.wageRatioHint", {
              wages: money(view.wages.annual),
              revenue: money(view.wages.revenue),
            })}
          </span>
        </div>
        <div className={styles.tile}>
          <dt>{t("finance.tiles.debt")}</dt>
          <dd className="num">{money(view.debt.total)}</dd>
          {view.debt.next && (
            <span className={styles.tileHint}>
              {t(`finance.tiles.next.${view.debt.next.kind}`, {
                amount: money(view.debt.next.amount),
                date: formatDateShort(view.debt.next.date, t),
              })}
            </span>
          )}
        </div>
      </dl>

      <Section id="fin-charts" label={headline}>
        <div className={styles.charts}>
          <Panel>
            <div className={styles.chartBox}>
              <div className={styles.chartHead}>
                <span className={styles.chartTitle}>
                  {t("finance.chart.barsTitle")}
                </span>
                <span className={styles.legend}>
                  <span className={styles.keyIncome} aria-hidden="true" />
                  {t("finance.chart.income")}
                  <span className={styles.keyExpense} aria-hidden="true" />
                  {t("finance.chart.expense")}
                </span>
              </div>
              <MonthlyBars months={view.months} />
            </div>
          </Panel>
          <Panel>
            <div className={styles.chartBox}>
              <div className={styles.chartHead}>
                <span className={styles.chartTitle}>
                  {t("finance.chart.lineTitle")}
                </span>
                <span className={styles.legend}>
                  {t("finance.chart.lineHint")}
                </span>
              </div>
              <ProjectionLine projection={view.projection} />
            </div>
          </Panel>
        </div>
      </Section>

      <div className={styles.columns}>
        <div className={styles.stack}>
          <SeasonTable view={view} />
          <BudgetForm view={view} />
          <PricesForm view={view} />
        </div>
        <div className={styles.stack}>
          <DebtList view={view} />
          <LoanForm view={view} />
          <Advances view={view} />
          <FairPlay view={view} />
        </div>
      </div>
    </Screen>
  );
}

function SeasonTable({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<"income" | "expense">("income");
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const rows =
    tab === "income"
      ? INCOME_KINDS.map((k) => ({
          key: k,
          label: t(`finance.income.${k}`),
          value: view.season.income[k] as number,
        }))
      : EXPENSE_KINDS.map((k) => ({
          key: k,
          label: t(`finance.expense.${k}`),
          value: view.season.expense[k] as number,
        }));
  const total =
    tab === "income" ? view.season.totalIncome : view.season.totalExpense;
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  return (
    <Section
      id="fin-season"
      label={t("finance.season.title", { year: view.season.year })}
    >
      <Tabs
        label={t("finance.season.title", { year: view.season.year })}
        value={tab}
        onChange={setTab}
        items={[
          { id: "income", label: t("finance.season.income") },
          { id: "expense", label: t("finance.season.expense") },
        ]}
      />
      <Panel>
        <div className={styles.scroll}>
          <table
            className={styles.table}
            role="tabpanel"
            aria-labelledby={`tab-${tab}`}
          >
            <thead>
              <tr>
                <th scope="col">{t("finance.season.colKind")}</th>
                <th scope="col" className={styles.end}>
                  {t("finance.season.colValue")}
                </th>
                <th scope="col" className={styles.end}>
                  {t("finance.season.colShare")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <tr
                  key={row.key}
                  className={row.value === 0 ? styles.dim : undefined}
                >
                  <th scope="row">{row.label}</th>
                  <td className={`${styles.end} num`}>
                    {row.value ? money(row.value) : t("common.none")}
                  </td>
                  <td className={`${styles.end} num`}>
                    {total > 0 && row.value
                      ? t("finance.pct", {
                          value: Math.round((row.value / total) * 100),
                        })
                      : t("common.none")}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{t("finance.season.total")}</th>
                <td className={`${styles.end} num`}>{money(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Panel>
    </Section>
  );
}

function DebtList({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const empty =
    view.loans.length === 0 &&
    view.restrictions.overdue.length === 0 &&
    view.debt.arrears === 0;
  return (
    <Section
      id="fin-debt"
      label={t("finance.debt.title")}
      aside={money(view.debt.total)}
    >
      <Panel>
        {empty ? (
          <EmptyState text={t("finance.debt.empty")} />
        ) : (
          <ul className={styles.list}>
            {view.debt.arrears > 0 && (
              <li className={styles.item}>
                <div className={styles.itemHead}>
                  <span>{t("finance.debt.arrears")}</span>
                  <span className={`num ${styles.warn}`}>
                    {money(view.debt.arrears)}
                  </span>
                </div>
                <span className={styles.warnMeta}>
                  {t("finance.debt.arrearsHint")}
                </span>
              </li>
            )}
            {view.restrictions.overdue.map((o, i) => (
              <li key={`o${i}`} className={styles.item}>
                <div className={styles.itemHead}>
                  <span>
                    {t("finance.debt.overdue", { club: o.to.popularName })}
                  </span>
                  <span className={`num ${styles.warn}`}>
                    {money(o.amount)}
                  </span>
                </div>
                <span className={styles.warnMeta}>
                  {t("finance.debt.overdueHint", {
                    date: formatDateShort(o.since, t),
                  })}
                </span>
              </li>
            ))}
            {view.loans.map((l) => (
              <li key={l.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <span>{t(`finance.debt.kind.${l.kind}`)}</span>
                  <span className="num">{money(l.outstanding)}</span>
                </div>
                <div className={styles.itemFoot}>
                  <span className={styles.meta}>
                    {t("finance.debt.loanMeta", {
                      rate: l.annualRatePct,
                      payment: money(l.monthlyPayment),
                      date: formatDateMedium(l.endDate, t),
                    })}
                  </span>
                  <Button
                    variant="ghost"
                    disabled={busy || view.balance < l.outstanding}
                    onClick={() =>
                      void act({ type: "repayLoan", loanId: l.id })
                    }
                  >
                    {t("finance.debt.repay", { amount: money(l.outstanding) })}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Section>
  );
}

function Advances({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const sources = (["tv", "sponsor"] as const).map((s) => ({
    source: s,
    quote: view.advances[s],
  }));
  return (
    <Section id="fin-advances" label={t("finance.advance.title")}>
      <Panel>
        <ul className={styles.list}>
          {sources.map(({ source, quote }) => (
            <li key={source} className={styles.item}>
              <div className={styles.itemHead}>
                <span>{t(`finance.advance.${source}`)}</span>
                <span className="num">
                  {quote ? money(quote.net) : t("common.none")}
                </span>
              </div>
              <div className={styles.itemFoot}>
                <span className={styles.meta}>
                  {quote
                    ? t("finance.advance.meta", {
                        months: quote.months,
                        gross: money(quote.gross),
                        pct: quote.discountPct,
                      })
                    : t("finance.advance.unavailable")}
                </span>
                <Button
                  variant="ghost"
                  disabled={busy || !quote}
                  onClick={() => void act({ type: "advanceRevenue", source })}
                >
                  {t(`finance.advance.do.${source}`)}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </Section>
  );
}

function FairPlay({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const f = view.ffp;
  const status = (bad: boolean, warn: boolean) =>
    bad ? styles.neg : warn ? styles.warn : styles.pos;
  return (
    <Section
      id="fin-ffp"
      label={t(`finance.ffp.title.${f.regime}`)}
      aside={t(`finance.ffp.status.${f.status}`)}
    >
      <Panel>
        <dl className={`${styles.kv} ${styles.padded}`}>
          {f.regime === "bra" && (
            <>
              <div>
                <dt>{t("finance.ffp.wages")}</dt>
                <dd className={status(f.arrearsDays > 30, f.arrearsDays > 0)}>
                  {f.arrearsDays > 0
                    ? t("finance.ffp.lateDays", { count: f.arrearsDays })
                    : t("finance.ffp.onTime")}
                </dd>
              </div>
              <div>
                <dt>{t("finance.ffp.installments")}</dt>
                <dd className={status(f.overdueDays > 30, f.overdueDays > 0)}>
                  {f.overdueDays > 0
                    ? t("finance.ffp.lateDays", { count: f.overdueDays })
                    : t("finance.ffp.onTime")}
                </dd>
              </div>
            </>
          )}
          {f.regime === "uefa" && (
            <div>
              <dt>{t("finance.ffp.squadCost")}</dt>
              <dd className="num">
                {f.squadCostRatio === null
                  ? t("common.none")
                  : t("finance.pct", { value: pct(f.squadCostRatio) })}
              </dd>
            </div>
          )}
          {f.regime === "eng" && (
            <div>
              <dt>{t("finance.ffp.losses")}</dt>
              <dd className="num">{money(f.losses)}</dd>
            </div>
          )}
        </dl>
        <p className={styles.note}>{t(`finance.ffp.rule.${f.regime}`)}</p>
      </Panel>
    </Section>
  );
}
