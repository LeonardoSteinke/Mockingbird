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

A linha do `sed` cria a chave das sessões e a senha do banco, e abre o cadastro. Se `openssl` ou `sed` não estiverem disponíveis, edite o `.env` à mão.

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

    proxy_http_version 1.1;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $client_proto;

    location /api/ {
        proxy_pass http://mockingbird-backend:3000/;   # a barra final tira o /api
        proxy_buffering off;                           # console ao vivo
        proxy_read_timeout 1h;
    }

    location / {
        proxy_pass http://mockingbird-frontend:80;
    }
}
```

O `$client_proto` guarda o protocolo que o visitante usou de verdade. Sem ele, atrás de outro proxy (Cloudflare Tunnel, por exemplo), o app acha que a conexão é insegura.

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

Faça o backup antes e depois rode:

```bash
git pull
docker compose up -d --build
```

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

## Problemas comuns

| O que aparece | O que fazer |
|---|---|
| `port is already allocated` | Mude `PORTA` no `.env` e suba de novo. |
| `CORS: origin not allowed` | `ORIGEM` (ou `ALLOWED_ORIGINS`) não é o endereço aberto no navegador. |
| `Registration is closed` | Ponha `ALLOW_REGISTRATION=true` e rode `docker compose up -d`. |
| `network ... not found` | Você está no modo com proxy: confira `PROXY_NETWORK`. |
| Outra coisa | Veja `docker compose logs -f`. |

Para parar: `docker compose down`. Seus dados continuam guardados.
