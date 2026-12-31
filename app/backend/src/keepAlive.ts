/**
 * Última barreira: um erro que escape de um pedido fica no log e não derruba os
 * mocks de todo mundo. Só depois de o servidor subir: falha na partida encerra.
 */
export function keepAlive() {
  process.on('uncaughtException', error => console.error('Unexpected error', error));
  process.on('unhandledRejection', error => console.error('Unexpected error', error));
}
