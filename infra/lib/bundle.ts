/* The Lambda bundle: the engine and the handlers, nothing else. Both are pure Python
   with no packages of their own; boto3 comes with the runtime, Powertools as a layer. */

import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const REPO = resolve(import.meta.dirname, '..', '..')

export function lambdaBundle(target = join(REPO, 'infra', '.build', 'lambda')): string {
  rmSync(target, { recursive: true, force: true })
  mkdirSync(target, { recursive: true })
  const keep = (path: string) => basename(path) !== '__pycache__' && !path.endsWith('.pyc')
  for (const [from, to] of [
    [join(REPO, 'engine', 'src', 'pehra'), 'pehra'],
    [join(REPO, 'backend', 'handlers'), 'handlers'],
  ]) {
    if (!existsSync(from)) throw new Error(`the Lambda bundle needs ${from}`)
    cpSync(from, join(target, to), { recursive: true, filter: keep })
  }
  return target
}
