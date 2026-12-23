import { makePlan } from '../engine/plan.ts'
import { makeRota, type RotaInput } from '../engine/rota.ts'
import { checkCloset } from '../engine/check.ts'
import { CHECK_IDEAS, CHECK_OCCASIONS, CHECK_WEATHER } from '../data/check.ts'
import { parseTypedLine, typedToGarment } from '../model/typed.ts'
import type { Garment, PlanInput, Profile } from '../model/schema.ts'

export type Job = { rota: RotaInput } | { plan: PlanInput } | { check: { closet: Garment[]; profile: Profile } }
const run = (job: Job) => ('rota' in job ? makeRota(job.rota) : 'plan' in job ? makePlan(job.plan) : checkCloset(job.check.closet, job.check.profile, CHECK_OCCASIONS, CHECK_WEATHER, CHECK_IDEAS.map((l, i) => typedToGarment(parseTypedLine(l), `idea-${i}`, '')!)))

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  try { self.postMessage({ id: e.data.id, result: run(e.data.job) }) } catch (err) { self.postMessage({ id: e.data.id, error: err instanceof Error ? err.message : String(err) }) }
}
