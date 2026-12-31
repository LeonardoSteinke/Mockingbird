import { parentPort, workerData } from 'node:worker_threads';
import { ApiError } from '../errors.js';
import { parseImport, type ParsedImport } from './parse.js';

export type WorkerAnswer = { file: ParsedImport } | { error: { code: 'INVALID_IMPORT' | 'TOO_LARGE'; message: string } };

function answer(): WorkerAnswer {
  try {
    return { file: parseImport(workerData as string) };
  } catch (error) {
    if (error instanceof ApiError && (error.code === 'INVALID_IMPORT' || error.code === 'TOO_LARGE'))
      return { error: { code: error.code, message: error.message } };
    throw error;
  }
}

parentPort!.postMessage(answer());
