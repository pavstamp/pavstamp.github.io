import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  BACKGROUNDS,
  BACKGROUND_RULES,
  DIRECTOR_ATTRIBUTES,
  FREE_BASE,
  FREE_CAP,
  FREE_POINTS,
  MAX_DIRECTOR_AGE,
  MIN_DIRECTOR_AGE,
  NAME_MAX,
  REPUTATION_MARGIN,
  money as coins,
  type Background,
  type DirectorAttribute,
  type DirectorInput,
} from '../../../engine';
import { engine } from '../../../worker/client';
import { Button, IconButton } from '../../components/Button';
import { Field, Select, TextInput } from '../../components/Field';
import { Panel, Section } from '../../components/Screen';
import { iconProps } from '../../components/icons';
import { useSession } from '../../stores/session';
import { useToasts } from '../../stores/toasts';
import { formatMoney } from '../../format';
import startStyles from '../start/StartScreen.module.css';
import styles from './NewCareerScreen.module.css';

/** Ano de início das carreiras (dados de clubes da temporada 2025/26, GDD 4.3). */
const START_SEASON = 2027;
const REGIONS = ['bra', 'eur'] as const;
type Region = (typeof REGIONS)[number];
const NATIONALITIES = ['BRA', 'ENG', 'ESP', 'ITA', 'GER', 'FRA'] as const;
type Step = 'director' | 'options';
const STEPS: readonly Step[] = ['director', 'options'];

type Extra = Partial<Record<DirectorAttribute, number>>;

/** Idade em anos completos no início da temporada (a checagem final é do motor). */
function ageAt(birth: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth);
  if (!m) return null;
  return START_SEASON - Number(m[1]) - (Number(m[2]) > 1 || Number(m[3]) > 1 ? 1 : 0);
}

