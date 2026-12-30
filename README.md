<p align="center"><img src="assets/logo.svg" alt="Mockingbird: a API que você precisa, antes de ela existir" width="640"></p>

<p align="center">
  <img src="https://img.shields.io/badge/node-24-1f3a3d" alt="Node 24">
  <img src="https://img.shields.io/badge/PostgreSQL-ou%20SQLite-1f3a3d" alt="PostgreSQL ou SQLite">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-d9603b" alt="Licença MIT"></a>
  <a href="https://buymeacoffee.com/leonardosteinke"><img src="https://img.shields.io/badge/apoiar-um%20caf%C3%A9-ffdd00?logo=buymeacoffee&logoColor=black" alt="Apoiar com um café"></a>
</p>

Sabe quando a tela está pronta, mas a API só chega na semana que vem? O Mockingbird faz o papel dela. Você cadastra os endpoints, escreve as respostas e troca entre sucesso e erro com um clique, sem mexer no aplicativo que está testando.

*Self-hosted API mock server: define endpoints, keep several responses for each and switch between them at runtime. Docs are in Portuguese.*

<p align="center"><img src="docs/telas/editor.png" width="760" alt="Editor do Mockingbird com endpoints de exemplo"></p>

## Antes e depois

| Acontece | Com o Mockingbird |
|---|---|
| A API ainda não ficou pronta. | O endpoint responde com o JSON que você escreveu. |
| Como testar o erro 500? | Troque a resposta ativa, sem mudar o aplicativo. |
| E se o servidor demorar? | Ponha um atraso de até 30 segundos. |
| O login precisa de token. | O mock exige Bearer ou Basic. |
| Será que o aplicativo chamou mesmo? | A chamada aparece ao vivo no console. |

## O que ele faz

- **Responde como a API real:** método, caminho, status, corpo, cabeçalhos e atraso.
- **Guarda vários cenários:** cada endpoint tem uma resposta por status, e você escolhe a ativa.
- **Mostra as chamadas ao vivo** no console de API.
- **Separa por projeto:** cada um com seu endereço.

### Você troca o cenário, o aplicativo não muda

O endereço do mock é sempre o mesmo. Só a resposta ativa muda:

```mermaid
flowchart LR
  A[Seu aplicativo] --> B[Mockingbird]
  B --> C{Resposta ativa}
  C --> D[200 com dados]
  C --> E[404 não achou]
  C --> F[500 com erro]
  B -.-> G[Console ao vivo]
```

```bash
curl http://localhost:5173/api/mock/TOKEN_DO_PROJETO/pedidos
```

## Escolha como usar

| | Para quem | Comece por |
|---|---|---|
| 🖥️ **No seu computador** | quer simular APIs agora | [abaixo](#com-docker) |
| 🌐 **Para a equipe** | quer um endereço com HTTPS para todos | [docs/INSTALACAO.md](docs/INSTALACAO.md#publicar-com-https) |
| 🛠️ **No código** | quer mexer ou rodar sem Docker | [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md) |

### Com Docker

Precisa do Docker Compose 2.24.4 ou mais novo.

```bash
git clone https://github.com/LeonardoSteinke/Mockingbird && cd Mockingbird
cp .env.example .env
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/; s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/; s/^ALLOW_REGISTRATION=.*/ALLOW_REGISTRATION=true/" .env
docker compose up -d --build
```

Abra `http://localhost:5173`, crie a conta e depois [feche o cadastro](docs/INSTALACAO.md#primeiro-acesso).

## Bom saber

- **O endereço do mock é público** para quem tiver o token do projeto. Não ponha dados reais nas respostas. Já o histórico de chamadas só aparece para o dono, com login.
- **Alguns cabeçalhos são bloqueados** nos mocks, como `Set-Cookie`, porque eles usam o mesmo domínio do app.
- **O cadastro começa fechado.** A instalação acima abre para a primeira conta; feche em seguida.

## Contribuir

Achou um erro? [Abra uma issue](https://github.com/LeonardoSteinke/Mockingbird/issues) com o endpoint e a resposta esperada. Para mexer no código, rode `npm run --workspace=backend test`.

## Apoiar

O Mockingbird é gratuito. Se ele adiantou a sua entrega, um café ajuda a mantê-lo:

<a href="https://buymeacoffee.com/leonardosteinke"><img src="https://img.shields.io/badge/Me%20pague%20um%20caf%C3%A9-ffdd00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Me pague um café"></a>

## Licença

[MIT](LICENSE).
