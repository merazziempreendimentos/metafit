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

export type RegistroMedidas = { data: string; pesoKg: number; medidas: Medidas }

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

export type Intensidade = 'leve' | 'moderada' | 'intensa'
export type ConfigEsporte = { vezesPorSemana: number; minutos: number; intensidade: Intensidade; dias?: string[]; horario?: string }

export type Treinos = {
  esportes?: Record<string, ConfigEsporte>
  modalidades: string[]
  outroEsporte?: string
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
  historicoMedidas?: RegistroMedidas[]
  metas?: Metas
  alimentacao?: Alimentacao
  treinos?: Treinos
  onboardingCompleto: boolean
  /** Ajuste fino da meta diária (kcal) pedido à IA, somado à meta calculada. */
  ajusteKcal?: number
}

export type RegistroDia = {
  data: string // YYYY-MM-DD
  aguaMl: number
  pesoKg?: number
}

export type Confianca = 'baixa' | 'media' | 'alta'

export type Refeicao = {
  id: string
  data: string
  hora: string
  tipo: string
  foto?: string
  descricao: string
  itens: { nome: string; porcao: string; kcal: number }[]
  kcal: number
  proteina: number
  carbo: number
  gordura: number
  confianca?: Confianca
  avaliacao?: string
  restoDoDia?: string
  dentroDoPlano: boolean
}

export type TreinoFeito = {
  id: string
  data: string
  modalidade: string
  minutos: number
  intensidade: 'leve' | 'moderada' | 'intensa'
  kcal: number
  foto?: string
  obs?: string
}

export type ItemRefeicao = { nome: string; quantidade: string; kcal: number }
export type RefeicaoPlano = { tipo: string; horario: string; itens: ItemRefeicao[]; kcal: number; livre: boolean }
export type DiaPlano = { dia: string; refeicoes: RefeicaoPlano[]; kcal: number; proteina: number; carbo: number; gordura: number }
export type ItemMercado = { categoria: string; item: string; quantidade: string; comprado?: boolean; /** Já tem em casa: não precisa comprar. */ temEmCasa?: boolean }

export type Cardapio = {
  geradoEm: string
  resumo: string
  dias: DiaPlano[]
  listaMercado: ItemMercado[]
  dicas: string[]
}

export type Compra = {
  id: string
  data: string
  loja?: string
  total?: number
  itens: { nome: string; quantidade: string; valor: number }[]
  faltaram: string[]
  foraDaLista: string[]
  besteiras: { item: string; orientacao: string }[]
  ajustesCardapio: string[]
  resumo: string
  paraDespensa?: { item: string; quantidade?: string; categoria?: string }[]
}

export type AvaliacaoCorpo = {
  data: string
  gorduraEstimada: number
  faixa: string
  confianca: Confianca
  pontosFortes: string[]
  focos: string[]
  comentario: string
  dicasFoto?: string
}

export type Coach = { data: string; titulo: string; mensagem: string; acoes: string[]; nota: number }

export type DadosPessoa = {
  refeicoes: Refeicao[]
  treinos: TreinoFeito[]
  cardapio?: Cardapio
  compras: Compra[]
  avaliacoes: AvaliacaoCorpo[]
  coach?: Coach
  relatorios?: Record<string, RelatorioIA> // por mês (AAAA-MM)
  chat?: MsgChat[]
  /** O que o coach aprendeu sobre a rotina e as preferências da pessoa. */
  memoria?: string[]
  /** Resto do dia replanejado pelo coach (vale só na data indicada). */
  ajusteDia?: AjusteDia
}

export type AjusteDia = { data: string; motivo: string; refeicoes: RefeicaoPlano[] }

export type MsgChat = {
  id: string
  de: 'eu' | 'coach'
  texto: string
  em: number
  fotos?: string[]
  /** O que o coach registrou a partir desta mensagem (para poder desfazer). */
  registros?: { tipo: 'refeicao' | 'treino' | 'agua'; id?: string; ml?: number; rotulo: string; desfeito?: boolean }[]
  erro?: boolean
}

export type RelatorioIA = { titulo: string; resumo: string; destaques: string[]; melhorar: string[]; metasProximoMes: string[]; mensagemCasal: string }

export type Estado = {
  perfis: Perfil[]
  ativoId?: string
  registros: Record<string, RegistroDia[]> // por perfil
  dados?: Record<string, DadosPessoa> // por perfil
  /** Código antigo da casa (antes das contas). Só serve para levar os dados ao criar a conta. */
  codigoIA?: string
  /** Conta logada neste aparelho. */
  sessao?: Sessao
  versoes?: Record<string, number> // última alteração local de cada pessoa (ms)
  cardapioCasa?: CardapioCasa
  sincronizadoEm?: number
  /** Última alteração (ms), para comparar com a cópia guardada na nuvem. */
  salvoEm?: number
}

export type PorcaoPessoa = { itens: ItemRefeicao[]; kcal: number }
export type RefeicaoCasa = { tipo: string; horario: string; juntos: boolean; livre: boolean; porPessoa: Record<string, PorcaoPessoa> }
export type DiaCasa = { dia: string; refeicoes: RefeicaoCasa[]; totais: Record<string, { kcal: number; proteina: number; carbo: number; gordura: number }> }

/** Cardápio da casa: refeições em conjunto com a porção de cada um e lista de mercado somada. */
export type CardapioCasa = {
  geradoEm: string
  atualizadoEm: number
  pessoas: { id: string; nome: string }[]
  refeicoesJuntos: string[]
  resumo: string
  dias: DiaCasa[]
  listaMercado: (ItemMercado & { detalhe?: string })[]
  dicas: string[]
  receitas?: Receitas
  /** O que a casa tem agora (compras feitas, conferidas pela nota ou marcadas como "tenho em casa"). */
  despensa?: ItemDespensa[]
}

export type ItemDespensa = { item: string; quantidade?: string; categoria?: string; em: string }

export type Receitas = {
  marmitas: { nome: string; quando: string; rendimento: string; ingredientes: string[]; passos: string[]; armazenamento: string }[]
  receitas: { prato: string; tempo: string; ingredientes: string[]; passos: string[]; dica: string }[]
}

/** O que cada celular manda para a casa (sem fotos, que ficam só no aparelho). */
export type PessoaSync = { id: string; atualizadoEm: number; perfil: Perfil; dados: DadosPessoa; registros: RegistroDia[] }

export type UsuarioApp = { id: string; email: string; nome: string; perfilId: string; casaId: string; admin?: boolean; criadoEm: number }
export type CasaResumo = { id: string; convite?: string; membros: { nome: string; perfilId: string }[] }
export type Sessao = { token: string; usuario: UsuarioApp; casa?: CasaResumo }
