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

## Finalização do shell administrativo

- O painel administrativo agora aplica a classe `admin-context` ao entrar em `#admin`.
- Cabeçalho e rodapé públicos são ocultados somente nesse contexto; as páginas públicas não foram alteradas.
- Foi criado cabeçalho administrativo compacto com retorno à loja.
- A barra lateral mantém as áreas existentes e identifica Categorias, além de marcar Promoções, Relatórios, Histórico e Configurações como indisponíveis sem botões falsamente funcionais.
- Produtos administrativos agora recebem `isTest` do backend e exibem a identificação de produto de teste.
- Falha de carregamento de capa é diferenciada de ausência de mídia: o card mostra `Capa indisponível` quando a mídia existe mas a URL/imagem falha, e mantém `Sem capa` quando não há capa ativa.
- O endpoint administrativo continua utilizando a mídia e URL assinada existentes; não houve alteração de bucket, credenciais ou objetos R2.

Validação desta etapa: 185/185 testes da API, TypeScript, build da API, build público, 360 modelos, 7 projetos e `git diff --check` aprovados. A conferência visual interativa no navegador ainda depende de abertura manual da sessão local.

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

## Diagnóstico do acesso administrativo (2026-12-11)

- A rota decisiva é `GET /api/admin/access`, protegida por `requireStaff`; ela valida a sessão e consulta `staff_members` pelo `user_id` verificado pelo BFF.
- A consulta local foi reproduzida com o gateway real: o owner local está ativo e as consultas de categorias/produtos (incluindo `products.is_test`) retornam sem erro. Não há evidência de incompatibilidade do schema ou perda da permissão owner.
- `requireStaff` agora emite diagnóstico sanitizado apenas nessa rota (status, origem e presença booleana dos cookies; nunca valores), distinguindo 401, 403 e 503 durante uma tentativa real.
- O painel diferencia autorização indisponível, sessão expirada, falha de conexão/CORS e falha de carregamento do catálogo, com botão de nova tentativa; autenticação e autorização permanecem obrigatórias.
- CORS local responde para `http://127.0.0.1:4173` e `http://localhost:4173`; o BFF foi recompilado e reiniciado com Supabase local e providers mock.
- A validação autenticada pelo navegador ainda não foi concluída nesta sessão porque a aba autenticada não está disponível para automação; não se afirma acesso owner validado apenas pelo healthcheck.

## Regressão pós-autorização corrigida (2026-12-11)

- Causa comprovada: `renderProducts()` usava `meta.append(...)` para marcar `isTest` antes da declaração `const meta`. Isso gerava `ReferenceError` (zona temporal morta) depois que `/api/admin/access`, `/api/admin/categories` e `/api/admin/products` já haviam respondido, sendo capturado pelo `catch` como “Falha ao carregar o catálogo”.
- Correção: o container `meta` agora é criado antes da marcação opcional de produto de teste.
- Regressão adicionada ao `scripts/check-site.mjs`: valida sintaxe de `admin-connected.js` e a ordem segura dessa inicialização.
- O teste da API permanece em 185/185; o teste de site agora também verifica esse caso de renderização. A confirmação visual autenticada depende ainda de recarregar a sessão no navegador local.

## Estrutura administrativa consolidada (2026-12-11)

- Barra lateral reorganizada em Principal, Comercial e Gestão, com categorias como seção própria, módulos indisponíveis claramente desativados e papel `owner` apresentado como “Proprietária”.
- Cabeçalho administrativo compacto recebe a assinatura oficial da MT Studio e link de retorno à loja; o layout público não foi alterado.
- Produtos ganhou filtro de classificação (comerciais por padrão, todos ou somente testes), alternância Grade/Tabela, marcação de versão atual quando disponível e preservação de produtos sem categoria.
- Categorias reutiliza as operações existentes, ativa o item próprio da barra lateral e oculta a listagem de produtos enquanto está nesse modo.
- Visão geral separa produtos comerciais, publicados, rascunhos, arquivados e fixtures de teste, sem inventar métricas de vendas.
- Foi adicionado `scripts/check-admin-frontend.mjs`, com dados representativos para validar filtros, produto sem categoria, modo de categorias e alternância de visualização.
- Validação: TypeScript, 185/185 testes da API, testes do site (360 modelos e 7 projetos), build da API, build público e `git diff --check` aprovados. A conferência visual manual desta rodada não foi executada automaticamente.

## Editor guiado — navegação funcional inicial (2026-12-11)

