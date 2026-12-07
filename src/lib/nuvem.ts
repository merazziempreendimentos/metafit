import { acoes, aoSalvar, estadoAtual } from './store'
import { caber, colecaoPessoal } from './claude'
import type { DadosPessoa, Estado, Perfil } from './types'

/**
 * Dentro do Claude, o estado fica no banco privado do artefato (data/users/<id>), para
 * não se perder quando o navegador limpar o armazenamento local. Fotos grandes ficam
 * só no aparelho; o resto vai para a nuvem.
 */
const escritos: Record<string, string> = {}
let pronto = false
let timer: ReturnType<typeof setTimeout> | undefined
let gravando = false
let pendente = false

const semFotosPerfil = (p: Perfil): Perfil => ({ ...p, fotos: p.fotos.map((f) => ({ data: f.data })) })

function semFotosDados(d: DadosPessoa): DadosPessoa {
  return {
    ...d,
    refeicoes: d.refeicoes.map((r) => ({ ...r, foto: undefined })),
    treinos: d.treinos.map((t) => ({ ...t, foto: undefined })),
    chat: d.chat?.map((m) => ({ ...m, fotos: undefined })),
  }
}

function documentos(e: Estado): Record<string, Record<string, unknown>> {
  const docs: Record<string, Record<string, unknown>> = {
    base: caber({
      versao: 1,
      salvoEm: e.salvoEm ?? Date.now(),
      ativoId: e.ativoId ?? null,
      perfis: e.perfis.map(semFotosPerfil),
      registros: Object.fromEntries(Object.entries(e.registros).map(([k, v]) => [k, v.slice(-120)])),
      cardapioCasa: e.cardapioCasa ?? null,
    }, []),
  }
  for (const p of e.perfis) {
    const d = e.dados?.[p.id]
    if (d) docs[`p-${p.id}`] = caber(JSON.parse(JSON.stringify(semFotosDados(d))) as Record<string, unknown>, ['refeicoes', 'treinos', 'chat', 'compras', 'avaliacoes'])
  }
  return docs
}

/** Junta o que veio da nuvem com as fotos que estão neste aparelho. */
function juntar(local: Estado, base: Record<string, unknown>, dados: Record<string, DadosPessoa>): Estado {
  const perfis = (base.perfis as Perfil[]).map((p) => {
    const l = local.perfis.find((x) => x.id === p.id)
    return { ...p, fotos: l?.fotos.length ? l.fotos : p.fotos }
  })
  const todosDados: Record<string, DadosPessoa> = {}
  for (const [id, d] of Object.entries(dados)) {
    const l = local.dados?.[id]
    const fr = new Map(l?.refeicoes.map((x) => [x.id, x.foto]) ?? [])
    const ft = new Map(l?.treinos.map((x) => [x.id, x.foto]) ?? [])
    const fc = new Map(l?.chat?.map((x) => [x.id, x.fotos]) ?? [])
    todosDados[id] = {
      ...d,
      refeicoes: d.refeicoes.map((x) => ({ ...x, foto: fr.get(x.id) })),
      treinos: d.treinos.map((x) => ({ ...x, foto: ft.get(x.id) })),
      chat: d.chat?.map((x) => ({ ...x, fotos: fc.get(x.id) })),
    }
  }
  return {
    ...local,
    perfis,
    ativoId: (base.ativoId as string | null) ?? perfis[0]?.id,
    registros: (base.registros as Estado['registros']) ?? {},
    cardapioCasa: (base.cardapioCasa as Estado['cardapioCasa']) ?? undefined,
    dados: todosDados,
    salvoEm: base.salvoEm as number,
  }
}

async function gravar() {
  if (gravando) { pendente = true; return }
  const col = await colecaoPessoal()
  if (!col) return
  gravando = true
  try {
    const docs = documentos(estadoAtual())
    for (const [id, doc] of Object.entries(docs)) {
      const texto = JSON.stringify(doc)
      if (escritos[id] === texto) continue
      await col.doc(id).set(doc)
      escritos[id] = texto
    }
  } catch (e) {
    console.warn('Não consegui guardar na nuvem do Claude', e)
  } finally {
    gravando = false
    if (pendente) { pendente = false; agendar() }
  }
}

function agendar() {
  if (!pronto) return
  clearTimeout(timer)
  timer = setTimeout(gravar, 1500)
}

export async function iniciarNuvem() {
  const col = await colecaoPessoal()
  if (!col) return
  try {
    const base = await col.doc('base').get()
    const b = base.exists ? base.data() : undefined
    const local = estadoAtual()
    if (b && Array.isArray(b.perfis) && ((b.salvoEm as number) ?? 0) > (local.salvoEm ?? 0)) {
      const dados: Record<string, DadosPessoa> = {}
      for (const p of b.perfis as Perfil[]) {
        const s = await col.doc(`p-${p.id}`).get()
        if (s.exists) dados[p.id] = s.data() as unknown as DadosPessoa
      }
      acoes.carregarNuvem(juntar(local, b, dados))
      Object.assign(escritos, Object.fromEntries(Object.entries(documentos(estadoAtual())).map(([k, v]) => [k, JSON.stringify(v)])))
    }
  } catch (e) {
    console.warn('Não consegui ler a nuvem do Claude', e)
  }
  pronto = true
  aoSalvar(agendar)
  agendar()
}
