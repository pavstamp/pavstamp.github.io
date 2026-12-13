import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  gameDate,
  toYmd,
  daysInMonth,
  type Cents,
  type FixtureView,
} from "../../../engine";
import { Button } from "../../components/Button";
import { Crest } from "../../components/Crest";
import { MonthCalendar } from "../../components/MonthCalendar";
import {
  EmptyState,
  Panel,
  Screen,
  ScreenHeader,
  Section,
} from "../../components/Screen";
import { useEngineQuery } from "../../hooks/useEngineQuery";
import { useGameActions } from "../../hooks/useGameActions";
import { usePanel } from "../../stores/panel";
import { useSession } from "../../stores/session";
import { formatDateLong, formatDateShort, formatMoney, seasonLabel } from "../../format";
import { RelationCard } from "./RelationCard";
import { NewsRow } from "../news/NewsScreen";
import styles from "./HomeScreen.module.css";

const ROLES = ["president", "coach", "dressingRoom", "fans", "board"] as const;
const LAST_RESULTS = 5;

/** Mesa do diretor. Sem clube, mostra a estrutura real com tudo vago. */
export function HomeScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const summary = useSession((s) => s.summary);
  const busy = useSession((s) => s.busy);
  const openPanel = usePanel((s) => s.open);
  const { advanceDays } = useGameActions();
  const clubId = summary?.club?.id;
  const fixtures = useEngineQuery(
    "fixtures",
    clubId ? { clubId } : {},
    Boolean(clubId),
  );
  const competition = useEngineQuery("competition", {});
  const relations = useEngineQuery("relations", {}, Boolean(clubId));
  const finance = useEngineQuery("financeOverview", {}, Boolean(clubId));
  const news = useEngineQuery("news", { limit: 4 }, Boolean(clubId));
  const ymd = summary ? toYmd(summary.date) : null;
  const month = useEngineQuery(
    "calendar",
    ymd
      ? {
          from: gameDate(ymd.year, ymd.month, 1),
          to: gameDate(ymd.year, ymd.month, daysInMonth(ymd.year, ymd.month)),
        }
      : {
          from: summary?.date ?? (0 as never),
          to: summary?.date ?? (0 as never),
        },
    Boolean(ymd),
  );
  if (!summary) return null;
  const money = (v: Cents) => formatMoney(v, t, i18n.language);

  const pendingTotal =
    Object.values(summary.pending).reduce((a, b) => a + b, 0) +
    (summary.club ? 0 : 1);
  const day = summary.career.daysPlayed + 1;
  const subtitle = summary.club
    ? t("screens.home.subtitleClub", {
        club: summary.club.name,
        season: seasonLabel(summary.season, summary.crossesYear),
        day,
      })
    : t("screens.home.subtitleUnemployed", { season: seasonLabel(summary.season, summary.crossesYear), day });
  const played = (fixtures ?? [])
    .filter((f) => f.score)
    .slice(-LAST_RESULTS)
    .reverse();
  const row = clubId
    ? competition?.standings.find((r) => r.club.id === clubId)
    : undefined;
  const matchDays = new Set((month ?? []).map((d) => d.date as number));

  return (
    <Screen>
      <ScreenHeader title={t("nav.items.home")} subtitle={subtitle} />

      <Section
        id="home-relations"
        label={t("screens.home.relationsTitle")}
        aside={
          summary.goal
            ? t("screens.home.goal", {
                goal: t(`expectation.${summary.goal.expectation}`),
                position: summary.goal.position,
              })
            : summary.relations
              ? undefined
              : t("screens.home.relationsAside")
        }
      >
        <Panel>
          <div className={styles.relations}>
            {clubId && relations && relations.length > 0
              ? relations.map((r) => <RelationCard key={r.key} relation={r} />)
              : ROLES.map((role) => (
                  <div key={role} className={styles.person}>
                    <span className={styles.role}>
                      {t(`screens.home.roles.${role}`)}
                    </span>
                    <span className={styles.state}>
                      {t("screens.home.relationsVacant")}
                    </span>
                    <div
                      className={styles.scale}
                      role="img"
                      aria-label={t("screens.home.relationsScale")}
                    >
                      {[0, 1, 2, 3, 4].map((i) => (
                        <span key={i} />
                      ))}
                    </div>
                  </div>
                ))}
          </div>
        </Panel>
      </Section>

      <div className={styles.columns}>
        <div className={styles.stack}>
          <Section
            id="home-pending"
            label={t("screens.home.pendingTitle")}
            aside={pendingTotal > 0 ? String(pendingTotal) : undefined}
          >
            <Panel>
              <div className={styles.tableHead} aria-hidden="true">
                <span>{t("screens.home.colDeadline")}</span>
                <span>{t("screens.home.colDecision")}</span>
              </div>
              {summary.club && pendingTotal > 0 ? (
                <>
                  {summary.pending["inbox"] ? (
                    <div className={styles.pendingRow}>
                      <span className={styles.deadline}>
                        {t("screens.home.pendingNow")}
                      </span>
                      <span>
                        {t("screens.home.pendingInbox", {
                          count: summary.pending["inbox"],
                        })}
                      </span>
                      <Button
                        variant="primary"
                        onClick={() =>
                          void navigate({
                            to: "/game/$screen",
                            params: { screen: "inbox" },
                          })
                        }
                      >
                        {t("screens.home.pendingInboxAction")}
                      </Button>
                    </div>
                  ) : null}
                  {summary.pending["coach"] ? (
                    <div className={styles.pendingRow}>
                      <span className={styles.deadline}>
                        {t("screens.home.pendingNow")}
                      </span>
                      <span>
                        {t("screens.home.pendingCoach", {
                          count: summary.pending["coach"],
                        })}
                      </span>
                      <Button
                        onClick={() =>
                          void navigate({
                            to: "/game/$screen",
                            params: { screen: "coach" },
                          })
                        }
                      >
                        {t("screens.home.pendingCoachAction")}
                      </Button>
                    </div>
                  ) : null}
                  {summary.pending["finances"] ? (
                    <div className={styles.pendingRow}>
                      <span className={styles.deadline}>
                        {t("screens.home.pendingNow")}
                      </span>
                      <span>
                        {t("screens.home.pendingFinances", {
                          count: summary.pending["finances"],
                        })}
                      </span>
                      <Button
                        onClick={() =>
                          void navigate({
                            to: "/game/$screen",
                            params: { screen: "finances" },
                          })
                        }
                      >
                        {t("screens.home.pendingFinancesAction")}
                      </Button>
                    </div>
                  ) : null}
                  {summary.pending["sponsors"] ? (
                    <div className={styles.pendingRow}>
                      <span className={styles.deadline}>
                        {t("screens.home.pendingNow")}
                      </span>
                      <span>
                        {t("screens.home.pendingSponsors", {
                          count: summary.pending["sponsors"],
                        })}
                      </span>
                      <Button
                        onClick={() =>
                          void navigate({
                            to: "/game/$screen",
                            params: { screen: "sponsors" },
                          })
                        }
                      >
                        {t("screens.home.pendingSponsorsAction")}
                      </Button>
                    </div>
                  ) : null}
                  {summary.pending["market"] ? (
                    <div className={styles.pendingRow}>
                      <span className={styles.deadline}>
                        {summary.window.open && summary.window.closesOn
                          ? formatDateShort(summary.window.closesOn, t)
                          : t("screens.home.pendingNow")}
                      </span>
                      <span>
                        {t("screens.home.pendingMarket", {
                          count: summary.pending["market"],
                        })}
                      </span>
                      <Button
                        variant="primary"
                        onClick={() =>
                          void navigate({
                            to: "/game/$screen",
                            params: { screen: "market" },
                          })
                        }
                      >
                        {t("screens.home.pendingMarketAction")}
                      </Button>
                    </div>
                  ) : null}
                  {summary.pending["profile"] ? (
                    <div className={styles.pendingRow}>
                      <span className={styles.deadline}>
                        {t("screens.home.pendingNow")}
                      </span>
                      <span>{t("screens.home.pendingFindJob")}</span>
                      <Button
                        onClick={() =>
                          void navigate({
                            to: "/game/$screen",
                            params: { screen: "profile" },
                          })
                        }
                      >
                        {t("screens.home.pendingFindAction")}
                      </Button>
                    </div>
                  ) : null}
                  {summary.pending["contracts"] ? (
                    <div className={styles.pendingRow}>
                      <span className={styles.deadline}>
                        {t("screens.home.pendingSixMonths")}
                      </span>
                      <span>
                        {t("screens.home.pendingContracts", {
                          count: summary.pending["contracts"],
                        })}
                      </span>
                      <Button
                        onClick={() =>
                          void navigate({
                            to: "/game/$screen",
                            params: { screen: "contracts" },
                          })
                        }
                      >
                        {t("screens.home.pendingContractsAction")}
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : summary.club ? (
                <EmptyState
                  text={t("screens.home.pendingEmpty")}
                  action={
                    <Button onClick={() => void advanceDays(1)} disabled={busy}>
                      {t("screens.home.pendingEmptyAction")}
                    </Button>
                  }
                />
              ) : (
                <div className={styles.pendingRow}>
                  <span className={styles.deadline}>
                    {t("screens.home.pendingNow")}
                  </span>
                  <span>
                    {summary.director.firstJob
                      ? t("screens.home.pendingChooseClub")
                      : t("screens.home.pendingFindJob")}
                  </span>
                  <Button
                    variant="primary"
                    onClick={() =>
                      void (summary.director.firstJob
                        ? navigate({ to: "/game/club-select" })
                        : navigate({
                            to: "/game/$screen",
                            params: { screen: "profile" },
                          }))
                    }
                  >
                    {summary.director.firstJob
                      ? t("screens.home.pendingChooseAction")
                      : t("screens.home.pendingFindAction")}
                  </Button>
                </div>
              )}
            </Panel>
          </Section>

          <Section
            id="home-next"
            label={t("screens.home.nextMatch")}
            aside={
              row
                ? `${t("screens.home.tablePosition", { position: row.position })} · ${t("screens.home.tablePoints", { count: row.points })}`
                : undefined
            }
          >
            <Panel>
              {summary.nextMatch ? (
                <div className={styles.next}>
                  <TeamBlock team={summary.nextMatch.home} />
                  <div className={styles.nextMid}>
                    <span className={`${styles.nextDate} display`}>
                      {formatDateLong(summary.nextMatch.date, t)}
                    </span>
                    <span className={styles.nextMeta}>
                      {summary.nextMatch.competitionShort} ·{" "}
                      {t("common.round", { n: summary.nextMatch.round })}
                    </span>
                  </div>
                  <TeamBlock team={summary.nextMatch.away} />
                </div>
              ) : (
                <EmptyState
                  text={
                    summary.seasonOver
                      ? t("screens.home.seasonOver")
                      : t("screens.home.nextMatchNone")
                  }
                />
              )}
            </Panel>
          </Section>

          {summary.club && (
            <Section id="home-results" label={t("screens.home.lastResults")}>
              <Panel>
                {played.length === 0 ? (
                  <EmptyState text={t("screens.home.lastResultsEmpty")} />
                ) : (
                  <ul className={styles.results}>
                    {played.map((f) => (
                      <ResultRow
                        key={f.id}
                        fixture={f}
                        clubId={summary.club!.id}
                        onOpen={() => openPanel({ kind: "match", id: f.id })}
                      />
                    ))}
                  </ul>
                )}
              </Panel>
            </Section>
          )}
          {news && (
            <Section id="home-news" label={t("screens.home.newsTitle")}>
              <Panel>
                {news.items.length === 0 ? (
                  <EmptyState text={t("news.empty")} />
                ) : (
                  news.items.map((n) => <NewsRow key={n.id} item={n} />)
                )}
              </Panel>
            </Section>
          )}
        </div>

        <div className={styles.stack}>
          <Section id="home-calendar" label={t("screens.home.calendarTitle")}>
            <Panel>
              <MonthCalendar
                date={summary.date}
                marked={matchDays}
                footer={
                  matchDays.size === 0
                    ? t("screens.home.calendarEmpty")
                    : undefined
                }
              />
            </Panel>
          </Section>
          {finance && (
            <Section id="home-finance" label={t("screens.home.financeTitle")}>
              <Panel>
                <dl className={styles.money}>
                  <div>
                    <dt>{t("finance.tiles.balance")}</dt>
                    <dd
                      className={`num ${finance.balance < 0 ? styles.neg : ""}`}
                    >
                      {money(finance.balance)}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("screens.home.financeProjected")}</dt>
                    <dd
                      className={`num ${(finance.projection.at(-1)?.balance ?? 0) < 0 ? styles.neg : ""}`}
                    >
                      {money(
                        finance.projection.at(-1)?.balance ?? finance.balance,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("finance.tiles.wageRatio")}</dt>
                    <dd
                      className={`num ${finance.wages.alert ? styles.warn : ""}`}
                    >
                      {t("finance.pct", {
                        value: Math.round(finance.wages.ratio * 100),
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("finance.tiles.debt")}</dt>
                    <dd className="num">{money(finance.debt.total)}</dd>
                  </div>
                  <div>
                    <dt>{t("finance.budget.transfer")}</dt>
                    <dd className="num">{money(finance.budget.transfer)}</dd>
                  </div>
                </dl>
                <div className={styles.moneyFoot}>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      void navigate({
                        to: "/game/$screen",
                        params: { screen: "finances" },
                      })
                    }
                  >
                    {t("screens.home.financeOpen")}
                  </Button>
                </div>
              </Panel>
            </Section>
          )}
        </div>
      </div>
    </Screen>
  );
}

function TeamBlock({
  team,
}: {
  team: {
    shortName: string;
    popularName: string;
    primaryColor: string;
    secondaryColor: string;
  };
}) {
  return (
    <span className={styles.team}>
      <Crest
        initials={team.shortName}
        color={team.primaryColor}
        secondary={team.secondaryColor}
        size={40}
      />
      <span className={styles.teamName}>{team.popularName}</span>
    </span>
  );
}

function ResultRow({
  fixture,
  clubId,
  onOpen,
}: {
  fixture: FixtureView;
  clubId: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const home = fixture.home.id === clubId;
  const opp = home ? fixture.away : fixture.home;
  const [mine, theirs] = home
    ? (fixture.score ?? [0, 0])
    : [fixture.score?.[1] ?? 0, fixture.score?.[0] ?? 0];
  const result = mine > theirs ? "W" : mine < theirs ? "L" : "D";
  return (
    <li>
      <button
        type="button"
        className={styles.resultRow}
        onClick={onOpen}
        aria-label={t("matches.openReport", {
          home: fixture.home.name,
          away: fixture.away.name,
        })}
      >
        <span className={`${styles.resultChip} ${styles[`r_${result}`]}`}>
          {t(`matches.form.${result}`)}
        </span>
        <span className={`${styles.muted} num`}>
          {formatDateShort(fixture.date, t)}
        </span>
        <span className={styles.opp}>
          <Crest
            initials={opp.shortName}
            color={opp.primaryColor}
            secondary={opp.secondaryColor}
            size={20}
          />
          <span>{opp.popularName}</span>
          <span className={styles.muted}>
            {home ? t("common.home") : t("common.away")}
          </span>
        </span>
        <span
          className={`${styles.resultScore} num`}
        >{`${mine} – ${theirs}`}</span>
      </button>
    </li>
  );
}
