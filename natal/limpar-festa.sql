-- Natal Del Rio — LIMPAR A FESTA (v1.4.0)
-- Apaga PARA SEMPRE: pessoas, recados, palavras, retrospectiva, quiz e os registros das fotos.
-- NÃO apaga: código da sala, PIN, tabelas (ficam em natal_config).
-- As FOTOS em si ficam no Storage: apague por lá (Storage > natal-fotos > pasta da sala > Delete).
-- ANTES de rodar depois da festa, SALVE tudo (veja o passo a passo da seção "Salvar a festa").
delete from public.natal_posts;
delete from public.natal_pessoas;
select 'Festa limpa' as resultado,
       (select count(*) from public.natal_pessoas) as pessoas,
       (select count(*) from public.natal_posts) as envios;
