import { runPhoneticPipeline, warmPipeline, type PipelineOptions } from '../lib/pipeline';
import type {
  EngineStatus,
  PipelineResult,
  SourceLanguageSelection,
  TargetReaderProfile,
} from '../lib/types';

export type PhoneticWorkerRequest =
  | {
      id: number;
      type: 'warm';
      lang: SourceLanguageSelection;
      profile?: TargetReaderProfile;
    }
  | {
      id: number;
      type: 'infer';
      text: string;
      lang: SourceLanguageSelection;
      options?: PipelineOptions;
    };

export type PhoneticWorkerResponse =
  | {
      id: number;
      type: 'status';
      patch: Partial<EngineStatus>;
    }
  | {
      id: number;
      type: 'warm_done';
    }
  | {
      id: number;
      type: 'infer_done';
      result: PipelineResult;
    }
  | {
      id: number;
      type: 'error';
      message: string;
    };

// Queue requests inside the worker so heavy WASM initialization never races
let queue: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<PhoneticWorkerRequest>) => {
  const msg = event.data;
  queue = queue.then(async () => {
    try {
      if (msg.type === 'warm') {
        await warmPipeline(
          msg.lang,
          (patch) => {
            self.postMessage({
              id: msg.id,
              type: 'status',
              patch,
            } satisfies PhoneticWorkerResponse);
          },
          msg.profile
        );
        self.postMessage({
          id: msg.id,
          type: 'warm_done',
        } satisfies PhoneticWorkerResponse);
        return;
      }

      if (msg.type === 'infer') {
        const result = await runPhoneticPipeline(msg.text, msg.lang, msg.options);
        self.postMessage({
          id: msg.id,
          type: 'infer_done',
          result,
        } satisfies PhoneticWorkerResponse);
      }
    } catch (err) {
      self.postMessage({
        id: msg.id,
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal memproses fonetik di worker.',
      } satisfies PhoneticWorkerResponse);
    }
  });
};
