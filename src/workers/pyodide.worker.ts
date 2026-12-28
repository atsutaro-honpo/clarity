import { createPyodideWorkerSession } from '../engine/core/script/pyodideWorkerHandler';
import type { PythonWorkerRequest } from '../engine/core/script/pyodideWorkerProtocol';

const session = createPyodideWorkerSession();

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<PythonWorkerRequest>) => void) | null;
  postMessage: (msg: unknown) => void;
};

workerScope.onmessage = (ev: MessageEvent<PythonWorkerRequest>) => {
  const req = ev.data;
  if (!req || typeof req.id !== 'number') return;
  void session.handleRequest(req).then((resp) => {
    workerScope.postMessage(resp);
  });
};