- As cinco etapas do editor agora são botões acessíveis com estado ativo, navegação por clique e evento interno `mt:editor-step`.
- A etapa 1 valida a existência de um rascunho persistido antes de permitir avançar; isso evita apresentar imagens, arquivos, preços ou revisão como disponíveis para um produto ainda não salvo.
- A criação/edição continua usando `POST/PATCH /api/admin/products`; uploads, versões, preços, verificação e publicação permanecem nos fluxos existentes do editor de detalhes, sem simulação.
- O contrato de listagem ainda não foi ampliado para preço vigente, moeda e estado do arquivo; esses campos permanecem pendentes por exigirem extensão coordenada do gateway e cobertura específica.
- A comprovação HTTP do objeto R2 da capa não foi realizada nesta rodada; nenhum objeto foi alterado.

## Contrato de listagem administrativa ampliado (2026-12-11)

- `DraftProduct` agora admite `currentVersionLabel`, `currentPriceCents`, `currentPriceCurrency`, `currentFileStatus` e `coverStatus`.
- `listProducts` consulta a página de produtos e, em consultas agrupadas, resolve versões atuais, preços vigentes, arquivos ativos e capas; não há consultas por produto (N+1).
- Preços são filtrados por estado `active` e janela temporal vigente. Ausências retornam `null`/`missing`, sem valores inventados.
- A interface Grade/Tabela apresenta versão real, preço BRL e linguagem simples do estado do arquivo.
- Foi adicionado teste de contrato administrativo; a suíte passou de 185 para **186 testes**.
- A resposta HTTP autenticada do PACK ROUPAS BASE não foi capturada nesta sessão; a validação final deve ser feita após reiniciar o BFF atualizado e consultar `/api/admin/products` com a sessão owner. Nenhum registro foi alterado.

## Diagnóstico R2 da capa (2026-12-11)

- A mídia ativa do PACK ROUPAS BASE foi localizada no banco, com chave dentro do prefixo permitido `products/<id>/media/`; nenhum registro ou objeto foi alterado.
- O diagnóstico `DIAGNOSTICAR-R2.bat`/`scripts/diagnose-r2-media.mjs` confirmou configuração local de endpoint e bucket, mas a leitura S3 e o GET assinado falharam antes da resposta HTTP por `EACCES` na conexão de saída. O resultado não indica objeto ausente nem erro de assinatura; a sessão atual não permite alcançar o endpoint Cloudflare.
- O diagnóstico não imprime credenciais, URLs assinadas completas ou conteúdo comercial. Ele diferencia conectividade, leitura S3, assinatura/GET e estado do objeto.
- O inicializador local foi corrigido para usar `STORAGE_PROVIDER=r2` somente no processo quando as quatro variáveis R2 locais existem; não altera o arquivo `.env` nem o bucket. Antes, um valor persistido `disabled` podia deixar o BFF sem adaptador R2.
- BFF recompilado/reiniciado, healthcheck HTTP 200. API 186/186, testes do site e `git diff --check` aprovados.
- Bloqueio externo restante: executar `DIAGNOSTICAR-R2.bat` no Windows com acesso de rede permitido para obter status HTTP, Content-Type e Content-Disposition reais da URL assinada.

## Validação R2 e BFF atualizado (2026-12-11)

- O diagnóstico executado fora da sessão confirmou a camada R2 alcançável, mas esta sessão reproduziu `EACCES` antes do HTTP. O script agora também captura `HeadObject` separado, código/HTTP do SDK, código e mensagem resumida do XML do provedor quando disponíveis, sem registrar XML integral ou URLs.
- A configuração efetiva local possui endpoint, bucket e credenciais R2, porém o BFF que ocupa a porta 8787 continua sendo um processo antigo: `/api/health` ainda retorna somente `{"status":"ok"}`, sem `buildId`.
- O inicializador agora calcula um `BUILD_ID`, inclui-o no healthcheck e recusa declarar o BFF atualizado quando a porta está ocupada por processo antigo. Nesta sessão não foi possível encerrar esse processo por restrição de acesso do Windows; nenhum serviço, dado ou objeto foi removido.
- Correção necessária antes da validação final: encerrar manualmente apenas o processo antigo que possui a porta 8787 e executar `INICIAR-MT-STUDIO.bat`; o script então iniciará a compilação atual e mostrará o `buildId` correspondente.

## Editor guiado e separação de categorias (2026-12-11)

- Categorias agora altera título, subtítulo e item ativo da navegação, sem apresentar “Produtos comerciais” como cabeçalho da seção.
- O editor recebeu uma sequência visual de cinco etapas: Informações, Imagens, Arquivos, Preço e Revisão. Os endpoints existentes continuam responsáveis pelas operações e nenhuma publicação automática foi introduzida.
- A investigação do R2 permaneceu somente leitura nesta etapa; não houve acesso ao objeto, upload ou substituição da capa.
- A extensão de preço/moeda na listagem ainda está pendente porque o endpoint administrativo atual não retorna esses campos; não foram adicionadas consultas duplicadas ou valores inventados.
- Suíte, builds, catálogo 360/7 projetos e `git diff --check` permanecem aprovados.

