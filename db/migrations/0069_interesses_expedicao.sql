-- 0069_interesses_expedicao.sql
-- "Quero" da retrospectiva no Portal do Viajante: o viajante marca interesse numa
-- expedição aberta. Cada interesse vira UM card no Bitrix (funil Relacionamento),
-- via n8n. A tabela guarda o interesse e evita card duplicado (unique cpf+expedição).
create table if not exists interesses_expedicao (
  id uuid primary key default gen_random_uuid(),
  cpf text not null,
  expedicao_id uuid not null references expedicoes(id) on delete cascade,
  origem text not null default 'retrospectiva',
  enviado_bitrix boolean not null default false,
  enviado_em timestamptz,
  created_at timestamptz not null default now(),
  unique (cpf, expedicao_id)
);
alter table interesses_expedicao enable row level security;
drop policy if exists interesses_expedicao_leitura on interesses_expedicao;
create policy interesses_expedicao_leitura on interesses_expedicao
  for select to authenticated using (true);
