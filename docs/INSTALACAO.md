# Instalar o Mockingbird

## Você precisa de

- Linux com [Docker](https://docs.docker.com/engine/install/) e Docker Compose 2.24.4 ou mais novo (`docker compose version`).
- Git.

## Instalar

```bash
git clone https://github.com/LeonardoSteinke/Mockingbird && cd Mockingbird
cp .env.example .env
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/; s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/; s/^ALLOW_REGISTRATION=.*/ALLOW_REGISTRATION=true/" .env
docker compose up -d --build
```

A linha do `sed` cria a chave das sessões e a senha do banco, e abre o cadastro. No macOS, troque `sed -i` por `sed -i ''`. Se `openssl` ou `sed` não estiverem disponíveis, edite o `.env` à mão.

## Primeiro acesso

1. Abra `http://localhost:5173` e crie a conta, com senha de ao menos 10 caracteres.
2. Feche o cadastro: ponha `ALLOW_REGISTRATION=false` no `.env` e rode `docker compose up -d`.

Para acessar de outro aparelho, troque `ORIGEM` no `.env` pelo endereço que você digita no navegador, como `http://IP_DO_SERVIDOR:5173`, e rode `docker compose up -d`.

## Configuração

| Variável do `.env` | Para que serve |
|---|---|
| `JWT_SECRET` | Assina as sessões. Trocar desconecta todo mundo. |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Banco. Só valem na primeira vez: depois, a senha precisa ser trocada também no banco. |
| `DATABASE_URL` | Montada com as três acima. |
| `ALLOW_REGISTRATION` | `true` permite criar contas. |
| `PUBLIC_MODE`, `MAX_ACCOUNTS`, `CONTACT_URL` | Servidor aberto: [veja abaixo](#abrir-o-cadastro-ao-público). |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Opcional: [entrar com GitHub](#entrar-com-github). |
| `API_URL` | Só se a API não estiver em `/api` no primeiro endereço de `ALLOWED_ORIGINS`. |
| `DB_NETWORK_GATEWAY` | `isolated` (Docker 28 ou mais novo) impede que o banco e o backend alcancem o próprio servidor. |
| `PORTA`, `ORIGEM` | Porta e endereço do site no modo sem proxy. |
| `ALLOWED_ORIGINS`, `PROXY_NETWORK` | Endereços do site e rede Docker no modo com proxy. |
| `VITE_ADSENSE_*` | Opcional: anúncio na tela de login. |

## Publicar com HTTPS

O Mockingbird funciona atrás de um proxy reverso (nginx, Caddy, Cloudflare Tunnel).

1. No `.env`, apague as linhas `COMPOSE_PATH_SEPARATOR`, `COMPOSE_FILE`, `PORTA` e `ORIGEM`. Acrescente `ALLOWED_ORIGINS=https://mock.seudominio.com.br` com o seu endereço.
2. Ponha em `PROXY_NETWORK` o nome da rede Docker onde o proxy está. Veja com `docker network ls`; se ainda não existir, crie com `docker network create proxy`.
3. Rode `docker compose up -d --build`. A porta deixa de ser publicada: só o proxy alcança o app.

Exemplo para o nginx:

```nginx
map $http_x_forwarded_proto $client_proto {
    default $scheme;
    "~."    $http_x_forwarded_proto;
}

server {
    listen 80;
    listen 443 ssl;
    server_name mock.seudominio.com.br;

    ssl_certificate     /caminho/cert.pem;
    ssl_certificate_key /caminho/key.pem;

    client_max_body_size 12m;                          # importação de arquivos
    add_header Strict-Transport-Security "max-age=31536000";   # só depois de o HTTPS funcionar
    proxy_http_version 1.1;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $client_proto;

    location /api/ {
        proxy_pass http://mockingbird-backend:3000/;   # a barra final tira o /api
        proxy_buffering off;                           # chamadas ao vivo
        proxy_read_timeout 1h;
    }

    location / {
        proxy_pass http://mockingbird-frontend:80;
    }
}
```

O `$client_proto` guarda o protocolo que o visitante usou de verdade. Sem ele, atrás de outro proxy (Cloudflare Tunnel, por exemplo), o app acha que a conexão é insegura.

## Abrir o cadastro ao público

Só para quem quer que qualquer pessoa crie conta. No `.env`:

```env
ALLOW_REGISTRATION=true
PUBLIC_MODE=true
MAX_ACCOUNTS=100
CONTACT_URL=https://um-endereco-para-contato
```

O `PUBLIC_MODE` liga:

- **Limites por conta:** 10 projetos, 500 rotas por projeto, 20 MB de respostas, 10 MB de histórico por projeto, 300 pedidos ao site e 600 chamadas aos mocks por minuto, 20 importações por hora.
- **Teto de contas:** ao chegar em `MAX_ACCOUNTS`, o cadastro fecha sozinho.
- **Bloqueio de abuso:** quem erra muitas senhas, insiste além dos limites ou procura falhas conhecidas fica bloqueado por 1 hora, dobrando até 24. Reiniciar o backend libera todos. Veja com `docker compose logs backend | grep Blocked`.
- **Mocks sem isca:** abertos direto no navegador, aparecem como texto e não redirecionam. Para aplicativos, nada muda.
- **Página de privacidade e regras**, com o seu contato. Leia o texto e confira se vale para você.

O proxy precisa mandar o IP de quem acessa no `X-Forwarded-For`; sem isso, um abuso bloqueia todo mundo. Ponha também limites no próprio proxy e deixe o Mockingbird numa rede Docker só com ele.

## Entrar com GitHub

Opcional. Quem entra assim não tem senha para esquecer, e quem já tem conta pode conectar o GitHub em **Conta**.

1. No GitHub, abra **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Em **Authorization callback URL**, ponha o seu endereço seguido de `/api/auth/github/callback`, como `https://mock.seudominio.com.br/api/auth/github/callback`.
3. Crie a chave em **Generate a new client secret**, preencha o `.env` e rode `docker compose up -d`:

```env
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
```

- O Mockingbird guarda só o número, o nome de usuário e o nome do perfil público. Não pede e-mail nem acesso aos repositórios.
- Contas novas seguem `ALLOW_REGISTRATION` e `MAX_ACCOUNTS`. Um nome já usado ganha um número no fim: as contas nunca se juntam sozinhas.
- O backend precisa alcançar `github.com` e `api.github.com`. Se ele fica numa rede sem internet, ligue a saída que só fala com esses dois endereços: `COMPOSE_FILE=docker-compose.yml:docker-compose.isolado.yml` no `.env`. Requer Docker 28.
- Para tirar, apague as duas linhas. Antes, peça a quem só entra pelo GitHub que crie uma senha em **Conta**.

## AdSense na tela de login

O bloco de anúncio aparece somente na tela de login/cadastro. Para configurar,
adicione ao `.env` local os dados fornecidos pelo AdSense (não versione esse
arquivo):

```env
VITE_ADSENSE_CLIENT=ca-pub-SEU_ID
VITE_ADSENSE_LOGIN_SLOT=ID_DO_BLOCO
```

Depois reconstrua o frontend para aplicar as variáveis:

```bash
docker compose up -d --build frontend
```

Com o ID do cliente preenchido e o ID do bloco vazio, o script do AdSense é
carregado na tela de login para verificação do site, mas nenhum espaço de anúncio
é exibido. O banner aparece quando ambos os IDs estiverem configurados.

## Atualizar

Faça o [backup](#backup-e-restauração) antes e depois rode:

```bash
git pull
docker compose up -d --build
```

O banco se atualiza sozinho na subida. Se ela for interrompida no meio, nada fica pela metade: suba de novo.

### Da versão antiga para a nova tela

A versão com o olho amarelo muda o banco, e **não há volta sem o backup**. Contas, senhas, projetos e endereços dos mocks continuam valendo. O que você vai notar:

- Todos entram de novo uma vez.
- Se você usa proxy próprio, acrescente `client_max_body_size 12m`, como no exemplo acima.
- `/pedidos` e `/pedidos/` passam a ser a mesma rota, e um trecho como `:id` no caminho aceita qualquer valor.
- A resposta sai exatamente como foi escrita. Antes, JSON inválido virava erro 500.
- Quem chamava a API do Mockingbird por script precisa rever os endereços: eles mudaram.

Para voltar atrás, suba primeiro a versão antiga e só depois restaure o backup. Na ordem contrária, a versão nova converte o banco de novo.

```bash
git checkout f2a352e
docker compose up -d --build
docker compose stop backend
docker compose exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T postgres sh -c 'psql -q -U "$POSTGRES_USER" "$POSTGRES_DB"' < mockingbird.sql
docker compose start backend
```

O que foi criado depois do backup se perde.

Para atualizar de novo mais tarde, rode `git checkout main` antes do `git pull`.

## Backup e restauração

Os dados ficam no PostgreSQL. Para copiar:

```bash
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > mockingbird.sql
```

Para restaurar numa instalação nova, antes de criar contas:

```bash
docker compose stop backend
docker compose exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T postgres sh -c 'psql -q -U "$POSTGRES_USER" "$POSTGRES_DB"' < mockingbird.sql
docker compose start backend
```

O segundo comando apaga o banco atual. Já `docker compose down -v` apaga tudo: não use o `-v` se quiser manter os dados.

## Trocar a senha pelo servidor

Para quem esqueceu a senha e tem acesso ao servidor. Troque `SEU_USUARIO`:

```bash
read -rsp 'Senha nova (10 a 72 caracteres): ' s; echo
h=$(printf %s "$s" | docker compose exec -T backend node -e "process.stdin.once('data', d => console.log(require('bcrypt').hashSync(String(d), 10)))")
echo "UPDATE \"User\" SET password = '$h' WHERE login = 'SEU_USUARIO';" | docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"'
```

`UPDATE 1` quer dizer que deu certo; `UPDATE 0`, que o usuário não existe.

## Problemas comuns

| O que aparece | O que fazer |
|---|---|
| `port is already allocated` | Mude `PORTA` no `.env` e suba de novo. |
| `JWT_SECRET is still the example value` | Ponha no `.env` o resultado de `openssl rand -hex 32`. |
| `Origin not allowed` | `ORIGEM` (ou `ALLOWED_ORIGINS`) não é o endereço aberto no navegador. |
| `Registration is closed` | Ponha `ALLOW_REGISTRATION=true` e rode `docker compose up -d`. |
| `Request Entity Too Large` ou falha ao importar arquivo grande | Falta `client_max_body_size 12m` no seu proxy. |
| `GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be set together` | Preencha os dois, ou apague os dois. |
| O GitHub diz que o `redirect_uri` não confere | O endereço cadastrado lá precisa ser o do site, com `/api/auth/github/callback` no fim. |
| Entrar com GitHub volta com erro | Veja `docker compose logs backend`: o backend pode estar sem saída para o GitHub. |
| Esqueci a senha | Entre pelo GitHub, se a conta estiver conectada, ou veja [trocar a senha pelo servidor](#trocar-a-senha-pelo-servidor). |
| `network ... not found` | Você está no modo com proxy: confira `PROXY_NETWORK`. |
| Outra coisa | Veja `docker compose logs -f`. |

Para parar: `docker compose down`. Seus dados continuam guardados.
