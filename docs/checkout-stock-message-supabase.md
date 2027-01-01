# Ajuste de indisponibilidade no checkout — Raky Pets

## O que muda
- O site calcula e mostra `faltam: X` usando solicitado menos disponível.
- A migration distingue estoque reservado por pedido em andamento de estoque esgotado. Conta como reserva somente pedido com `inventory_deducted = true` e status `received`, `awaiting_payment`, `paid` ou `preparing`. Cancelados e entregues não contam.

## Aplicar no Supabase
1. Abra o projeto **Raky Pets** (ref `tbwqkfdfzldozdrjdylo`) no Dashboard.
2. Abra **SQL Editor** → **New query**.
3. Abra o arquivo [migration SQL](../supabase/migrations/20270101223000_checkout_stock_reason_and_missing_quantity.sql), copie todo o conteúdo e cole.
4. Confirme que o projeto selecionado é o Raky Pets e clique em **Run** uma vez.
5. Depois, faça um teste de checkout com um item indisponível.

A função valida todos os itens antes de criar pedido ou descontar estoque. A migration substitui somente `create_grouped_public_order`, preservando assinatura, idempotência, travas, fluxo de estoque e permissões. Aplicar a migration não cria pedidos nem altera quantidades.
