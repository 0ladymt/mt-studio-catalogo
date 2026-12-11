# MT STUDIO — Estado de desenvolvimento local

Atualizado em 2026-12-11 na branch `desenvolvimento-loja-mt`.

## Arquitetura consolidada

- A vitrine conectada usa `GET /api/store/products` como fonte oficial; o rascunho legado em `localStorage` permanece apenas como compatibilidade administrativa e não é fonte comercial.
- O BFF local atende as operações comerciais e de storage; o bucket R2 continua privado e URLs de mídia são temporárias.
- Catálogo 3D, projetos e páginas institucionais permanecem nos dados/assets existentes.

## Classificação persistente local

A migration `supabase/migrations/202612110001_classify_local_test_products.sql` foi aplicada somente no PostgreSQL local e registrada no histórico `supabase_migrations.schema_migrations`.

Ela adiciona `products.is_test`, classifica seis fixtures conhecidas e instala triggers que impedem inserir produtos de teste em carrinho ou itens de pedido por operações comuns. Nenhum registro, objeto ou preço foi removido ou alterado de valor. O produto `PACK ROUPAS BASE` permanece `is_test=false`.

Produtos classificados como teste: Pack local A, Pack local B, Pack Pix isolado, Produto Ensaio Painel 2026, Pack Roupas Base — Probe 20261026 e Produto Probe Exclusao 20261026.

## Estado comercial confirmado

`PACK ROUPAS BASE` está publicado; versão 1.0 publicada e atual; capa ativa; arquivo ZIP `ready` com 273.178.670 bytes; preço BRL ativo de R$ 1,00.

## Validação técnica

- TypeScript, build da API e build público: aprovados.
- Testes da API: 179/179 aprovados.
- Testes de site: catálogo com 360 modelos, 7 projetos e verificações de assets aprovados.
- `git diff --check`: sem erros de whitespace.
- Backup temporário pré-classificação: criado fora do repositório e conferido por SHA-256; não é usado como fonte operacional.

## Pendências reais

- A validação visual interativa no navegador e a confirmação HTTP da URL R2 da capa dependem de uma sessão local do navegador/BFF disponível; não são inferidas apenas pelo build.
- A operação de pagamento real, e-mail externo e serviços de produção não foram acessados nesta etapa.
- O próximo teste recomendado é abrir a loja local, confirmar que apenas o produto não-test aparece no catálogo e verificar a capa por URL temporária, sem criar upload ou pedido.

## Auditoria do painel administrativo conectado

| Área | Estado real / interface | Endpoint e persistência | Legado, testes e pendências |
|---|---|---|---|
| Produtos — cadastro/edição | Implementado em editor técnico temporário; criação e edição de rascunhos | `POST/PATCH /api/admin/products`; `products` | UI conectada à API; testes de catálogo; editor simplificado ainda pendente |
| Categorias | Implementado na área de Produtos; criar/editar/ativar/desativar | Rotas `/api/admin/categories*`; `product_categories` | Sem dependência de localStorage; cobertura de API existente |
| Capas/galerias | Upload R2 real, confirmação, registro e ordenação | `/api/admin/products/:id/media-uploads`, `/confirm`, `/register`; `media_uploads`, `product_media` | URLs GET assinadas; validação visual R2 ainda pendente |
| Preços | Cadastro por versão; histórico preservado | `/api/admin/versions/:id/prices`; `product_prices` | Publicação valida preço vigente; sem descontos/coupons |
| Publicação/despublicação | Implementado com seleção explícita de versão e confirmação | `/publish`, `/unpublish`; RPC transacional | Cobertura de catálogo; não publica automaticamente |
| Arquivamento | Implementado para rascunhos/produtos elegíveis | `/api/admin/products/:id/archive`; `products.status` | Preserva histórico; dependências comerciais bloqueiam exclusão |
| Classificação teste | Implementada localmente via `is_test` e triggers | Migration `202612110001`; `products.is_test` | Fixtures fora da vitrine e carrinho/pedido bloqueados |
| ZIP — upload | Multipart implementado | Rotas de storage upload/multipart; `product_files` | R2 privado; fluxo já coberto por testes de storage |
| ZIP — progresso/cancelamento | Progresso no painel; cancelamento não é operação comercial geral exposta | multipart e sessões de upload | Cancelamento explícito ainda é pendência de UX |
| ZIP — falhas/verificação | Estados persistidos e worker automático | storage verification jobs/worker; `storage_status` | SHA-256 integral; testes de worker existentes |
| ZIP — substituição/versões | Substituição controlada e versões históricas | `/api/admin/files/:id`, versões e files | Imutabilidade de versões compradas preservada |
| Pedidos | Área administrativa visual ainda provisória | Cliente usa `/api/orders`; persistência em `orders` | Consulta administrativa dedicada não implementada |
| Clientes | Área visual provisória | Não há endpoint administrativo dedicado | Não implementar nesta etapa |
| Descontos/cupons | Não implementado | Nenhum endpoint/tabela identificado | Requisito futuro, fora do escopo |
| Direitos de download | Implementado e protegido por usuário/entitlement | `/api/orders/:id/downloads/:entitlementId`; `entitlements` | URLs privadas temporárias; testes de isolamento existentes |
| Histórico administrativo | Auditoria existe nas mutações | trilha de auditoria via gateways/RPCs | UI de auditoria dedicada ainda pendente |

## Testes de regressão adicionados

Foram adicionados 7 testes comportamentais em `apps/api/tests/commerce.test.ts`, cobrindo categoria, produto sem categoria, contrato sem fixtures, bloqueio de produto de teste, bloqueio no checkout e preservação de pedido histórico. A suíte passou de 179 para **185 testes**, com **25 arquivos aprovados**.

## Checkpoint proposto

Não foi criado commit. O checkpoint futuro deve separar: (1) infraestrutura/storage/verificação; (2) catálogo administrativo e mídia; (3) consolidação da vitrine/categorias; (4) classificação local e documentação. Devem ficar fora do checkpoint arquivos `.env*`, credenciais, tokens, dumps/backups, `assets/*.zip`, arquivos temporários como `erver 8000` e qualquer artefato gerado. A lista atual de modificados e não rastreados foi preservada sem limpeza.
