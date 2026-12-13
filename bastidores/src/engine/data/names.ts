/**
 * Bancos de nomes para o gerador de jogadores fictícios (Fases 0 a 4).
 * Combinações aleatórias de nomes e sobrenomes comuns, sem pessoas reais.
 */
import type { Rng } from '../core/rng';

export interface NamePool {
  readonly first: readonly string[];
  readonly last: readonly string[];
}

export const NAME_POOLS: Readonly<Record<string, NamePool>> = {
  BRA: {
    first: [
      'Adriano', 'Alan', 'Alex', 'Alisson', 'Anderson', 'André', 'Arthur', 'Bernardo', 'Breno', 'Bruno', 'Caio', 'Carlos',
      'Cauã', 'Cristiano', 'Daniel', 'Danilo', 'Davi', 'Diego', 'Douglas', 'Eduardo', 'Elias', 'Emerson', 'Enzo', 'Everton',
      'Fabiano', 'Fabrício', 'Felipe', 'Fernando', 'Gabriel', 'Gilberto', 'Guilherme', 'Gustavo', 'Heitor', 'Henrique',
      'Hugo', 'Igor', 'Ítalo', 'Jean', 'João', 'Jonas', 'Jorge', 'José', 'Juliano', 'Kaio', 'Kauã', 'Leandro', 'Léo',
      'Lucas', 'Luan', 'Luciano', 'Luiz', 'Marcelo', 'Marcos', 'Mateus', 'Maurício', 'Murilo', 'Nathan', 'Nicolas',
      'Otávio', 'Pablo', 'Paulo', 'Pedro', 'Rafael', 'Raul', 'Renan', 'Renato', 'Ricardo', 'Rodrigo', 'Rogério', 'Samuel',
      'Sérgio', 'Thiago', 'Tiago', 'Vinícius', 'Vítor', 'Wallace', 'Wellington', 'Wesley', 'William', 'Yago', 'Yuri',
    ],
    last: [
      'Almeida', 'Alves', 'Andrade', 'Antunes', 'Araújo', 'Barbosa', 'Barros', 'Batista', 'Borges', 'Braga', 'Brito',
      'Campos', 'Cardoso', 'Carvalho', 'Castro', 'Costa', 'Cruz', 'Dias', 'Duarte', 'Farias', 'Fernandes', 'Ferreira',
      'Freitas', 'Gomes', 'Gonçalves', 'Guimarães', 'Lima', 'Lopes', 'Macedo', 'Machado', 'Marques', 'Martins', 'Medeiros',
      'Melo', 'Mendes', 'Miranda', 'Monteiro', 'Moraes', 'Moreira', 'Moura', 'Nascimento', 'Neves', 'Nogueira', 'Nunes',
      'Oliveira', 'Pacheco', 'Pereira', 'Pinheiro', 'Pinto', 'Queiroz', 'Ramos', 'Reis', 'Ribeiro', 'Rocha', 'Rodrigues',
      'Sampaio', 'Santana', 'Santos', 'Siqueira', 'Silva', 'Silveira', 'Soares', 'Souza', 'Tavares', 'Teixeira', 'Vasconcelos',
      'Viana', 'Vieira',
    ],
  },
  ARG: {
    first: ['Agustín', 'Facundo', 'Federico', 'Franco', 'Gonzalo', 'Joaquín', 'Lautaro', 'Matías', 'Nahuel', 'Santiago', 'Tomás', 'Valentín'],
    last: ['Acosta', 'Benítez', 'Correa', 'Domínguez', 'Fernández', 'Giménez', 'Herrera', 'Ledesma', 'Medina', 'Molina', 'Romero', 'Sosa'],
  },
  URU: {
    first: ['Bruno', 'Diego', 'Federico', 'Gastón', 'Maximiliano', 'Nicolás', 'Rodrigo', 'Sebastián'],
    last: ['Arrascaeta', 'Cabrera', 'Cardozo', 'Ferreira', 'Olivera', 'Pereyra', 'Rodríguez', 'Viera'],
  },
  COL: {
    first: ['Andrés', 'Camilo', 'Cristian', 'Duván', 'Jhon', 'Juan', 'Sebastián', 'Yerry'],
    last: ['Arias', 'Borja', 'Cuesta', 'Díaz', 'Mina', 'Moreno', 'Murillo', 'Valencia'],
  },
  PAR: {
    first: ['Blas', 'Celso', 'Derlis', 'Fabián', 'Gustavo', 'Miguel', 'Óscar', 'Ramón'],
    last: ['Alonso', 'Báez', 'Cáceres', 'Galeano', 'Gómez', 'Ortiz', 'Riveros', 'Villalba'],
  },
  POR: {
    first: ['Afonso', 'Bernardo', 'Diogo', 'Duarte', 'Francisco', 'Gonçalo', 'Henrique', 'Martim', 'Nuno', 'Rafael', 'Rodrigo', 'Rui', 'Tiago', 'Tomás', 'Vasco'],
    last: ['Almeida', 'Carvalho', 'Correia', 'Costa', 'Fonseca', 'Lopes', 'Marques', 'Matos', 'Mendes', 'Moreira', 'Neves', 'Pinto', 'Rocha', 'Sequeira', 'Tavares'],
  },
  ENG: {
    first: ['Aaron', 'Adam', 'Alfie', 'Ben', 'Callum', 'Charlie', 'Connor', 'Dan', 'Elliot', 'Freddie', 'George', 'Harry', 'Jack', 'Jacob', 'Jake', 'James', 'Joe', 'Jordan', 'Kyle', 'Lewis', 'Liam', 'Luke', 'Max', 'Nathan', 'Oliver', 'Reece', 'Ryan', 'Sam', 'Tom', 'Tyler'],
    last: ['Allen', 'Baker', 'Bennett', 'Brooks', 'Carter', 'Clarke', 'Cole', 'Cooper', 'Davies', 'Edwards', 'Evans', 'Fletcher', 'Graham', 'Green', 'Hall', 'Harris', 'Hughes', 'Jackson', 'Johnson', 'King', 'Lewis', 'Mason', 'Mitchell', 'Parker', 'Phillips', 'Robinson', 'Shaw', 'Taylor', 'Turner', 'Walker', 'Ward', 'White', 'Wood', 'Wright', 'Young'],
  },
  ESP: {
    first: ['Adrián', 'Álvaro', 'Borja', 'Carlos', 'Dani', 'David', 'Diego', 'Fran', 'Hugo', 'Iker', 'Javi', 'Jorge', 'Marcos', 'Mario', 'Miguel', 'Pablo', 'Raúl', 'Sergio', 'Unai', 'Víctor'],
    last: ['Blanco', 'Castro', 'Delgado', 'Díaz', 'Fernández', 'García', 'Gil', 'González', 'Hernández', 'Iglesias', 'Jiménez', 'López', 'Martín', 'Molina', 'Moreno', 'Navarro', 'Ortega', 'Pérez', 'Ramos', 'Rubio', 'Ruiz', 'Sánchez', 'Serrano', 'Torres', 'Vidal'],
  },
  ITA: {
    first: ['Alessandro', 'Andrea', 'Antonio', 'Davide', 'Edoardo', 'Federico', 'Filippo', 'Francesco', 'Gabriele', 'Giacomo', 'Giorgio', 'Lorenzo', 'Luca', 'Marco', 'Matteo', 'Nicolò', 'Pietro', 'Riccardo', 'Simone', 'Tommaso'],
    last: ['Barbieri', 'Bianchi', 'Bruno', 'Caruso', 'Colombo', 'Conti', 'Costa', 'De Luca', 'Esposito', 'Ferrari', 'Fontana', 'Galli', 'Gallo', 'Greco', 'Lombardi', 'Mancini', 'Marino', 'Moretti', 'Ricci', 'Rinaldi', 'Romano', 'Russo', 'Santoro', 'Villa'],
  },
  GER: {
    first: ['Ben', 'David', 'Elias', 'Felix', 'Finn', 'Florian', 'Jan', 'Jonas', 'Julian', 'Kevin', 'Leon', 'Lukas', 'Marcel', 'Max', 'Moritz', 'Niklas', 'Noah', 'Paul', 'Philipp', 'Tim', 'Tobias'],
    last: ['Becker', 'Braun', 'Fischer', 'Hartmann', 'Hoffmann', 'Keller', 'Klein', 'Koch', 'Krüger', 'Lange', 'Meyer', 'Müller', 'Neumann', 'Richter', 'Schmidt', 'Schneider', 'Schulz', 'Schwarz', 'Wagner', 'Weber', 'Werner', 'Wolf', 'Zimmermann'],
  },
  FRA: {
    first: ['Adrien', 'Antoine', 'Arthur', 'Benjamin', 'Clément', 'Enzo', 'Florian', 'Hugo', 'Jules', 'Kylian', 'Louis', 'Lucas', 'Mathis', 'Maxime', 'Nathan', 'Nicolas', 'Quentin', 'Raphaël', 'Romain', 'Théo', 'Thomas', 'Yanis'],
    last: ['Bernard', 'Bonnet', 'Dubois', 'Durand', 'Fontaine', 'Fournier', 'Garnier', 'Girard', 'Lambert', 'Laurent', 'Lefebvre', 'Leroy', 'Martin', 'Mercier', 'Michel', 'Moreau', 'Petit', 'Richard', 'Robert', 'Roux', 'Simon', 'Thomas', 'Vincent'],
  },
  NED: {
    first: ['Bram', 'Daan', 'Jesse', 'Joey', 'Lars', 'Luuk', 'Milan', 'Ruben', 'Sem', 'Stijn', 'Thijs', 'Tim'],
    last: ['Bakker', 'de Boer', 'de Jong', 'de Vries', 'Dekker', 'Janssen', 'Jansen', 'Meijer', 'Mulder', 'Smit', 'Visser', 'van Dijk', 'van Leeuwen'],
  },
  BEL: {
    first: ['Arne', 'Bram', 'Dries', 'Jens', 'Kobe', 'Lander', 'Maxim', 'Noah', 'Robbe', 'Senne', 'Thibault', 'Wout'],
    last: ['Claes', 'Dubois', 'Goossens', 'Jacobs', 'Lambert', 'Maes', 'Mertens', 'Peeters', 'Wouters', 'Willems'],
  },
  CRO: {
    first: ['Ante', 'Ivan', 'Josip', 'Luka', 'Marko', 'Mateo', 'Nikola', 'Petar', 'Tomislav'],
    last: ['Babić', 'Horvat', 'Jurić', 'Knežević', 'Kovačević', 'Marić', 'Novak', 'Perić', 'Vuković'],
  },
  DEN: {
    first: ['Anders', 'Emil', 'Jonas', 'Kasper', 'Magnus', 'Mikkel', 'Oliver', 'Rasmus', 'Victor'],
    last: ['Andersen', 'Christensen', 'Hansen', 'Jensen', 'Larsen', 'Madsen', 'Nielsen', 'Pedersen', 'Sørensen'],
  },
  SEN: {
    first: ['Abdou', 'Cheikh', 'Ibrahima', 'Ismaïla', 'Mamadou', 'Moussa', 'Ousmane', 'Pape', 'Saliou'],
    last: ['Ba', 'Cissé', 'Diallo', 'Diatta', 'Diop', 'Faye', 'Gueye', 'Ndiaye', 'Sarr', 'Sow'],
  },
  CIV: {
    first: ['Franck', 'Ibrahim', 'Jean-Philippe', 'Lassina', 'Maxwel', 'Odilon', 'Serge', 'Wilfried', 'Yao'],
    last: ['Bamba', 'Coulibaly', 'Kamara', 'Koné', 'Kouassi', 'Kouadio', 'Touré', 'Traoré', 'Yao'],
  },
  MAR: {
    first: ['Achraf', 'Amine', 'Anass', 'Hakim', 'Ilias', 'Karim', 'Mehdi', 'Sofiane', 'Youssef'],
    last: ['Alaoui', 'Amrani', 'Benali', 'Bennani', 'El Idrissi', 'El Khannouss', 'Hamdi', 'Tazi', 'Ziani'],
  },
  NGA: {
    first: ['Ademola', 'Chidi', 'Emeka', 'Kelechi', 'Obinna', 'Samuel', 'Tobi', 'Victor', 'Wilfred'],
    last: ['Adeyemi', 'Balogun', 'Eze', 'Nwankwo', 'Okafor', 'Okonkwo', 'Onuachu', 'Osei', 'Uche'],
  },
};

