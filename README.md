# Gestão Sala de Aula Web — Microlins Potirendaba

Aplicação Web para gestão em tempo real do **Mapa de Aula**, vagas por turno, reposições, atributos de alunos e preparação modular para controle mensal de faltas e alertas pedagógicos.

- **Stack:** Next.js 15 (`output: 'export'`), React 19, TypeScript, Tailwind CSS, Lucide Icons, Supabase (PostgreSQL + Realtime), SheetJS (`xlsx` / `xlsx-js-style`), Vitest.
- **Publicação:** GitHub Pages via `.github/workflows/deploy.yml`.
- **Keep-Alive do Supabase:** `.github/workflows/keep-supabase-alive.yml` executa ping leve a cada 3 dias (`0 9 */3 * *`) para impedir pausa por inatividade no plano gratuito.

---

## Como Ativar pela Primeira Vez

### 1. Aplicar a Migration SQL no Supabase (uma única vez)
1. Acesse o SQL Editor do projeto Microlins (`https://supabase.com/dashboard/project/apfcbkucxjcleqxarlmv/sql/new`).
2. Copie e execute o arquivo [`supabase/migrations/20261127_sala_aula_schema.sql`](supabase/migrations/20261127_sala_aula_schema.sql).
   - Todas as tabelas criadas usam o prefixo isolado **`sala_*`**, sem afetar `Gestão de Apostilas`, `Sistema de Fichas Web` ou `Gestão Financeira`.

### 2. Rodar Localmente
```bash
npm install --legacy-peer-deps
npm run dev
```
Acesse `http://localhost:3000`.

### 3. Importar a Planilha Atual do Google Sheets
1. No Google Sheets (**Gestão Sala Dinâmico - Potirendaba**), clique em **Arquivo → Fazer download → Microsoft Excel (.xlsx)**.
2. No sistema Web, abra **Importar Sheets**, envie o arquivo `.xlsx`, confira a pré-visualização auditável e clique em **Confirmar Importação no Supabase**.

---

## Comandos de Verificação
```bash
npm run typecheck
npm test
npm run build:win   # Windows (usa patch-readlink.js)
npm run build       # Linux / GitHub Actions
```
