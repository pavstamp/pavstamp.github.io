/**
 * Bancos de nomes para o gerador de jogadores fictícios (Fases 0 a 4).
 * Combinações aleatórias de nomes e sobrenomes comuns, sem pessoas reais.
 */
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
};

/** Peso de cada nacionalidade nos elencos do Brasil. */
export const BRA_SQUAD_NATIONALITIES: readonly (readonly [string, number])[] = [
  ['BRA', 88],
  ['ARG', 4],
  ['URU', 3],
  ['COL', 3],
  ['PAR', 2],
];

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