/** Peso de cada nacionalidade nos elencos do Brasil. */
export const BRA_SQUAD_NATIONALITIES: readonly (readonly [string, number])[] = [
  ['BRA', 88],
  ['ARG', 4],
  ['URU', 3],
  ['COL', 3],
  ['PAR', 2],
];

type Weights = readonly (readonly [string, number])[];

/**
 * Peso de cada nacionalidade nos elencos por país da liga (Fase 5). O Brasil
 * usa `BRA_SQUAD_NATIONALITIES`, para não mudar os mundos já criados.
 */
export const SQUAD_NATIONALITIES: Readonly<Record<string, Weights>> = {
  BRA: BRA_SQUAD_NATIONALITIES,
  ENG: [['ENG', 40], ['FRA', 7], ['ESP', 5], ['POR', 5], ['BRA', 6], ['NED', 5], ['BEL', 4], ['GER', 3], ['DEN', 3], ['SEN', 3], ['CIV', 3], ['NGA', 4], ['ARG', 3], ['CRO', 2], ['MAR', 3], ['ITA', 2], ['COL', 2]],
  ESP: [['ESP', 62], ['FRA', 5], ['ARG', 6], ['BRA', 5], ['URU', 3], ['POR', 3], ['MAR', 4], ['SEN', 2], ['COL', 3], ['NED', 2], ['ITA', 2], ['CIV', 2], ['NGA', 1]],
  ITA: [['ITA', 50], ['FRA', 5], ['ESP', 4], ['ARG', 6], ['BRA', 6], ['NED', 3], ['BEL', 3], ['CRO', 4], ['DEN', 3], ['SEN', 3], ['NGA', 3], ['POR', 3], ['URU', 3], ['MAR', 2], ['COL', 2]],
  GER: [['GER', 55], ['FRA', 6], ['NED', 5], ['BEL', 3], ['DEN', 4], ['CRO', 4], ['ESP', 3], ['BRA', 3], ['CIV', 3], ['SEN', 2], ['NGA', 3], ['MAR', 3], ['ITA', 2], ['POR', 2], ['ENG', 2]],
  FRA: [['FRA', 60], ['SEN', 6], ['CIV', 6], ['MAR', 5], ['BEL', 3], ['BRA', 4], ['POR', 3], ['ESP', 2], ['NGA', 3], ['NED', 2], ['ITA', 2], ['ARG', 2], ['DEN', 2]],
};

