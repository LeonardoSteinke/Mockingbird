import { Worker, type WorkerOptions } from 'node:worker_threads';
import { ApiError } from '../errors.js';
import type { ParsedImport } from './parse.js';
import type { WorkerAnswer } from './worker.js';

const TIMEOUT_MS = 20_000;
const MEMORY = { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 };

const options = (content: string): WorkerOptions => ({ workerData: content, resourceLimits: MEMORY });

function startWorker(content: string): Worker {
  if (!import.meta.url.endsWith('.ts')) return new Worker(new URL('./worker.js', import.meta.url), options(content));
  // Em desenvolvimento e nos testes o arquivo é TypeScript, e o tsx não entra sozinho em outra thread
  const url = JSON.stringify(new URL('./worker.ts', import.meta.url).href);
  return new Worker(`import('tsx/esm/api').then(tsx => { tsx.register(); return import(${url}); })`, { ...options(content), eval: true });
}

const tooComplex = () => new ApiError('TOO_LARGE', 'The file is too complex', 'content');

function run(content: string): Promise<ParsedImport> {
  return new Promise((resolve, reject) => {
    const worker = startWorker(content);
    const timer = setTimeout(() => { reject(tooComplex()); void worker.terminate(); }, TIMEOUT_MS);
    worker.once('message', (answer: WorkerAnswer) => {
      if ('file' in answer) resolve(answer.file);
      else reject(new ApiError(answer.error.code, answer.error.message, 'content'));
    });
    worker.once('error', (error: NodeJS.ErrnoException) =>
      reject(error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? tooComplex() : error));
    worker.once('exit', () => { clearTimeout(timer); reject(new Error('Import worker stopped without an answer')); });
  });
}

let last: Promise<unknown> = Promise.resolve();

/**
 * Lê o arquivo em outra thread, com teto de memória e de tempo: um arquivo
 * hostil perde só a própria importação, e os mocks seguem respondendo. Uma por
 * vez, para o teto valer pelo servidor inteiro.
 */
export function readImport(content: string): Promise<ParsedImport> {
  const result = last.then(() => run(content));
  last = result.catch(() => {});
  return result;
}
