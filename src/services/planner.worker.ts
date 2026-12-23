import { makePlan } from '../engine/plan.ts'
import type { PlanInput } from '../model/schema.ts'

self.onmessage = (e: MessageEvent<{ id: number; input: PlanInput }>) => {
  try { self.postMessage({ id: e.data.id, plan: makePlan(e.data.input) }) } catch (err) { self.postMessage({ id: e.data.id, error: err instanceof Error ? err.message : String(err) }) }
}
