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
2. Nutrição: cardápio semanal com refeição livre, diário, foto do prato (Gemini API).
3. Mercado: lista de compras, leitura da NFC-e (QR Code + foto), ajuste do cardápio.
4. Treinos e acompanhamento: registros, Apple Watch via Atalho do iPhone, lembretes, relatório mensal com score.
5. Supabase (login, sincronizar casal, fotos) e convites a amigos.
