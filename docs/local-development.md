# Desenvolvimento local

O frontend usa módulos JavaScript nativos e `importmap` para resolver `three` e
seus addons. Para preservar esse contrato, sirva `dist/` como arquivos estáticos;
não use Vite como servidor da aplicação. O transformador do Vite tenta resolver
os imports bare dentro de `OBJLoader.js` e `OrbitControls.js` fora do escopo do
`importmap`, causando HTTP 500 e impedindo a inicialização de `app.js`.

## Inicialização

1. Inicie o Supabase local sem resetar o banco:

   ```powershell
   supabase start
   ```

2. Compile a API e inicie o BFF com as variáveis dos arquivos locais ignorados:

   ```powershell
   npm.cmd run build:api
   npm.cmd run start:api
   ```

   Para o teste local, use `SUPABASE_URL=http://127.0.0.1:54321`,
   `PAYMENT_PROVIDER=mock`, `EMAIL_PROVIDER=mock` e o provider de storage
   autorizado para o processo. Nunca copie segredos para arquivos rastreados.

3. Gere a versão pública e sirva `dist/` com um servidor estático na porta 4173.
   O servidor deve entregar `index.html`, os módulos e o import map sem
   transformação. O BFF deve responder em `http://127.0.0.1:8787/api/health`.

O catálogo comercial conectado é a única fonte oficial de produtos publicados:
`GET /api/store/products`. O script legado de rascunhos permanece disponível
para compatibilidade administrativa, mas seus elementos da vitrine ficam apenas
em um contêiner oculto e não participam da loja pública.

O contrato público também retorna `categoryName`, derivado da categoria
persistida do produto. Os filtros da vitrine são montados a partir desses dados;
produtos sem categoria ficam em “Todos” e não são atribuídos a uma categoria
artificial.

## Inicialização no Windows

Use `INICIAR-MT-STUDIO.bat` na raiz para verificar Docker/Supabase, carregar os
arquivos locais ignorados, iniciar o BFF em 8787 e servir `dist/` estaticamente em
4173. O script usa o Supabase CLI local em `node_modules` quando ele não está no
PATH, mantém `PAYMENT_PROVIDER=mock` e `EMAIL_PROVIDER=mock`, grava logs somente
em `.local-runtime/` e abre `http://127.0.0.1:4173/#admin` após os healthchecks.

Use `ENCERRAR-MT-STUDIO.bat` para encerrar apenas os processos registrados pelo
inicializador. Containers, volumes e o Supabase permanecem intactos.

Fixtures identificados no banco local são mantidos para testes e não devem ser
classificados por nome em código. A separação permanente entre fixtures e
produtos reais ainda requer uma marcação persistente de ambiente no modelo
comercial, a ser desenhada em migration incremental antes de qualquer aplicação.