/** Nova carreira em duas etapas: o diretor, depois temporada e opções (GDD 3.1 e 3.4). */
export function NewCareerScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const openSession = useSession((s) => s.open);
  const toast = useToasts((s) => s.push);

  const [step, setStep] = useState<Step>('director');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nickname, setNickname] = useState('');
  const [birthDate, setBirthDate] = useState(`${START_SEASON - 42}-03-15`);
  const [nationality, setNationality] = useState<string>('BRA');
  const [background, setBackground] = useState<Background>('exPlayer');
  const [extra, setExtra] = useState<Extra>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const [saveName, setSaveName] = useState('');
  const [region, setRegion] = useState<Region>('bra');
  const [ignoreReputation, setIgnoreReputation] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    void engine()
      .listSaves()
      .then((list) => setSaveName((current) => current || t('start.saveNameDefault', { n: list.length + 1 })))
      .catch(() => setSaveName((current) => current || t('start.saveNameDefault', { n: 1 })));
  }, [t]);

  const money = (euros: number) => formatMoney(coins.cents(euros * 100), t, i18n.language);
  const rules = BACKGROUND_RULES[background];
  const spent = Object.values(extra).reduce((s, v) => s + (v ?? 0), 0);
  const left = FREE_POINTS - spent;
  const age = ageAt(birthDate);
  const errors = {
    firstName: firstName.trim() === '' ? t('newCareer.required') : null,
    lastName: lastName.trim() === '' ? t('newCareer.required') : null,
    birthDate:
      age === null || age < MIN_DIRECTOR_AGE || age > MAX_DIRECTOR_AGE ? t('newCareer.ageInvalid', { min: MIN_DIRECTOR_AGE, max: MAX_DIRECTOR_AGE }) : null,
  };
  const directorValid = !errors.firstName && !errors.lastName && !errors.birthDate;
  const show = (field: keyof typeof errors) => (touched[field] ? errors[field] : null);
  const touch = (field: string) => setTouched((s) => ({ ...s, [field]: true }));
  const displayName = nickname.trim() || `${firstName.trim()} ${lastName.trim()}`.trim();

  function pickBackground(bg: Background) {
    setBackground(bg);
    setExtra({});
  }

  function bump(attr: DirectorAttribute, delta: number) {
    setExtra((cur) => {
      const now = cur[attr] ?? 0;
      const next = now + delta;
      if (next < 0 || FREE_BASE + next > FREE_CAP || (delta > 0 && left <= 0)) return cur;
      return { ...cur, [attr]: next };
    });
  }

  function onNext(e: FormEvent) {
    e.preventDefault();
    setTouched({ firstName: true, lastName: true, birthDate: true });
    if (directorValid) setStep('options');
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    touch('saveName');
    const name = saveName.trim();
    if (!name || starting || !directorValid) return;
    setStarting(true);
    const director: DirectorInput = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
      birthDate,
      nationality,
      background,
      ...(background === 'none' && spent > 0 ? { extra } : {}),
      ignoreReputation,
    };
    try {
      const result = await engine().newCareer({ saveName: name, startYear: START_SEASON, region, director });
      if (!result.ok) {
        toast(t(`errors.${result.error}`), 'neg');
        if (result.error === 'invalidDirector') setStep('director');
        return;
      }
      const id = await engine().currentSaveId();
      if (!id) return;
      openSession(id, name, result.value);
      await navigate({ to: '/game/club-select' });
    } catch {
      toast(t('errors.workerFailed'), 'neg');
    } finally {
      setStarting(false);
    }
  }

  const stepIndex = STEPS.indexOf(step);

  return (
    <div className={startStyles.page}>
      <header className={startStyles.band}>
        <h1 className={`${startStyles.wordmark} display`}>{t('app.name')}</h1>
      </header>
      <div className={styles.inner}>
        <div className={styles.head}>
          <h2 className={`${styles.title} display`}>{t('newCareer.title')}</h2>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => (
              <li key={s} className={styles.step} data-state={i < stepIndex ? 'done' : i === stepIndex ? 'current' : 'next'} aria-current={i === stepIndex ? 'step' : undefined}>
                <span className={`${styles.stepNum} num`}>{i + 1}</span>
                {t(`newCareer.steps.${s}`)}
              </li>
            ))}
          </ol>
        </div>

        {step === 'director' ? (
          <form className={styles.columns} onSubmit={onNext} noValidate>
            <div className={styles.stack}>
              <Section id="nc-identity" label={t('newCareer.identity')}>
                <Panel>
                  <div className={styles.fields}>
                    <Field label={t('newCareer.firstName')} hint={show('firstName') ?? undefined}>
                      {(id) => (
                        <TextInput
                          id={id}
                          value={firstName}
                          maxLength={NAME_MAX}
                          autoComplete="off"
                          onChange={(e) => setFirstName(e.target.value)}
                          onBlur={() => touch('firstName')}
                          aria-invalid={show('firstName') ? true : undefined}
                        />
                      )}
                    </Field>
                    <Field label={t('newCareer.lastName')} hint={show('lastName') ?? undefined}>
                      {(id) => (
                        <TextInput
                          id={id}
                          value={lastName}
                          maxLength={NAME_MAX}
                          autoComplete="off"
                          onChange={(e) => setLastName(e.target.value)}
                          onBlur={() => touch('lastName')}
                          aria-invalid={show('lastName') ? true : undefined}
                        />
                      )}
                    </Field>
                    <Field label={t('newCareer.nickname')} hint={t('newCareer.nicknameHint')}>
                      {(id) => <TextInput id={id} value={nickname} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setNickname(e.target.value)} />}
                    </Field>
                    <Field
                      label={t('newCareer.birthDate')}
                      hint={show('birthDate') ?? t('newCareer.birthHint', { min: MIN_DIRECTOR_AGE, max: MAX_DIRECTOR_AGE })}
                    >
                      {(id) => (
                        <TextInput
                          id={id}
                          type="date"
                          value={birthDate}
                          min={`${START_SEASON - MAX_DIRECTOR_AGE}-01-02`}
                          max={`${START_SEASON - MIN_DIRECTOR_AGE - 1}-12-31`}
                          onChange={(e) => setBirthDate(e.target.value)}
                          onBlur={() => touch('birthDate')}
                          aria-invalid={show('birthDate') ? true : undefined}
                        />
                      )}
                    </Field>
                    <Field label={t('newCareer.nationality')}>
                      {(id) => (
                        <Select id={id} value={nationality} onChange={(e) => setNationality(e.target.value)}>
                          {NATIONALITIES.map((n) => (
                            <option key={n} value={n}>
                              {t(`nation.${n}`)}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  </div>
                </Panel>
              </Section>

              <Section id="nc-background" label={t('newCareer.background')} aside={t('newCareer.backgroundHint')}>
                <fieldset className={styles.cards}>
                  <legend className="visually-hidden">{t('newCareer.background')}</legend>
                  {BACKGROUNDS.map((bg) => {
                    const r = BACKGROUND_RULES[bg];
                    return (
                      <label key={bg} className={styles.card} data-checked={background === bg}>
                        <input type="radio" name="background" value={bg} checked={background === bg} onChange={() => pickBackground(bg)} className={styles.radio} />
                        <span className={styles.cardName}>{t(`profile.background.${bg}`)}</span>
                        <span className={styles.cardText}>{t(`profile.backgroundHint.${bg}`)}</span>
                        <span className={styles.cardMeta}>
                          <span className="num">{t('newCareer.reputation', { value: r.reputation })}</span>
                          <span className="num">{t('newCareer.savings', { value: money(r.savingsEuros) })}</span>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              </Section>
            </div>

            <div className={styles.stack}>
              <Section
                id="nc-attributes"
                label={t('newCareer.attributes')}
                aside={background === 'none' ? t('newCareer.freeLeft', { count: left }) : undefined}
              >
                <Panel>
                  {DIRECTOR_ATTRIBUTES.map((attr) => {
                    const value = rules.attributes[attr] + (extra[attr] ?? 0);
                    const label = t(`profile.attr.${attr}`);
                    return (
                      <div key={attr} className={styles.attr}>
                        <div className={styles.attrMain}>
                          <span className={styles.attrName}>{label}</span>
                          <span className={styles.attrHint}>{t(`profile.attrHint.${attr}`)}</span>
                        </div>
                        <span className={styles.attrBar} aria-hidden="true">
                          <span style={{ width: `${(value / 20) * 100}%` }} />
                        </span>
                        {background === 'none' && (
                          <span className={styles.stepper}>
                            <IconButton
                              variant="ghost"
                              label={t('newCareer.decrease', { attribute: label })}
                              icon={<Minus {...iconProps} />}
                              onClick={() => bump(attr, -1)}
                              disabled={!extra[attr]}
                            />
                          </span>
                        )}
                        <span className={`${styles.attrValue} num`}>{value}</span>
                        {background === 'none' && (
                          <span className={styles.stepper}>
                            <IconButton
                              variant="ghost"
                              label={t('newCareer.increase', { attribute: label })}
                              icon={<Plus {...iconProps} />}
                              onClick={() => bump(attr, 1)}
                              disabled={left <= 0 || value >= FREE_CAP}
                            />
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {background === 'none' && <p className={styles.foot}>{t('newCareer.freeCap', { cap: FREE_CAP })}</p>}
                  <p className={styles.foot}>{t('newCareer.reach', { value: rules.reputation + REPUTATION_MARGIN })}</p>
                </Panel>
              </Section>
              <div className={styles.actions}>
                <Button variant="ghost" onClick={() => void navigate({ to: '/' })}>
                  {t('newCareer.cancel')}
                </Button>
                <Button type="submit" variant="primary">
                  {t('newCareer.next')}
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <form className={styles.narrow} onSubmit={(e) => void onCreate(e)} noValidate>
            <Panel>
              <div className={styles.fields}>
                <p className={styles.summary}>
                  {t('newCareer.summary', { name: displayName, background: t(`profile.background.${background}`), rep: rules.reputation })}
                </p>
                <Field label={t('start.saveNameLabel')} hint={touched['saveName'] && !saveName.trim() ? t('start.saveNameRequired') : undefined}>
                  {(id) => (
                    <TextInput
                      id={id}
                      value={saveName}
                      maxLength={60}
                      onChange={(e) => setSaveName(e.target.value)}
                      onBlur={() => touch('saveName')}
                      aria-invalid={touched['saveName'] && !saveName.trim() ? true : undefined}
                    />
                  )}
                </Field>
                <fieldset className={startStyles.fieldset}>
                  <legend className={startStyles.fieldLabel}>{t('start.regionLabel')}</legend>
                  <div className={startStyles.regions}>
                    {REGIONS.map((r) => (
                      <label key={r} className={startStyles.region} data-checked={region === r}>
                        <input type="radio" name="region" value={r} checked={region === r} onChange={() => setRegion(r)} className={startStyles.radio} />
                        <span className={startStyles.regionName}>{t(`start.region.${r}.name`)}</span>
                        <span className={startStyles.regionMeta}>{t(`start.region.${r}.start`, { year: START_SEASON })}</span>
                        <span className={startStyles.regionMeta}>{t(`start.region.${r}.leagues`)}</span>
                      </label>
                    ))}
                  </div>
                  <span className={startStyles.hint}>{t('start.seasonHint')}</span>
                </fieldset>
                <label className={styles.check}>
                  <input type="checkbox" checked={ignoreReputation} onChange={(e) => setIgnoreReputation(e.target.checked)} />
                  <span className={styles.checkText}>
                    <span className={styles.cardName}>{t('newCareer.ignoreReputation')}</span>
                    <span className={styles.cardText}>{t('newCareer.ignoreHint')}</span>
                  </span>
                </label>
                <div className={styles.actions}>
                  <Button variant="ghost" onClick={() => setStep('director')} disabled={starting}>
                    {t('newCareer.back')}
                  </Button>
                  <Button type="submit" variant="primary" disabled={starting} aria-busy={starting}>
                    {starting ? t('start.starting') : t('newCareer.create')}
                  </Button>
                </div>
              </div>
            </Panel>
          </form>
        )}
      </div>
    </div>
  );
}
