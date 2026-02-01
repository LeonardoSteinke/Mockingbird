# Mockingbird

Mockingbird é um simulador dinâmico de API desenvolvido como um monorepo Node.js. O projeto permite que usuários cadastrem diversos endpoints e elaborem mocks para respostas, além de alterar dinamicamente o status de resposta vindo do servidor. Isso facilita o desenvolvimento e teste de aplicações que dependem de APIs externas, simulando comportamentos variados sem necessidade de um servidor real.

## Funcionalidades

- **Cadastro de Endpoints**: Adicione e configure múltiplos endpoints personalizados.
- **Mocks Dinâmicos**: Crie respostas mockadas para simular diferentes cenários.
- **Alteração de Status**: Modifique dinamicamente o código de status HTTP das respostas.
- **Interface Web**: Frontend em React com Tailwind CSS para gerenciamento visual.
- **Backend Robusto**: Servidor Node.js com TypeScript para processamento das simulações.

## Instalação

Execute o comando abaixo para instalar todas as dependências:

```bash
npm install
```

## Execução

Para executar tanto o frontend quanto o backend simultaneamente, use:

```bash
npm run dev
```

Isso iniciará o frontend em uma porta (geralmente 5173) e o backend em outra (geralmente 3000).

### Apenas Frontend

Para executar apenas o frontend:

```bash
npm run --workspace=frontend dev
```

### Apenas Backend

Para executar apenas o backend:

```bash
npm run --workspace=backend dev
```

## Testes

O backend inclui testes automatizados com Jest. Para executá-los:

```bash
npm run --workspace=backend test
```

## Estrutura do Projeto

- `app/frontend/`: Aplicação React com Vite e Tailwind CSS.
- `app/backend/`: Servidor Node.js com TypeScript e Express.