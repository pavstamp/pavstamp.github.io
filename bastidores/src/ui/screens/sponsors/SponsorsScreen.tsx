import { useTranslation } from "react-i18next";
import type {
  Cents,
  SponsorDeal,
  SponsorOfferView,
  SponsorsView,
} from "../../../engine";
import { Button } from "../../components/Button";
import {
  EmptyState,
  Panel,
  Screen,
  ScreenHeader,
  Section,
} from "../../components/Screen";
import { useEngineQuery } from "../../hooks/useEngineQuery";
import { useGameActions } from "../../hooks/useGameActions";
import { useToasts } from "../../stores/toasts";
import { useSession } from "../../stores/session";
import { formatDateMedium, formatDateShort, formatMoney } from "../../format";
import styles from "./SponsorsScreen.module.css";

/** Patrocínios (GDD 6.2): contratos por espaço, propostas e metas. */
export function SponsorsScreen() {
  const { t, i18n } = useTranslation();
  const view = useEngineQuery("sponsors", {});
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  if (view === undefined) return null;
  if (view === null) {
    return (
      <Screen>
        <ScreenHeader
          title={t("nav.items.sponsors")}
          subtitle={t("sponsors.subtitle")}
        />
        <Panel>
          <EmptyState text={t("sponsors.noClub")} />
        </Panel>
      </Screen>
    );
  }
  const offers = view.slots.reduce((a, s) => a + s.offers.length, 0);
  return (
    <Screen>
      <ScreenHeader
        title={t("nav.items.sponsors")}
        subtitle={t("sponsors.subtitle")}
      />
      <dl className={styles.tiles}>
        <div className={styles.tile}>
          <dt>{t("sponsors.annualTotal")}</dt>
          <dd className="num">{money(view.annualTotal)}</dd>
        </div>
        <div className={styles.tile}>
          <dt>{t("sponsors.openOffers")}</dt>
          <dd className="num">{offers}</dd>
        </div>
        <div className={styles.tile}>
          <dt>{t("sponsors.shirts")}</dt>
          <dd className="num">
            {new Intl.NumberFormat(i18n.language).format(view.shirtsMonthly)}
          </dd>
        </div>
      </dl>
      <div className={styles.slots}>
        {view.slots.map((s) => (
          <SlotCard key={s.slot} slot={s} />
        ))}
      </div>
    </Screen>
  );
}

function DealLines({ deal }: { deal: SponsorDeal }) {
  const { t, i18n } = useTranslation();
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  return (
    <>
      <span className={styles.meta}>
        {t("sponsors.period", {
          from: formatDateMedium(deal.startDate, t),
          to: formatDateMedium(deal.endDate, t),
        })}
      </span>
      {deal.bonus && (
        <span className={styles.meta}>
          {t("sponsors.bonus", {
            amount: money(deal.bonus.amount),
            position: deal.bonus.position,
          })}
        </span>
      )}
      {deal.royaltyPct > 0 && (
        <span className={styles.meta}>
          {t("sponsors.royalty", { pct: deal.royaltyPct })}
        </span>
      )}
    </>
  );
}

function SlotCard({ slot }: { slot: SponsorsView["slots"][number] }) {
  const { t, i18n } = useTranslation();
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  const c = slot.contract;
  return (
    <Section
      id={`sp-${slot.slot}`}
      label={t(`sponsors.slot.${slot.slot}`)}
      aside={t("sponsors.reference", { amount: money(slot.reference) })}
    >
      <Panel>
        <div className={styles.card}>
          {c ? (
            <div className={styles.deal}>
              <div className={styles.dealHead}>
                <span className={styles.brand}>{c.brand}</span>
                <span className="num">
                  {t("sponsors.perYear", { amount: money(c.annualValue) })}
                </span>
              </div>
              <DealLines deal={c} />
              {c.endingSoon && (
                <span className={styles.warn}>
                  {t("sponsors.endingSoon", {
                    date: formatDateShort(c.endDate, t),
                  })}
                </span>
              )}
            </div>
          ) : (
            <p className={styles.vacant}>{t("sponsors.vacant")}</p>
          )}
          {slot.next && (
            <div className={styles.deal}>
              <span className={styles.label}>{t("sponsors.next")}</span>
              <div className={styles.dealHead}>
                <span className={styles.brand}>{slot.next.brand}</span>
                <span className="num">
                  {t("sponsors.perYear", {
                    amount: money(slot.next.annualValue),
                  })}
                </span>
              </div>
              <DealLines deal={slot.next} />
            </div>
          )}
          {slot.offers.length > 0 && (
            <ul
              className={styles.offers}
              aria-label={t("sponsors.offersFor", {
                slot: t(`sponsors.slot.${slot.slot}`),
              })}
            >
              {slot.offers.map((o) => (
                <OfferRow key={o.id} offer={o} />
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </Section>
  );
}

function OfferRow({ offer }: { offer: SponsorOfferView }) {
  const { t, i18n } = useTranslation();
  const busy = useSession((s) => s.busy);
  const { act } = useGameActions();
  const money = (v: number) => formatMoney(v as Cents, t, i18n.language);
  return (
    <li className={styles.offer}>
      <div className={styles.dealHead}>
        <span className={styles.brand}>{offer.brand}</span>
        <span className="num">
          {t("sponsors.perYear", { amount: money(offer.annualValue) })}
        </span>
      </div>
      <span className={styles.meta}>
        {t("sponsors.offerMeta", {
          count: offer.years,
          date: formatDateShort(offer.expiresOn, t),
        })}
        {offer.countered ? ` · ${t("sponsors.countered")}` : ""}
      </span>
      <DealLines deal={offer} />
      <div className={styles.actions}>
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => void act({ type: "acceptSponsor", offerId: offer.id })}
        >
          {t("sponsors.accept", { brand: offer.brand })}
        </Button>
        <Button
          disabled={busy || offer.countered}
          onClick={async () => {
            const r = await act({ type: "counterSponsor", offerId: offer.id });
            const ev = r?.ok
              ? r.events.find((e) => e.type === "sponsorCountered")
              : undefined;
            if (ev?.type === "sponsorCountered") {
              useToasts
                .getState()
                .push(
                  ev.accepted
                    ? t("sponsors.counterAccepted", { brand: offer.brand })
                    : t("sponsors.counterRefused", { brand: offer.brand }),
                  ev.accepted ? "pos" : "neg",
                );
            }
          }}
        >
          {t("sponsors.counter")}
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => void act({ type: "rejectSponsor", offerId: offer.id })}
        >
          {t("sponsors.reject")}
        </Button>
      </div>
    </li>
  );
}
