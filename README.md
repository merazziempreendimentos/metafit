# MetaFit

App web instalável (PWA) de nutrição, treinos e metas para o casal.

## Rodar
```
npm install
npm run dev
```

## Instalar no iPhone
Abra o endereço publicado no Safari → Compartilhar → "Adicionar à Tela de Início".

## Fases
1. Perfil: cadastro, medidas com instruções, fotos, metas, questionários, cálculos (TMB, gasto, macros, água, gordura pela fita). **(base pronta, dados locais)**
2. IA (Gemini, via função no Netlify): foto do prato, cardápio semanal com refeição livre, lista de mercado, leitura da nota fiscal, estimativa de gordura por foto, coach diário e pendências. **(feito)**
3. Lembretes por notificação (push) e relatório mensal com score.
4. Apple Watch via Atalho do iPhone.
5. Supabase (login, sincronizar casal, fotos) e convites a amigos.

## Configuração da IA (Netlify → Project configuration → Environment variables)
Motor principal: **Claude**, pelo AI Gateway do Netlify (sem chave: o Netlify injeta `ANTHROPIC_API_KEY`/`ANTHROPIC_BASE_URL` e cobra em créditos da conta). Rápido: `claude-haiku-5-5`; cardápio/receitas: `claude-sonnet-5-5` (troque com `CLAUDE_MODELO` e `CLAUDE_MODELO_LONGO`). Se o Claude falhar, usa a Gemini abaixo como reserva.
- `GEMINI_API_KEY`: chave criada em aistudio.google.com (marcar como secreta). Nunca colocar no código: o repositório é público.
- `METAFIT_CODIGO`: código antigo da casa (antes das contas). Só serve para quem já usava o app levar os dados para a casa original ao criar a conta.
- `METAFIT_LIMITE_IA` (opcional): análises de IA por conta por dia (padrão 30; o administrador tem 200).

### Contas
Login por e-mail e senha (`/api/conta/*`, `netlify/lib/conta.mts`), com senhas em scrypt e sessões no Netlify Blobs (loja `contas`). A primeira conta criada é a administradora (vê as contas e cria senha nova para quem esqueceu). Cada conta tem um perfil e pertence a uma casa; quem entra com o código de convite divide cardápio e mercado. Dados da casa na loja `casa`, com o prefixo `c/<casaId>/` (a casa original usa as chaves antigas, sem prefixo).
- `GEMINI_MODEL` (opcional): modelo da Gemini; padrão `gemini-flash-latest`.
