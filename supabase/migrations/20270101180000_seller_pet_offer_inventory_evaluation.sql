alter table public.seller_pet_offers
  add column if not exists pet_items jsonb not null default '[]'::jsonb,
  add column if not exists elve_total numeric(12,2),
  add column if not exists offer_total numeric(12,2),
  add column if not exists manual_review boolean not null default false,
  add column if not exists elve_source text,
  add column if not exists valuation_checked_at timestamptz;

alter table public.seller_pet_offers
  drop constraint if exists seller_pet_offers_pet_items_array_check;
alter table public.seller_pet_offers
  add constraint seller_pet_offers_pet_items_array_check
  check (jsonb_typeof(pet_items) = 'array');

alter table public.seller_pet_offers
  drop constraint if exists seller_pet_offers_elve_total_nonnegative_check;
alter table public.seller_pet_offers
  add constraint seller_pet_offers_elve_total_nonnegative_check
  check (elve_total is null or elve_total >= 0);

alter table public.seller_pet_offers
  drop constraint if exists seller_pet_offers_offer_total_nonnegative_check;
alter table public.seller_pet_offers
  add constraint seller_pet_offers_offer_total_nonnegative_check
  check (offer_total is null or offer_total >= 0);

comment on column public.seller_pet_offers.pet_items is 'Pets, variações, quantidades e valores unitários Elve registrados na avaliação de inventário.';
comment on column public.seller_pet_offers.elve_total is 'Soma dos valores Elve confiáveis multiplicados pelas quantidades; itens sem valor ficam fora da soma.';
comment on column public.seller_pet_offers.offer_total is 'Oferta estimada em BRL na conversão 1:1 do valor Elve.';
comment on column public.seller_pet_offers.manual_review is 'Indica que a avaliação contém itens ou inventário que exigem conferência manual.';
comment on column public.seller_pet_offers.elve_source is 'Fonte consultada para os valores Elve da avaliação.';
comment on column public.seller_pet_offers.valuation_checked_at is 'Instante em que os valores da API Elvebredd foram consultados.';
