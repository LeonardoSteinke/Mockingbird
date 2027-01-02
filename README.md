<p align="center"><img src="assets/logo.svg" alt="Mockingbird: a API que você precisa, antes de ela existir" width="640"></p>

<p align="center">
  <img src="https://img.shields.io/badge/node-24-1f3a3d" alt="Node 24">
  <img src="https://img.shields.io/badge/PostgreSQL-ou%20SQLite-1f3a3d" alt="PostgreSQL ou SQLite">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-d9603b" alt="Licença MIT"></a>
  <a href="https://buymeacoffee.com/leonardosteinke"><img src="https://img.shields.io/badge/apoiar-um%20caf%C3%A9-ffdd00?logo=buymeacoffee&logoColor=black" alt="Apoiar com um café"></a>
  <a href="https://www.linkedin.com/in/leonardo-steinke/"><img src="https://img.shields.io/badge/LinkedIn-conectar-0a66c2" alt="Conectar no LinkedIn"></a>
</p>

Sabe quando a tela está pronta, mas a API só chega na semana que vem? O Mockingbird faz o papel dela. Você cadastra as rotas, escreve as respostas e troca entre sucesso e erro com um clique, sem mexer no aplicativo que está testando.

*Self-hosted API mock server: define routes, keep several responses for each and switch between them with one click. The app is in Portuguese and English; the docs are in Portuguese.*

<p align="center"><img src="docs/telas/projeto.png" width="820" alt="Tela do projeto: rotas à esquerda, respostas da rota aberta no meio e chamadas ao vivo à direita"></p>

## Antes e depois

| Acontece | Com o Mockingbird |
|---|---|
| A API ainda não ficou pronta. | A rota responde com o JSON que você escreveu. |
| Já existe a documentação em OpenAPI. | Importe o arquivo e as rotas nascem prontas. |
| Como testar o erro 500? | Toque na resposta de erro. Ela passa a valer na hora. |
| E se o servidor demorar? | Ponha um atraso de até 30 segundos. |
| O login precisa de token. | O mock exige Bearer ou Basic. |
| Será que o aplicativo chamou mesmo? | A chamada aparece ao vivo, com cabeçalhos e corpo. |

## O que ele faz

- **Troca a resposta com um clique.** A que está respondendo tem o olho amarelo aberto. Não precisa salvar.
- **Guarda quantas respostas você quiser** por rota, com nome, mesmo que várias usem o mesmo código.
- **Aceita caminhos que variam**, como `/pedidos/:id`.
- **Mostra as chamadas ao vivo** e guarda as 500 últimas. Chamou uma rota que não existe? Crie a partir da própria chamada.
- **Importa e exporta:** OpenAPI 3.0 e 3.1 (JSON ou YAML) e o projeto inteiro num arquivo.
- **Testa ali mesmo** e copia a chamada como `curl`.
- **Funciona no celular**, em tema claro ou escuro, e quase tudo tem atalho: aperte `?` para ver.

<p align="center"><img src="docs/telas/testar.png" width="820" alt="Aba Testar no tema escuro, com a resposta recebida ao lado dos campos"></p>

<p align="center"><img src="docs/telas/celular.png" width="720" alt="No celular: lista de rotas, rota aberta e chamadas ao vivo"></p>

### Você troca a resposta, o aplicativo não muda

O endereço do mock é sempre o mesmo. Só muda quem responde:

```mermaid
flowchart LR
  A[Seu aplicativo] --> B[Mockingbird]
  B --> C{Quem está<br/>respondendo}
  C --> D[200 com dados]
  C --> E[404 não achou]
  C --> F[500 com erro]
  B -.-> G[Chamadas ao vivo]
```

```bash
curl http://localhost:5173/api/mock/TOKEN_DO_PROJETO/pedidos/42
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

No macOS, troque `sed -i` por `sed -i ''`. Se preferir, edite o `.env` à mão: [o que é cada linha](docs/INSTALACAO.md#configuração).

Abra `http://localhost:5173`, crie a conta e depois [feche o cadastro](docs/INSTALACAO.md#primeiro-acesso).

## Bom saber

- **O endereço do mock é público** para quem tiver o token do projeto. Não ponha dados reais nas respostas. Se esse endereço vazar, troque-o nas configurações do projeto. Já o histórico de chamadas só aparece para o dono, com login.
- **O histórico esconde senhas só nos cabeçalhos mais comuns** (`Authorization`, `Cookie`, `X-Api-Key`). O que vier no endereço ou no corpo fica legível.
- **Alguns cabeçalhos são bloqueados** nas respostas, como `Set-Cookie`, porque os mocks usam o mesmo domínio do app.
- **Limites:** 1 MB por resposta, 50 MB por projeto e arquivos de importação de até 5 MB.
- **Dá para abrir ao público** com limites por conta e bloqueio de abuso: [como fazer](docs/INSTALACAO.md#abrir-o-cadastro-ao-público).
- **Dá para entrar com GitHub**, se você configurar: [como fazer](docs/INSTALACAO.md#entrar-com-github).
- **O cadastro começa fechado.** A instalação acima abre para a primeira conta; feche em seguida.

## Contribuir

Achou um erro? [Abra uma issue](https://github.com/LeonardoSteinke/Mockingbird/issues) com a rota e a resposta esperada. Para mexer no código, veja [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md).

## Apoiar

O Mockingbird é gratuito. Se ele adiantou a sua entrega, um café ajuda a mantê-lo:

<a href="https://buymeacoffee.com/leonardosteinke"><img src="https://img.shields.io/badge/Me%20pague%20um%20caf%C3%A9-ffdd00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Me pague um café"></a>

## Contato

Feito por Leonardo Steinke. Vamos nos conectar no [LinkedIn](https://www.linkedin.com/in/leonardo-steinke/).

## Licença

[MIT](LICENSE).
