export type Sexo = 'M' | 'F'

export type Medidas = {
  pescoco?: number
  ombros?: number
  peito?: number
  bracoRelaxado?: number
  cintura?: number
  abdomen?: number
  quadril?: number
  coxa?: number
  panturrilha?: number
}

export type FotoRegistro = { data: string; frente?: string; lado?: string; costas?: string }

export type Objetivo = 'emagrecer' | 'manter' | 'ganhar_massa' | 'recomposicao'

export type Metas = {
  objetivo: Objetivo
  pesoAlvo?: number
  prazoSemanas?: number
  focoCorpo: string[]
  motivacao?: string
}

export type Alimentacao = {
  naoAbreMao: string
  dificilFicarSem: string
  jejumHoras: number
  refeicoesPorDia: number
  rotina: string
  alcool: 'nao' | 'social' | 'semanal' | 'frequente'
  doce: 'raro' | 'semanal' | 'diario'
  restricoes: string
  naoGosta: string
  cozinha: 'nao' | 'as_vezes' | 'sempre'
}

export type Treinos = {
  modalidades: string[]
  diasPorSemana: number
  minutosPorTreino: number
  intensidade: 'leve' | 'moderada' | 'intensa'
  usaAppleWatch: boolean
  passosDia?: number
  trabalho: 'sentado' | 'misto' | 'em_pe'
  lesoes: string
}

export type Perfil = {
  id: string
  nome: string
  sexo: Sexo
  nascimento: string
  alturaCm: number
  pesoKg: number
  medidas: Medidas
  fotos: FotoRegistro[]
  metas?: Metas
  alimentacao?: Alimentacao
  treinos?: Treinos
  onboardingCompleto: boolean
}

export type RegistroDia = {
  data: string // YYYY-MM-DD
  aguaMl: number
  pesoKg?: number
}

export type Estado = {
  perfis: Perfil[]
  ativoId?: string
  registros: Record<string, RegistroDia[]> // por perfil
}
