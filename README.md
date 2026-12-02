# Raky Pets Manager

Sistema privado para administrar pets do Adopt Me, preços, estoque e catálogo público.

## Estado
Estrutura inicial do projeto. Ainda não conectado ao Supabase nem publicado.

## Estrutura planejada
- `public/`: catálogo público.
- `admin/`: painel administrativo privado.
- `assets/`: CSS, JavaScript e recursos.
- `supabase/migrations/`: SQL, tabelas, RLS e funções.
- `supabase/functions/`: funções server-side e backup GitHub.
- `backups/`: snapshots JSON versionados.

## Tecnologias
HTML, CSS, JavaScript, Supabase e Cloudflare Pages.

## Segurança
- Rascunhos nunca aparecem no catálogo público.
- Apenas a proprietária autorizada pode administrar o estoque.
- Service role e token GitHub ficam exclusivamente em secrets server-side.
- Falha de backup não desfaz uma publicação confirmada no Supabase.
- Backups devem ser recuperáveis, incluindo referências e cópias dos arquivos de imagem.

As instruções completas de configuração e implantação serão adicionadas durante o desenvolvimento.
