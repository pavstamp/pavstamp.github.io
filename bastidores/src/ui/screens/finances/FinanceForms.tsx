import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  money as coins,
  type Cents,
  type FinanceOverview,
} from "../../../engine";
import { Button } from "../../components/Button";
import { Field, MoneyInput, Select } from "../../components/Field";
import { Panel, Section } from "../../components/Screen";
import { useEngineQuery } from "../../hooks/useEngineQuery";
import { useGameActions } from "../../hooks/useGameActions";
import { useSession } from "../../stores/session";
import { formatMoney } from "../../format";
import styles from "./FinancesScreen.module.css";

/** Orçamento: trocar verba de transferências por teto salarial (e vice-versa). */
export function BudgetForm({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const [direction, setDirection] = useState<"toWage" | "toTransfer">("toWage");
  const [amount, setAmount] = useState<Cents | null>(null);
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const b = view.budget;
  const room = coins.cents(Math.max(0, b.wageWeekly - b.wageBillWeekly));
  const preview =
    amount && amount > 0
      ? direction === "toWage"
        ? t("finance.budget.previewToWage", {
            weekly: money(Math.floor(amount / b.weeks)),
          })
        : t("finance.budget.previewToTransfer", {
            total: money(amount * b.weeks),
          })
      : t("finance.budget.hint", { weeks: b.weeks });
  const invalid =
    amount !== null &&
    (direction === "toWage" ? amount > b.transfer : amount > room);
  return (
    <Section id="fin-budget" label={t("finance.budget.title")}>
      <Panel>
        <div className={styles.form}>
          <dl className={styles.kv}>
            <div>
              <dt>{t("finance.budget.transfer")}</dt>
              <dd className="num">{money(b.transfer)}</dd>
            </div>
            <div>
              <dt>{t("finance.budget.wage")}</dt>
              <dd className="num">
                {t("common.perWeek", { value: money(b.wageWeekly) })}
              </dd>
            </div>
            <div>
              <dt>{t("finance.budget.bill")}</dt>
              <dd className="num">
                {t("common.perWeek", { value: money(b.wageBillWeekly) })}
              </dd>
            </div>
          </dl>
          <p className={styles.note}>
            {t("finance.budget.saleShare", { pct: b.saleSharePct })}
          </p>
          <div className={styles.formRow}>
            <Field label={t("finance.budget.direction")}>
              {(id) => (
                <Select
                  id={id}
                  value={direction}
                  onChange={(e) =>
                    setDirection(e.target.value as "toWage" | "toTransfer")
                  }
                >
                  <option value="toWage">{t("finance.budget.toWage")}</option>
                  <option value="toTransfer">
                    {t("finance.budget.toTransfer")}
                  </option>
                </Select>
              )}
            </Field>
            <Field
              label={
                direction === "toWage"
                  ? t("finance.budget.amountTransfer")
                  : t("finance.budget.amountWeekly")
              }
              hint={preview}
            >
              {(id) => (
                <MoneyInput
                  id={id}
                  value={amount}
                  onChange={setAmount}
                  locale={i18n.language}
                  invalid={invalid}
                />
              )}
            </Field>
          </div>
          <div className={styles.formActions}>
            <Button
              variant="primary"
              disabled={busy || !amount || invalid}
              onClick={async () => {
                if (!amount) return;
                const r = await act({
                  type: "reallocateBudget",
                  direction,
                  amount,
                });
                if (r?.ok) setAmount(null);
              }}
            >
              {t("finance.budget.submit")}
            </Button>
          </div>
        </div>
      </Panel>
    </Section>
  );
}

const PRICE_KEYS = ["ticket", "membership", "shirt"] as const;
type PriceKey = (typeof PRICE_KEYS)[number];

/** Preços: ingresso, mensalidade do sócio e camisa. */
export function PricesForm({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const p = view.prices;
  const [draft, setDraft] = useState<Record<PriceKey, Cents | null>>({
    ticket: p.ticket,
    membership: p.membership,
    shirt: p.shirt,
  });
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const within = (k: PriceKey) => {
    const v = draft[k];
    return v !== null && v >= p.bounds[k][0] && v <= p.bounds[k][1];
  };
  const changed = PRICE_KEYS.some((k) => draft[k] !== p[k]);
  const valid = PRICE_KEYS.every(within);
  const nf = new Intl.NumberFormat(i18n.language);
  return (
    <Section id="fin-prices" label={t("finance.prices.title")}>
      <Panel>
        <div className={styles.form}>
          <dl className={styles.kv}>
            <div>
              <dt>{t("finance.prices.attendance")}</dt>
              <dd className="num">
                {t("finance.prices.attendanceValue", {
                  avg:
                    p.attendanceAvg === null
                      ? t("common.none")
                      : nf.format(p.attendanceAvg),
                  expected: nf.format(p.expectedAttendance),
                  capacity: nf.format(p.capacity),
                })}
              </dd>
            </div>
            <div>
              <dt>{t("finance.prices.members")}</dt>
              <dd className="num">{nf.format(p.members)}</dd>
            </div>
            <div>
              <dt>{t("finance.prices.shirts")}</dt>
              <dd className="num">
                {t("finance.prices.shirtsValue", {
                  count: p.shirtsMonthly,
                  n: nf.format(p.shirtsMonthly),
                  pct: p.royaltyPct,
                })}
              </dd>
            </div>
          </dl>
          <div className={styles.formRow3}>
            {PRICE_KEYS.map((k) => (
              <Field
                key={k}
                label={t(`finance.prices.${k}`)}
                hint={t("finance.prices.hint", {
                  ref: money(p.reference[k]),
                  lo: money(p.bounds[k][0]),
                  hi: money(p.bounds[k][1]),
                })}
              >
                {(id) => (
                  <MoneyInput
                    id={id}
                    value={draft[k]}
                    onChange={(v) => setDraft((d) => ({ ...d, [k]: v }))}
                    locale={i18n.language}
                    invalid={!within(k)}
                  />
                )}
              </Field>
            ))}
          </div>
          <p className={styles.note}>{t("finance.prices.note")}</p>
          <div className={styles.formActions}>
            <Button
              variant="primary"
              disabled={busy || !changed || !valid}
              onClick={() => {
                const cmd: {
                  type: "setPrices";
                  ticket?: Cents;
                  membership?: Cents;
                  shirt?: Cents;
                } = { type: "setPrices" };
                for (const k of PRICE_KEYS) {
                  const v = draft[k];
                  if (v !== null && v !== p[k]) cmd[k] = v;
                }
                void act(cmd);
              }}
            >
              {t("finance.prices.submit")}
            </Button>
          </div>
        </div>
      </Panel>
    </Section>
  );
}

/** Empréstimo bancário: valor, prazo e simulação da parcela antes de assinar. */
export function LoanForm({ view }: { view: FinanceOverview }) {
  const { t, i18n } = useTranslation();
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const terms = view.loanTerms;
  const [amount, setAmount] = useState<Cents | null>(null);
  const [months, setMonths] = useState<number>(
    terms.months[1] ?? terms.months[0] ?? 12,
  );
  const quote = useEngineQuery(
    "loanQuote",
    { amount: amount ?? coins.cents(0), months },
    amount !== null && amount > 0,
  );
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const blocked = terms.maxAmount < terms.minAmount;
  const invalid =
    amount !== null && (amount < terms.minAmount || amount > terms.maxAmount);
  return (
    <Section
      id="fin-loan"
      label={t("finance.loan.title")}
      aside={t("finance.loan.rate", { rate: terms.annualRatePct })}
    >
      <Panel>
        <div className={styles.form}>
          <p className={styles.note}>
            {blocked
              ? t("finance.loan.blocked")
              : t("finance.loan.limit", {
                  min: money(terms.minAmount),
                  max: money(terms.maxAmount),
                })}
          </p>
          <div className={styles.formRow}>
            <Field label={t("finance.loan.amount")}>
              {(id) => (
                <MoneyInput
                  id={id}
                  value={amount}
                  onChange={setAmount}
                  locale={i18n.language}
                  invalid={invalid}
                />
              )}
            </Field>
            <Field label={t("finance.loan.months")}>
              {(id) => (
                <Select
                  id={id}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                >
                  {terms.months.map((m) => (
                    <option key={m} value={m}>
                      {t("finance.loan.monthsOption", { count: m })}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          {quote && amount && !invalid && (
            <p className={styles.quote}>
              {t("finance.loan.quote", {
                payment: money(quote.monthlyPayment),
                count: quote.months,
                interest: money(quote.totalInterest),
              })}
            </p>
          )}
          <div className={styles.formActions}>
            <Button
              variant="primary"
              disabled={busy || blocked || !amount || invalid}
              onClick={async () => {
                if (!amount) return;
                const r = await act({ type: "takeLoan", amount, months });
                if (r?.ok) setAmount(null);
              }}
            >
              {t("finance.loan.submit")}
            </Button>
          </div>
        </div>
      </Panel>
    </Section>
  );
}
