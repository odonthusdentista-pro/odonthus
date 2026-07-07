# Clínica Odonthus — App de Gestão (Fase 1)

PWA de gestão da clínica: **agenda por cadeira**, **pacientes** e **confirmação via WhatsApp**.
Stack: React + Vite + Supabase. Deploy recomendado: Vercel.

## Subindo do zero

### 1. Banco (Supabase)
1. Crie um projeto em https://supabase.com (plano free atende)
2. SQL Editor → cole e execute o arquivo `odonthus_schema_fase1.sql`
3. Authentication → Users → **Add user** → crie seu usuário (e-mail + senha)
4. Table Editor → `profiles` → mude seu `role` para `admin`
5. Cadastre os dentistas como usuários e ajuste `role = dentista`, `cro` e `cor_agenda` de cada um

### 2. App local
```bash
npm install
cp .env.example .env   # preencha com URL e anon key do Supabase (Settings > API)
npm run dev
```

### 3. Deploy (Vercel)
1. Suba a pasta para um repositório no GitHub
2. Vercel → New Project → importe o repositório (framework: Vite)
3. Em Environment Variables, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`
4. Nomeie o projeto **odonthus** para ganhar a URL `odonthus.vercel.app`
5. Gere o QR de acesso com o `gerador_qr_odonthus.html` apontando para essa URL

### 4. Instalar como app no celular
Abra a URL no navegador do celular → menu → **Adicionar à tela inicial**.
O ícone do dente Odonthus aparece como um app nativo.

## Estrutura
- `src/pages/Agenda.jsx` — grade diária por cadeira (2), filtro por dentista, status, WhatsApp
- `src/pages/Pacientes.jsx` — busca, cadastro, edição, arquivamento
- `src/pages/Login.jsx` — autenticação Supabase
- `public/icons/` — identidade visual (PWA)

## Próximas fases
- **Fase 2:** odontograma interativo + orçamentos/planos de tratamento em PDF
- **Fase 3:** financeiro (contas a receber, fluxo de caixa, comissões)
