import { FaceLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import type { FaceResult } from './gates';
import { isTaskFile } from './model';

/**
 * The face detector for the Skin check: Google's MediaPipe Face Landmarker (Apache-2.0), run on the phone.
 * Its WebAssembly runtime ships with the app as hashed assets, and the model is served from this site at
 * models/face_landmarker.task, so no request leaves the app's own origin. The service worker keeps both
 * after first use, for offline checks. Loaded only when the Skin check opens.
 */
export const MODEL_PATH = `${import.meta.env.BASE_URL}models/face_landmarker.task`;

export interface FaceSource {
  detect(video: HTMLVideoElement, at: number): FaceResult | null;
  close(): void;
  /** How the detector was made, for the spike's measures. */
  info: { kind: 'mediapipe' | 'test'; loadMs: number; delegate?: string };
}

/** Tests put a stand-in detector here before the page loads; the app never sets it. */
declare global {
  interface Window { __miFakeFace?: (video: HTMLVideoElement) => FaceResult | null }
}

export class ModelMissing extends Error {}

export async function openFace(): Promise<FaceSource> {
  const t0 = performance.now();
  const fake = window.__miFakeFace;
  if (fake) return { detect: (v) => fake(v), close: () => {}, info: { kind: 'test', loadMs: 0 } };
  const res = await fetch(MODEL_PATH).catch(() => null);
  if (!res || !res.ok) throw new ModelMissing(`The face model is not on this site yet (${MODEL_PATH}).`);
  const model = new Uint8Array(await res.arrayBuffer());
  if (!isTaskFile(model)) throw new ModelMissing(`No face model at ${MODEL_PATH}.`);
  const make = (delegate: 'GPU' | 'CPU') =>
    FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetBuffer: model, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true
    });
  let delegate = 'GPU';
  const lm = await make('GPU').catch(() => { delegate = 'CPU'; return make('CPU'); });
  const loadMs = Math.round(performance.now() - t0);
  return {
    info: { kind: 'mediapipe', loadMs, delegate },
    close: () => lm.close(),
    detect(video, at) {
      const r = lm.detectForVideo(video, at);
      const landmarks = r.faceLandmarks[0];
      if (!landmarks) return null;
      const blend: Record<string, number> = {};
      for (const c of r.faceBlendshapes[0]?.categories ?? []) blend[c.categoryName] = c.score;
      const m = r.facialTransformationMatrixes?.[0]?.data;
      return { landmarks, blendshapes: blend, ...(m ? { matrix: Array.from(m) } : {}) };
    }
  };
}
