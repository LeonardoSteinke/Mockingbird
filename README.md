<p align="center"><img src="app/frontend/public/favicon.svg" alt="" width="96"></p>
<h1 align="center">Mockingbird</h1>
<p align="center">A API que você precisa, antes de ela existir.</p>
<p align="center">
  <img src="https://img.shields.io/badge/Node-24-1f3a3d" alt="Node 24">
  <img src="https://img.shields.io/badge/PostgreSQL-ou%20SQLite-2563eb" alt="PostgreSQL ou SQLite">
  <a href="https://buymeacoffee.com/leonardosteinke"><img src="https://img.shields.io/badge/apoiar-um%20caf%C3%A9-ffdd00?logo=buymeacoffee&logoColor=black" alt="Apoiar com um café"></a>
</p>

<p align="center"><img src="docs/telas/editor.png" width="760" alt="Editor do Mockingbird com endpoints de exemplo"></p>

O Mockingbird simula APIs. Você cadastra os endpoints, escreve as respostas e troca entre sucesso e erro com um clique, sem mexer no aplicativo que está testando.

*Self-hosted API mock server: define endpoints, keep several responses for each and switch between them at runtime.*

## O que ele faz

- **Responde como a API real:** método, caminho, status, corpo, cabeçalhos e atraso de até 30 segundos.
- **Guarda vários cenários:** cada endpoint tem uma resposta por status, e você escolhe a ativa.
- **Exige autenticação, se quiser:** Bearer ou Basic, para testar o login do seu aplicativo.
- **Mostra as chamadas ao vivo** no console de API.
- **Separa por projeto:** cada um com seu endereço.

## Instalar

Precisa de Docker com Compose 2.24.4 ou mais novo.

```bash
git clone https://github.com/LeonardoSteinke/Mockingbird && cd Mockingbird
cp .env.example .env
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/; s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/; s/^ALLOW_REGISTRATION=.*/ALLOW_REGISTRATION=true/" .env
docker compose up -d --build
```

Abra `http://localhost:5173`, crie a conta e depois [feche o cadastro](docs/INSTALACAO.md#primeiro-acesso).

### Usar um mock

Copie o endereço do projeto no topo da tela e acrescente o caminho do endpoint:

```bash
curl http://localhost:5173/api/mock/TOKEN_DO_PROJETO/pedidos
```

## Documentação

| Guia | O que tem |
|---|---|
| [Instalação](docs/INSTALACAO.md) | configuração, HTTPS, anúncios, backup e problemas comuns |
| [Desenvolvimento](docs/DESENVOLVIMENTO.md) | rodar sem Docker, testes e dependências |

## Bom saber

- **O endereço do mock é público** para quem tiver o token do projeto. Não ponha dados reais nas respostas.
- **Alguns cabeçalhos são bloqueados** nos mocks, como `Set-Cookie`, porque eles usam o mesmo domínio do app.

## Feito com

Node 24, Express 5, Prisma e PostgreSQL no servidor; React 19, Vite e Tailwind na interface.

## Apoiar

O Mockingbird é gratuito. Se ele for útil para você, um café ajuda a mantê-lo:

<a href="https://buymeacoffee.com/leonardosteinke"><img src="https://img.shields.io/badge/Me%20pague%20um%20caf%C3%A9-ffdd00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Me pague um café"></a>
