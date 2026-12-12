import type { DirectorAttribute, EffectTarget, MeetingTopic } from '../state/world';
import { INTERVIEW_STEPS } from './coaches';
import { scaled } from './relations';

/**
 * Reuniões (GDD 5.3 e 9.3): a outra parte fala, o diretor escolhe uma de
 * 3 ou 4 respostas e o efeito aparece depois. O efeito depende do atributo
 * do diretor e do temperamento de quem está do outro lado.
 */
export const MEETING_OPTIONS: Readonly<Record<MeetingTopic, readonly (readonly string[])[]>> = {
  coachCheckIn: [['backPublicly', 'moreTime', 'ultimatum', 'askNeeds']],
  coachPressure: [['backPublicly', 'ultimatum', 'evaluate']],
  presidentReview: [['defendCoach', 'acceptBlame', 'blameCoach', 'promiseSigning']],
  playerMinutes: [['promise', 'allowLeave', 'coachDecision']],
  agentThreat: [['openRenewal', 'sellClient', 'notNow']],
  interview: INTERVIEW_STEPS,
};

export const MEETING_SPEAKER: Readonly<Record<MeetingTopic, 'coach' | 'president' | 'player' | 'agent'>> = {
  coachCheckIn: 'coach',
  coachPressure: 'coach',
  presidentReview: 'president',
  playerMinutes: 'player',
  agentThreat: 'agent',
  interview: 'coach',
};

/** Ação que a escolha dispara fora da própria reunião. */
export type MeetingAction = 'ultimatum' | 'request' | 'promise' | 'listPlayer' | 'openRenewal' | null;

export interface MeetingContext {
  readonly director: Readonly<Record<DirectorAttribute, number>>;
  /** Temperamento do técnico (1 a 20), quando é com ele. */
  readonly temperament: number;
  /** O time vem de resultados ruins. */
  readonly badRun: boolean;
}

export interface Resolution {
  readonly effects: readonly { readonly target: EffectTarget; readonly delta: number }[];
  readonly action: MeetingAction;
}

/** Qual atributo do diretor pesa em cada alvo. */
function attributeFor(target: EffectTarget): DirectorAttribute {
  if (target === 'president' || target === 'board') return 'politics';
  if (target === 'fans') return 'communication';
  if (target === 'agent') return 'network';
  return 'relationships';
}

export function isValidOption(topic: MeetingTopic, step: number, option: string): boolean {
  return MEETING_OPTIONS[topic][step]?.includes(option) ?? false;
}

export function resolveOption(topic: MeetingTopic, option: string, ctx: MeetingContext): Resolution {
  const raw: [EffectTarget, number][] = [];
  let action: MeetingAction = null;
  const fiery = ctx.temperament >= 12;
  switch (`${topic}.${option}`) {
    case 'coachCheckIn.backPublicly':
    case 'coachPressure.backPublicly':
      raw.push(['coach', 8]);
      if (ctx.badRun) raw.push(['fans', -2], ['president', -2]);
      break;
    case 'coachCheckIn.moreTime':
      raw.push(['coach', 5]);
      if (ctx.badRun) raw.push(['president', -1]);
      break;
    case 'coachCheckIn.ultimatum':
    case 'coachPressure.ultimatum':
      raw.push(['coach', fiery ? -10 : -5], ['president', 3]);
      action = 'ultimatum';
      break;
    case 'coachCheckIn.askNeeds':
      raw.push(['coach', 2]);
      action = 'request';
      break;
    case 'coachPressure.evaluate':
      raw.push(['coach', -2]);
      break;
    case 'presidentReview.defendCoach':
      raw.push(['president', -2], ['coach', 4]);
      break;
    case 'presidentReview.acceptBlame':
      raw.push(['president', 4], ['fans', 1]);
      break;
    case 'presidentReview.blameCoach':
      raw.push(['president', 3], ['coach', -8], ['dressingRoom', -2]);
      break;
    case 'presidentReview.promiseSigning':
      raw.push(['president', 4], ['board', -2]);
      break;
    case 'playerMinutes.promise':
      raw.push(['morale', 10]);
      action = 'promise';
      break;
    case 'playerMinutes.allowLeave':
      raw.push(['morale', 4], ['agent', 4]);
      action = 'listPlayer';
      break;
    case 'playerMinutes.coachDecision':
      raw.push(['morale', -6], ['coach', 3], ['dressingRoom', -1]);
      break;
    case 'agentThreat.openRenewal':
      raw.push(['agent', 4]);
      action = 'openRenewal';
      break;
    case 'agentThreat.sellClient':
      raw.push(['agent', 3], ['morale', 2]);
      action = 'listPlayer';
      break;
    case 'agentThreat.notNow':
      raw.push(['agent', -6], ['morale', -5]);
      break;
    default:
      break;
  }
  return {
    effects: raw.map(([target, delta]) => ({ target, delta: target === 'morale' ? delta : scaled(delta, ctx.director[attributeFor(target)]) })),
    action,
  };
}