## Integração da capa R2 no contrato administrativo (2026-12-11)

- A execução real do `DIAGNOSTICAR-R2.bat` no Windows confirmou `HeadObject` autenticado e GET assinado HTTP 200 (`image/png`, `inline`); portanto a falha observada na sessão Codex (`EACCES`) é limitação de rede da sessão, não evidência de credencial ou objeto inválido.
- A listagem administrativa passou a retornar `coverMediaId` junto de `coverStatus`, usando a mídia ativa já resolvida na consulta agrupada. A interface utiliza esse identificador diretamente para solicitar URL temporária, evitando uma segunda consulta de mídia que podia deixar a capa no fallback incorreto.
- O estado visual foi separado: produto sem mídia permanece “Sem capa”; mídia registrada mas URL/decodificação indisponível apresenta “Capa indisponível”; imagem carregada é substituída pelo elemento real. Nenhum objeto, credencial ou registro comercial foi alterado.
- Testes: TypeScript, build da API, 186/186 testes da API, testes do site (360 modelos/7 projetos), verificação administrativa, build público e `git diff --check` aprovados. A validação visual autenticada e a confirmação do BFF atualizado dependem de reiniciar o processo antigo na porta 8787 pelo inicializador local.

## Correção final da renderização de capas administrativas (2026-12-11)

- A causa específica era uma corrida de carregamento: `admin-connected.js` atribuía `img.src` antes de registrar o listener `load`. Para uma URL assinada já presente no cache, o evento podia ocorrer antes do listener e o placeholder “Sem capa” permanecia, embora R2 e a URL estivessem válidos.
- O listener agora é registrado antes de `src`, com verificação adicional de `complete`/`naturalWidth`. A listagem Grade/Tabela e os detalhes reutilizam o mesmo carregador e preservam os estados “Sem capa”, “Capa indisponível” e imagem disponível.
- O fluxo público (`commerce-ui.js`) já recebia URL assinada pelo BFF e não foi alterado.
- O título administrativo agora é “Painel administrativo — MT Studio”, sem alterar títulos públicos.
- Foi adicionado `scripts/check-admin-cover-behavior.mjs`, executado pela suíte do site, simulando URL válida (inclusive cache), ausência e falha de imagem. API 186/186, TypeScript, build da API, build público, testes do site (360 modelos/7 projetos) e `git diff --check` aprovados.
- A validação visual autenticada deverá confirmar a imagem após o reinício do BFF atualizado; não houve alteração de produto, preço, versão, ZIP, capa ou armazenamento.

## Diagnóstico real da capa administrativa (2026-12-11)

- A validação visual mostrou que a correção de `load` isolada não reproduzia o problema. O HTML ainda reutilizava a mesma query string de `admin-connected.js`, permitindo que o servidor/navegador mantivesse um asset anterior. O script agora usa `admin-connected.js?v=20261211-cover-diagnostic-1`.
- A instrumentação temporária `window.mtAdminCoverDiagnostics()`/`window.copyMtAdminCoverDiagnostics()` foi removida antes do checkpoint; a regressão comportamental permanente permanece na suíte.
- A causa final deverá ser confirmada pelo resultado desse diagnóstico no navegador autenticado; não foi declarado sucesso visual sem essa evidência.
- O diagnóstico autenticado mostrou `coverStatus=active`, `coverMediaId` presente, URL solicitada e `src` atribuído, mas revelou um 404 no endpoint `/api/media/:id/url`. A causa foi a validação administrativa exigir exatamente quatro segmentos na chave R2; o fluxo público aceita chaves válidas com subdiretórios adicionais. A validação foi alinhada para aceitar quatro ou mais segmentos, mantendo o prefixo `products/<id>/media/` obrigatório.
- A exceção legada de `mt-store-drafts.js` foi corrigida com guardas para elementos ausentes após a consolidação da vitrine; nenhum dado local é removido.
- Como abordagem definitiva, a listagem administrativa agora pode retornar `coverUrl` temporária já assinada pelo BFF, usando a mesma rotina privada da vitrine pública. A chave só é assinada quando pertence ao prefixo do próprio produto (`products/<productId>/media/`); URLs não resolvidas retornam `null` e não são tratadas como capa disponível.
- O frontend prioriza `coverUrl` e usa elemento `<img>` convencional; o carregador secundário permanece apenas como compatibilidade. A validação real no navegador após esta mudança ainda está pendente.
