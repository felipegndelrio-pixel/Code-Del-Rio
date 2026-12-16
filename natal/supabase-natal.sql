-- =====================================================================
-- Natal Del Rio 2026 — banco do mural ao vivo (Supabase)
--
-- COMO USAR
--   1. Crie um projeto Supabase NOVO e exclusivo para a festa
--      (não use o banco de produção de nenhum sistema).
--   2. Abra SQL Editor → New query, cole este arquivo inteiro e clique em Run.
--   3. O resultado final mostra o CÓDIGO DA SALA e o PIN DE MODERAÇÃO.
--      Guarde os dois: o notebook da TV vai pedir.
--
-- O QUE ESTE ARQUIVO FAZ
--   • Cria 3 tabelas (config, pessoas, posts) SEM acesso direto da internet.
--   • Tudo passa por 5 funções que conferem o código da sala, o tamanho dos
--     textos e um limite de envios por pessoa.
--   • Cria o bucket público "natal-fotos" (só JPEG, até 6 MB) e só aceita
--     envio de fotos dentro da pasta da sala (inclui a foto de perfil, opcional,
--     que vira a bola da árvore na TV e aparece no cartão).
--   • Pode ser rodado de novo sem perder dados (o código e o PIN se mantêm).
--
-- DEPOIS DA FESTA (LGPD): baixe o álbum pela página (?modo=album) e apague
-- o projeto inteiro em Settings → General → Delete project.
-- =====================================================================

-- ---------- Tabelas -------------------------------------------------------
create table if not exists public.natal_config (
  chave text primary key,
  valor text not null
);

