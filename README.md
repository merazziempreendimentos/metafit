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
- `METAFIT_CODIGO`: código de acesso digitado no app (Perfil → Configurar IA).
- `GEMINI_MODEL` (opcional): modelo da Gemini; padrão `gemini-flash-latest`.