/** Técnicos, funcionários e agentes: maioria do país, o resto de vizinhos. */
export const STAFF_NATIONALITIES: Readonly<Record<string, readonly string[]>> = {
  ENG: ['ENG', 'ENG', 'ENG', 'ESP', 'POR', 'GER', 'NED', 'ITA'],
  ESP: ['ESP', 'ESP', 'ESP', 'ESP', 'ARG', 'POR', 'ITA'],
  ITA: ['ITA', 'ITA', 'ITA', 'ITA', 'ARG', 'POR', 'ESP'],
  GER: ['GER', 'GER', 'GER', 'GER', 'NED', 'DEN', 'BEL'],
  FRA: ['FRA', 'FRA', 'FRA', 'FRA', 'BEL', 'POR', 'ESP'],
};

/** Países com ligas jogáveis no mundo real, para gente sem clube (livres, agentes). */
export const PLAYABLE_NATIONS = ['BRA', 'ENG', 'ESP', 'ITA', 'GER', 'FRA'] as const;

/**
 * Nacionalidade e banco de nomes de uma pessoa ligada a um país. Sem país ou
 * no Brasil, o sorteio é o mesmo das Fases 1 a 4 (os mundos antigos não mudam).
 */
export function personOrigin(rng: Rng, nation: string | undefined, homeShare: number): { nationality: string; pool: NamePool } {
  if (!nation || nation === 'BRA') {
    const nationality = rng.chance(homeShare) ? 'BRA' : rng.pick(['ARG', 'URU', 'POR'] as const);
    return { nationality, pool: NAME_POOLS[nationality === 'POR' ? 'BRA' : nationality] ?? (NAME_POOLS['BRA'] as NamePool) };
  }
  const nationality = rng.pick(STAFF_NATIONALITIES[nation] ?? [nation]);
  return { nationality, pool: NAME_POOLS[nationality] ?? (NAME_POOLS['BRA'] as NamePool) };
}