insert into public.natal_config (chave, valor)
values ('sala', substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
on conflict (chave) do nothing;

insert into public.natal_config (chave, valor)
values ('pin', lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0'))
on conflict (chave) do nothing;

create table if not exists public.natal_pessoas (
  id bigint generated always as identity primary key,
  token text not null unique check (char_length(token) between 16 and 64),
  nome text not null check (char_length(nome) between 1 and 40),
  sobrenome text not null default '' check (char_length(sobrenome) <= 60),
  emoji text not null default '🎄' check (char_length(emoji) <= 16),
  origens text[] not null default '{}' check (coalesce(array_length(origens, 1), 0) <= 6),
  oculto boolean not null default false,
  criado timestamptz not null default now(),
  atualizado timestamptz not null default now()
);

-- Foto de perfil (opcional): caminho no Storage, sempre dentro da pasta da sala e com nome a-….jpg.
-- Em um banco de versão anterior isto só acrescenta a coluna; pode rodar quantas vezes quiser.
alter table public.natal_pessoas add column if not exists avatar text;
alter table public.natal_pessoas drop constraint if exists natal_pessoas_avatar_check;
alter table public.natal_pessoas add constraint natal_pessoas_avatar_check
  check (avatar is null or avatar ~ '^[a-z0-9]+/a-[a-z0-9-]{8,64}\.jpg$');

create table if not exists public.natal_posts (
  id bigint generated always as identity primary key,
  pessoa_id bigint not null references public.natal_pessoas (id) on delete cascade,
  tipo text not null check (tipo in ('mensagem', 'foto', 'palavra', 'quiz', 'memoria', 'retro_bom', 'retro_manter', 'retro_mudar')),
  autor text not null check (char_length(autor) between 1 and 101),
  emoji text not null default '🎄',
  texto text not null default '' check (char_length(texto) <= 400),
  foto text check (foto is null or foto ~ '^[a-z0-9]+/[a-z0-9-]{8,64}\.jpg$'),
  pontos int check (pontos is null or pontos between 0 and 10000),
  oculto boolean not null default false,
  criado timestamptz not null default now(),
  atualizado timestamptz not null default now()
);

-- Atualização de uma versão anterior (sem a retrospectiva): troca a regra dos tipos aceitos.
-- Em um banco novo isso não muda nada; pode rodar quantas vezes quiser.
alter table public.natal_posts drop constraint if exists natal_posts_tipo_check;
alter table public.natal_posts add constraint natal_posts_tipo_check
  check (tipo in ('mensagem', 'foto', 'palavra', 'quiz', 'memoria', 'retro_bom', 'retro_manter', 'retro_mudar'));

create index if not exists natal_posts_atualizado on public.natal_posts (atualizado);
create index if not exists natal_posts_pessoa on public.natal_posts (pessoa_id, criado);
create index if not exists natal_pessoas_atualizado on public.natal_pessoas (atualizado);

-- Sem acesso direto: RLS ligado, nenhuma policy e nenhum privilégio para a API.
alter table public.natal_config enable row level security;
alter table public.natal_pessoas enable row level security;
alter table public.natal_posts enable row level security;
revoke all on public.natal_config, public.natal_pessoas, public.natal_posts from anon, authenticated;

-- ---------- Funções internas ---------------------------------------------
create or replace function public.natal_sala_valida(p_sala text)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_sala, '') <> ''
     and exists (select 1 from natal_config where chave = 'sala' and valor = p_sala);
$$;

create or replace function public._natal_conferir_sala(p_sala text)
returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not natal_sala_valida(p_sala) then
    raise exception 'Código da sala inválido' using errcode = '28000';
  end if;
end $$;

-- ---------- API (chamada pela página) ------------------------------------

-- Tudo o que mudou desde p_desde (com 5 s de folga). Posts ocultos voltam sem conteúdo.
create or replace function public.natal_sync(p_sala text, p_desde timestamptz default null)
returns json
language plpgsql stable security definer set search_path = public as $$
declare
  v json;
begin
  perform _natal_conferir_sala(p_sala);
  select json_build_object(
    'agora', now(),
    'pessoas', coalesce((
      select json_agg(x order by x.atualizado) from (
        select id, nome, sobrenome, emoji, avatar, origens, oculto, criado, atualizado
        from natal_pessoas
        where p_desde is null or atualizado > p_desde - interval '5 seconds'
        order by atualizado
        limit 1000
      ) x), '[]'::json),
    'posts', coalesce((
      select json_agg(x order by x.atualizado) from (
        select id, pessoa_id, tipo, autor, emoji,
               case when oculto then '' else texto end as texto,
               case when oculto then null else foto end as foto,
               pontos, oculto, criado, atualizado
        from natal_posts
        where p_desde is null or atualizado > p_desde - interval '5 seconds'
        order by atualizado
        limit 2000
      ) x), '[]'::json)
  ) into v;
  return v;
end $$;

-- Entra (ou atualiza o próprio cadastro) na festa.
-- p_avatar: null mantém a foto atual; '' tira a foto; um caminho a-….jpg da sala troca a foto.
-- (Versão anterior tinha 6 parâmetros: sai, para a chamada não ficar ambígua.)
drop function if exists public.natal_entrar(text, text, text, text, text, text[]);
create or replace function public.natal_entrar(
  p_sala text, p_token text, p_nome text, p_sobrenome text default '',
  p_emoji text default '🎄', p_origens text[] default '{}', p_avatar text default null
)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id bigint;
  v_at timestamptz;
begin
  perform _natal_conferir_sala(p_sala);
  if p_token is null or char_length(p_token) not between 16 and 64 then
    raise exception 'Identificação do aparelho inválida';
  end if;
  if coalesce(btrim(p_nome), '') = '' then
    raise exception 'Digite seu nome';
  end if;
  if not exists (select 1 from natal_pessoas where token = p_token)
     and (select count(*) from natal_pessoas) >= 300 then
    raise exception 'A festa atingiu o limite de 300 pessoas';
  end if;
  if coalesce(p_avatar, '') <> '' and p_avatar !~ ('^' || p_sala || '/a-[a-z0-9-]{8,64}\.jpg$') then
    raise exception 'Foto de perfil inválida';
  end if;

  insert into natal_pessoas (token, nome, sobrenome, emoji, origens, avatar)
  values (
    p_token,
    left(btrim(p_nome), 40),
    left(btrim(coalesce(p_sobrenome, '')), 60),
    left(coalesce(nullif(btrim(p_emoji), ''), '🎄'), 16),
    coalesce((select array_agg(left(o, 4)) from (select unnest(p_origens) o limit 6) t), '{}'),
    nullif(p_avatar, '')
  )
  on conflict (token) do update
    set nome = excluded.nome,
        sobrenome = excluded.sobrenome,
        emoji = excluded.emoji,
        origens = excluded.origens,
        avatar = case when p_avatar is null then natal_pessoas.avatar else nullif(p_avatar, '') end,
        atualizado = now()
  returning id, atualizado into v_id, v_at;

  -- Mantém nome e enfeite dos posts antigos em dia.
  update natal_posts
     set autor = left(btrim(nome_sobrenome), 101), emoji = e, atualizado = now()
    from (select btrim(nome || ' ' || sobrenome) as nome_sobrenome, emoji as e from natal_pessoas where id = v_id) p
   where pessoa_id = v_id and (autor <> left(btrim(nome_sobrenome), 101) or emoji <> e);

  return json_build_object('id', v_id, 'atualizado', v_at);
end $$;

-- Publica foto, recado, palavra, memória ou placar do quiz.
create or replace function public.natal_postar(
  p_sala text, p_token text, p_tipo text, p_texto text default '',
  p_foto text default null, p_pontos int default null
)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_p natal_pessoas;
  v_id bigint;
  v_at timestamptz;
  v_recentes int;
  v_total int;
  v_max int;
  v_texto text := btrim(coalesce(p_texto, ''));
begin
  perform _natal_conferir_sala(p_sala);
  select * into v_p from natal_pessoas where token = p_token;
  if not found then
    raise exception 'Entre na festa antes de enviar';
  end if;
  if v_p.oculto then
    raise exception 'Envio bloqueado pela moderação';
  end if;
  if p_tipo not in ('mensagem', 'foto', 'palavra', 'quiz', 'memoria', 'retro_bom', 'retro_manter', 'retro_mudar') then
    raise exception 'Tipo de envio inválido';
  end if;

  v_max := case p_tipo when 'palavra' then 24 when 'quiz' then 20 when 'foto' then 140
                       when 'memoria' then 400 when 'retro_bom' then 200 when 'retro_manter' then 200
                       when 'retro_mudar' then 200 else 280 end;
  if char_length(v_texto) > v_max then
    raise exception 'Texto longo demais (máximo % caracteres)', v_max;
  end if;
  if p_tipo in ('mensagem', 'palavra', 'memoria', 'retro_bom', 'retro_manter', 'retro_mudar') and v_texto = '' then
    raise exception 'Escreva algo antes de enviar';
  end if;
  if p_tipo = 'foto' and (p_foto is null or p_foto !~ ('^' || p_sala || '/[a-z0-9-]{8,64}\.jpg$')) then
    raise exception 'Foto inválida';
  end if;
  if p_tipo <> 'foto' and p_foto is not null then
    raise exception 'Foto só em envios do tipo foto';
  end if;
  if p_tipo = 'quiz' and (p_pontos is null or p_pontos not between 0 and 10000) then
    raise exception 'Placar inválido';
  end if;

  select count(*) filter (where criado > now() - interval '20 seconds'), count(*)
    into v_recentes, v_total
    from natal_posts where pessoa_id = v_p.id;
  if v_recentes >= 6 then
    raise exception 'Calma! Espere alguns segundos e tente de novo';
  end if;
  if v_total >= 200 then
    raise exception 'Você atingiu o limite de 200 envios';
  end if;

  -- Quiz: um placar por pessoa, fica o melhor.
  if p_tipo = 'quiz' then
    update natal_posts
       set pontos = greatest(pontos, p_pontos),
           texto = case when p_pontos >= pontos then v_texto else texto end,
           atualizado = now()
     where pessoa_id = v_p.id and tipo = 'quiz' and not oculto
     returning id, atualizado into v_id, v_at;
    if found then
      return json_build_object('id', v_id, 'atualizado', v_at);
    end if;
  end if;

  insert into natal_posts (pessoa_id, tipo, autor, emoji, texto, foto, pontos)
  values (v_p.id, p_tipo, left(btrim(v_p.nome || ' ' || v_p.sobrenome), 101), v_p.emoji,
          v_texto, p_foto, case when p_tipo = 'quiz' then p_pontos end)
  returning id, atualizado into v_id, v_at;

  return json_build_object('id', v_id, 'atualizado', v_at);
end $$;

-- A própria pessoa apaga um envio seu.
create or replace function public.natal_apagar(p_sala text, p_token text, p_id bigint)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  perform _natal_conferir_sala(p_sala);
  update natal_posts set oculto = true, atualizado = now()
   where id = p_id
     and pessoa_id = (select id from natal_pessoas where token = p_token);
  return found;
end $$;

-- Moderação pelo notebook da TV (exige o PIN). p_alvo: 'post', 'pessoa' ou 'avatar'.
create or replace function public.natal_moderar(
  p_sala text, p_pin text, p_alvo text, p_id bigint, p_oculto boolean default true
)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  perform _natal_conferir_sala(p_sala);
  if not exists (select 1 from natal_config where chave = 'pin' and valor = coalesce(p_pin, '')) then
    perform pg_sleep(1);
    raise exception 'PIN de moderação incorreto' using errcode = '28000';
  end if;
  if p_alvo = 'pessoa' then
    update natal_pessoas set oculto = coalesce(p_oculto, true), atualizado = now() where id = p_id;
    if not found then
      return false;
    end if;
    if coalesce(p_oculto, true) then
      update natal_posts set oculto = true, atualizado = now() where pessoa_id = p_id and not oculto;
    end if;
    return true;
  elsif p_alvo = 'post' then
    update natal_posts set oculto = coalesce(p_oculto, true), atualizado = now() where id = p_id;
    return found;
  elsif p_alvo = 'avatar' then -- tira só a foto de perfil; a pessoa e os envios ficam
    update natal_pessoas set avatar = null, atualizado = now() where id = p_id;
    return found;
  end if;
  raise exception 'Alvo inválido';
end $$;

-- ---------- Permissões das funções ----------------------------------------
revoke execute on function public._natal_conferir_sala(text) from public, anon, authenticated;
revoke execute on function public.natal_sync(text, timestamptz) from public;
revoke execute on function public.natal_entrar(text, text, text, text, text, text[], text) from public;
revoke execute on function public.natal_postar(text, text, text, text, text, int) from public;
revoke execute on function public.natal_apagar(text, text, bigint) from public;
revoke execute on function public.natal_moderar(text, text, text, bigint, boolean) from public;
revoke execute on function public.natal_sala_valida(text) from public;

grant execute on function public.natal_sync(text, timestamptz) to anon, authenticated;
grant execute on function public.natal_entrar(text, text, text, text, text, text[], text) to anon, authenticated;
grant execute on function public.natal_postar(text, text, text, text, text, int) to anon, authenticated;
grant execute on function public.natal_apagar(text, text, bigint) to anon, authenticated;
grant execute on function public.natal_moderar(text, text, text, bigint, boolean) to anon, authenticated;
-- usada pela policy do Storage, que roda com o papel de quem envia a foto
grant execute on function public.natal_sala_valida(text) to anon, authenticated;

-- ---------- Fotos (Storage) -------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('natal-fotos', 'natal-fotos', true, 6291456, array['image/jpeg'])
    on conflict (id) do update
      set public = true,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;

    drop policy if exists "natal: enviar fotos da sala" on storage.objects;
    create policy "natal: enviar fotos da sala" on storage.objects
      for insert to anon, authenticated
      with check (
        bucket_id = 'natal-fotos'
        and public.natal_sala_valida(split_part(name, '/', 1))
        and name ~ '^[a-z0-9]+/[a-z0-9-]{8,64}(_t)?\.jpg$'
      );
  end if;
end $$;

-- ---------- Resultado: guarde estes dois valores ---------------------------
select
  (select valor from public.natal_config where chave = 'sala') as codigo_da_sala,
  (select valor from public.natal_config where chave = 'pin')  as pin_de_moderacao;
