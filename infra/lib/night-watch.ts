/* The confirmation run for one warned field on one evening.

   Speak ─▶ warning? ── heads-up ─▶ HeadsUp ─────────────────────────────▶ Close
                    └── call ─▶ Call (wait) ─▶ Answered? ── done ────────▶ Close
                                  │ timeout       ▲     └── otherwise ─▶ TellNeighbour ─▶ Close
                                  ▼               │
                                Remind (wait) ────┘ timeout ─▶ TellNeighbour

   Both waits last `wait_seconds` from the run's input: 3600 live, 60 for practice.
   A failed voice still sends the words; any other failure still closes the night. */

import { Duration } from 'aws-cdk-lib'
import type { IFunction } from 'aws-cdk-lib/aws-lambda'
import * as sfn from 'aws-cdk-lib/aws-stepfunctions'
import * as tasks from 'aws-cdk-lib/aws-stepfunctions-tasks'
import { Construct } from 'constructs'

const night = { pk: sfn.JsonPath.stringAt('$.pk'), sk: sfn.JsonPath.stringAt('$.sk') }

export function nightWatch(parent: Construct, speak: IFunction, send: IFunction, name: string) {
  const scope = new Construct(parent, 'NightWatchSteps') // state names may repeat function names
  const step = (id: string, which: string) =>
    new tasks.LambdaInvoke(scope, id, {
      lambdaFunction: send,
      payload: sfn.TaskInput.fromObject({ step: which, ...night }),
      resultPath: sfn.JsonPath.DISCARD,
    })
  const waitFor = (id: string, which: string) =>
    new tasks.LambdaInvoke(scope, id, {
      lambdaFunction: send,
      integrationPattern: sfn.IntegrationPattern.WAIT_FOR_TASK_TOKEN,
      payload: sfn.TaskInput.fromObject({ step: which, ...night, token: sfn.JsonPath.taskToken }),
      taskTimeout: sfn.Timeout.at('$.wait_seconds'),
      resultPath: '$.reply',
    })
  const timedOut = { errors: [sfn.Errors.TIMEOUT], resultPath: '$.timedOut' }
  const failed = { errors: [sfn.Errors.ALL], resultPath: '$.failed' }

  const close = step('Close', 'close')
  close.next(new sfn.Succeed(scope, 'Closed'))
  const neighbour = step('TellNeighbour', 'neighbour')
  neighbour.next(close)
  const answered = new sfn.Choice(scope, 'Answered?')
    .when(sfn.Condition.stringEquals('$.reply.answer', 'done'), close)
    .otherwise(neighbour)
  const remind = waitFor('Remind', 'remind')
  remind.addCatch(neighbour, timedOut)
  remind.next(answered)
  const call = waitFor('Call', 'call')
  call.addCatch(remind, timedOut)
  call.next(answered)
  const headsUp = step('HeadsUp', 'call')
  headsUp.next(close)

  const route = new sfn.Choice(scope, 'Warning or heads-up?')
    .when(sfn.Condition.stringEquals('$.kind', 'heads_up'), headsUp)
    .otherwise(call)
  const voice = new tasks.LambdaInvoke(scope, 'Speak', {
    lambdaFunction: speak,
    payload: sfn.TaskInput.fromObject(night),
    resultPath: sfn.JsonPath.DISCARD,
  })
  voice.addCatch(route, failed)
  for (const task of [call, remind, neighbour, headsUp]) task.addCatch(close, failed)

  return new sfn.StateMachine(parent, 'NightWatch', {
    stateMachineName: name,
    stateMachineType: sfn.StateMachineType.STANDARD,
    definitionBody: sfn.DefinitionBody.fromChainable(voice.next(route)),
    timeout: Duration.hours(4),
    tracingEnabled: true,
  })
}