/** Marcas fictícias de patrocinadores (dados do mundo, não texto de interface). */
export const SPONSOR_BRANDS: readonly string[] = [
  'Banco Horizonte',
  'Vértice Seguros',
  'Aurora Telecom',
  'Nexo Pagamentos',
  'Construtora Pilar',
  'Laticínios Serra Alta',
  'Rápido Sul',
  'Farmácias Bem Viver',
  'Cervejaria Tropeiro',
  'Sigma Energia',
  'Lume Saúde',
  'Atlas Logística',
  'Mercado Vizinho',
  'Moinho Dourado',
  'Rota Seguros',
  'Brasa Combustíveis',
  'Cooperativa Campo Forte',
  'Onda Internet',
  'Doce Lar Imóveis',
  'Prisma Educação',
  'Clara Cosméticos',
  'Vale Verde Alimentos',
  'Ponte Crédito',
  'Estrada Pneus',
];

/** Fornecedoras fictícias de material esportivo. */
export const KIT_BRANDS: readonly string[] = ['Kanga Sport', 'Vento Esportes', 'Arco Athletic', 'Trilha Sports', 'Fibra', 'Ponta Pé', 'Grama Wear', 'Lince'];

/** Veículos fictícios de imprensa por país (dados do mundo). */
export const PRESS_OUTLETS: Readonly<Record<string, readonly string[]>> = {
  BRA: ['Jornal da Bola', 'Rádio Arquibancada', 'Portal Lance Livre', 'TV Placar', 'Blog do Vestiário', 'Gazeta do Torcedor'],
  ENG: ['The Terrace Times', 'Touchline Radio', 'Final Whistle', 'The Dugout Post', 'Matchday Daily'],
  ESP: ['Diario del Balón', 'Radio Grada', 'El Banquillo', 'Marcador Hoy', 'Tribuna Sport'],
  ITA: ['Gazzetta del Pallone', 'Radio Curva', 'La Panchina', 'Tuttogol', 'Corriere del Mister'],
  GER: ['Tribünen-Kurier', 'Radio Anstoß', 'Abseits Online', 'Die Kabine', 'Torjäger Zeitung'],
  FRA: ['Le Ballon Rond', 'Radio Tribune', 'Coup Franc', 'Le Vestiaire', 'Journal du Stade'],
};
