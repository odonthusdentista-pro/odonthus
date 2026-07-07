-- ============================================================
-- CLÍNICA ODONTHUS — Schema Fase 1 (Agenda + Pacientes)
-- Supabase / PostgreSQL
-- Cole este arquivo inteiro no SQL Editor do Supabase e execute.
-- ============================================================

-- ------------------------------------------------------------
-- 1. TIPOS (ENUMS)
-- ------------------------------------------------------------
create type user_role as enum ('admin', 'dentista', 'recepcao');

create type agendamento_status as enum (
  'agendado',        -- criado, ainda não confirmado
  'confirmado',      -- paciente confirmou (ex.: via WhatsApp)
  'em_atendimento',  -- paciente na cadeira
  'concluido',       -- atendimento finalizado
  'faltou',          -- no-show
  'cancelado'        -- cancelado por qualquer parte
);

-- ------------------------------------------------------------
-- 2. PERFIS DE USUÁRIO (espelha auth.users)
-- ------------------------------------------------------------
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nome        text not null,
  role        user_role not null default 'recepcao',
  cro         text,                          -- registro do dentista (se aplicável)
  cor_agenda  text default '#1e3a8a',        -- cor dos blocos na agenda (azul Odonthus)
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

-- Cria o profile automaticamente quando um usuário é criado no Auth
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, nome)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', new.email));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ------------------------------------------------------------
-- 3. PACIENTES
-- ------------------------------------------------------------
create table pacientes (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  telefone        text,                      -- fixo/alternativo
  whatsapp        text,                      -- só dígitos com DDI, ex.: 5521999999999
  email           text,
  data_nascimento date,
  cpf             text unique,
  endereco        text,
  como_conheceu   text,                      -- indicação, Google, Instagram...
  observacoes     text,
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create index idx_pacientes_nome on pacientes using gin (to_tsvector('portuguese', nome));
create index idx_pacientes_whatsapp on pacientes (whatsapp);

-- ------------------------------------------------------------
-- 4. ANAMNESE (respostas flexíveis em JSONB)
-- ------------------------------------------------------------
create table anamneses (
  id           uuid primary key default gen_random_uuid(),
  paciente_id  uuid not null references pacientes(id) on delete cascade,
  respostas    jsonb not null default '{}'::jsonb,
  -- ex.: {"alergias": "penicilina", "diabetes": false, "gestante": false, ...}
  preenchida_por uuid references profiles(id),
  criado_em    timestamptz not null default now()
);

create index idx_anamneses_paciente on anamneses (paciente_id);

-- ------------------------------------------------------------
-- 5. AGENDAMENTOS
-- ------------------------------------------------------------
create table agendamentos (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references pacientes(id) on delete restrict,
  dentista_id   uuid not null references profiles(id),
  inicio        timestamptz not null,
  fim           timestamptz not null,
  cadeira       smallint not null default 1,
  status        agendamento_status not null default 'agendado',
  procedimento  text,                        -- ex.: "Avaliação", "Limpeza", "Restauração 36"
  observacoes   text,
  criado_por    uuid references profiles(id),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint fim_apos_inicio check (fim > inicio)
);

create index idx_agendamentos_inicio on agendamentos (inicio);
create index idx_agendamentos_dentista on agendamentos (dentista_id, inicio);
create index idx_agendamentos_paciente on agendamentos (paciente_id);

-- Impede dois agendamentos sobrepostos na mesma cadeira
-- (exceto cancelados e faltas)
create extension if not exists btree_gist;

alter table agendamentos add constraint sem_conflito_cadeira
  exclude using gist (
    cadeira with =,
    tstzrange(inicio, fim) with &&
  ) where (status not in ('cancelado', 'faltou'));

-- Impede o mesmo dentista em dois lugares ao mesmo tempo
alter table agendamentos add constraint sem_conflito_dentista
  exclude using gist (
    dentista_id with =,
    tstzrange(inicio, fim) with &&
  ) where (status not in ('cancelado', 'faltou'));

-- ------------------------------------------------------------
-- 6. LOG DE CONFIRMAÇÕES WHATSAPP (rastreio simples)
-- ------------------------------------------------------------
create table confirmacoes_whatsapp (
  id              uuid primary key default gen_random_uuid(),
  agendamento_id  uuid not null references agendamentos(id) on delete cascade,
  enviado_por     uuid references profiles(id),
  enviado_em      timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 7. CONFIGURAÇÕES DA CLÍNICA (chave/valor)
-- ------------------------------------------------------------
create table configuracoes (
  chave  text primary key,
  valor  jsonb not null
);

insert into configuracoes (chave, valor) values
  ('horario_funcionamento', '{"seg_sex": ["08:00","19:00"], "sab": ["08:00","13:00"], "dom": null}'),
  ('num_cadeiras', '2'),
  ('duracao_padrao_min', '30'),
  ('msg_confirmacao', '"Olá {nome}! Aqui é da Clínica Odonthus 🦷 Confirmando sua consulta dia {data} às {hora} com {dentista}. Podemos confirmar? Responda SIM para confirmar ou entre em contato para reagendar."');

-- ------------------------------------------------------------
-- 8. TRIGGER GENÉRICO DE atualizado_em
-- ------------------------------------------------------------
create or replace function set_atualizado_em()
returns trigger language plpgsql as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

create trigger trg_pacientes_updated before update on pacientes
  for each row execute function set_atualizado_em();

create trigger trg_agendamentos_updated before update on agendamentos
  for each row execute function set_atualizado_em();

-- ------------------------------------------------------------
-- 9. ROW LEVEL SECURITY
-- Regra geral: qualquer usuário autenticado e ATIVO da clínica
-- pode ler; escrita conforme papel.
-- ------------------------------------------------------------
alter table profiles enable row level security;
alter table pacientes enable row level security;
alter table anamneses enable row level security;
alter table agendamentos enable row level security;
alter table confirmacoes_whatsapp enable row level security;
alter table configuracoes enable row level security;

-- Helper: papel do usuário logado
create or replace function meu_role()
returns user_role
language sql stable security definer set search_path = public
as $$
  select role from profiles where id = auth.uid() and ativo = true;
$$;

-- PROFILES: todos leem, só admin edita (exceto o próprio nome)
create policy "profiles_select" on profiles
  for select to authenticated using (true);

create policy "profiles_update_self" on profiles
  for update to authenticated
  using (id = auth.uid() or meu_role() = 'admin')
  with check (id = auth.uid() or meu_role() = 'admin');

-- PACIENTES: todos os papéis leem e escrevem (recepção cadastra)
create policy "pacientes_select" on pacientes
  for select to authenticated using (meu_role() is not null);

create policy "pacientes_insert" on pacientes
  for insert to authenticated with check (meu_role() is not null);

create policy "pacientes_update" on pacientes
  for update to authenticated using (meu_role() is not null);

create policy "pacientes_delete" on pacientes
  for delete to authenticated using (meu_role() = 'admin');

-- ANAMNESES: leitura geral, escrita geral, exclusão só admin
create policy "anamneses_select" on anamneses
  for select to authenticated using (meu_role() is not null);

create policy "anamneses_insert" on anamneses
  for insert to authenticated with check (meu_role() is not null);

create policy "anamneses_delete" on anamneses
  for delete to authenticated using (meu_role() = 'admin');

-- AGENDAMENTOS: todos leem e escrevem; exclusão só admin
create policy "agendamentos_select" on agendamentos
  for select to authenticated using (meu_role() is not null);

create policy "agendamentos_insert" on agendamentos
  for insert to authenticated with check (meu_role() is not null);

create policy "agendamentos_update" on agendamentos
  for update to authenticated using (meu_role() is not null);

create policy "agendamentos_delete" on agendamentos
  for delete to authenticated using (meu_role() = 'admin');

-- CONFIRMAÇÕES: leitura e registro por todos
create policy "confirmacoes_select" on confirmacoes_whatsapp
  for select to authenticated using (meu_role() is not null);

create policy "confirmacoes_insert" on confirmacoes_whatsapp
  for insert to authenticated with check (meu_role() is not null);

-- CONFIGURAÇÕES: todos leem, só admin altera
create policy "config_select" on configuracoes
  for select to authenticated using (meu_role() is not null);

create policy "config_update" on configuracoes
  for update to authenticated using (meu_role() = 'admin');

-- ============================================================
-- FIM — Fase 1 pronta.
-- Próximo passo no Supabase:
-- 1. Authentication > Users > criar seu usuário admin
-- 2. Table Editor > profiles > mudar seu role para 'admin'
-- 3. Cadastrar os dentistas como usuários e ajustar role/cro/cor
-- ============================================================
