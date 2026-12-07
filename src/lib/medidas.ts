import type { Medidas, Sexo } from './types'

export type InfoMedida = {
  chave: keyof Medidas
  nome: string
  onde: string
  dica?: string
  obrigatoria?: Sexo[]
}

export const DICAS_GERAIS = [
  'Meça de manhã, em jejum, depois de ir ao banheiro.',
  'Use a fita direto na pele, rente mas sem apertar (ela não deve marcar a pele).',
  'Fique em pé, relaxado, com os pés juntos e respirando normalmente.',
  'Mantenha a fita paralela ao chão. Peça ajuda: um mede o outro!',
  'Meça sempre do lado direito e repita a cada 2 a 4 semanas.',
]

export const MEDIDAS: InfoMedida[] = [
  { chave: 'pescoco', nome: 'Pescoço', onde: 'Logo abaixo do pomo de Adão (gogó), com a fita levemente inclinada para baixo na frente.', dica: 'Não encolha o pescoço nem olhe para baixo.', obrigatoria: ['M', 'F'] },
  { chave: 'ombros', nome: 'Ombros', onde: 'Na parte mais larga dos ombros, passando pelo ponto mais saliente dos dois lados.' },
  { chave: 'peito', nome: 'Peito / Busto', onde: 'Na altura dos mamilos (homens) ou na parte mais volumosa do busto (mulheres), passando sob as axilas.', dica: 'Meça ao final de uma expiração normal.' },
  { chave: 'bracoRelaxado', nome: 'Braço', onde: 'No ponto médio entre o ombro e o cotovelo, com o braço relaxado ao lado do corpo.' },
  { chave: 'cintura', nome: 'Cintura', onde: 'Homens: na altura do umbigo. Mulheres: na parte mais fina do tronco, entre a última costela e o umbigo.', dica: 'Não encolha a barriga.', obrigatoria: ['M', 'F'] },
  { chave: 'abdomen', nome: 'Abdômen', onde: 'Dois dedos abaixo do umbigo, na parte mais saliente da barriga.' },
  { chave: 'quadril', nome: 'Quadril', onde: 'Na parte mais saliente do bumbum, com os pés juntos.', obrigatoria: ['F'] },
  { chave: 'coxa', nome: 'Coxa', onde: 'Logo abaixo da dobra do bumbum, na parte mais grossa da coxa, com o peso distribuído nas duas pernas.' },
  { chave: 'panturrilha', nome: 'Panturrilha', onde: 'Na parte mais grossa da panturrilha, em pé.' },
]

export const DICAS_FOTOS = [
  'Mesmo lugar, mesma luz e mesma distância (uns 2 metros) em todas as fotos.',
  'Roupa justa ou de banho, para dar para ver o contorno do corpo.',
  'Celular na altura do peito, de preferência com temporizador ou alguém tirando.',
  'Três poses: frente, lado (perfil direito) e costas, braços levemente afastados.',
  'Corpo relaxado, sem contrair nem encolher a barriga.',
]
