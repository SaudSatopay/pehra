import { App } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { beforeAll, describe, expect, test } from 'vitest'
import { PehraStack } from '../lib/pehra-stack.js'

let template: Template

beforeAll(() => {
  const app = new App()
  const stack = new PehraStack(app, 'PehraTest', {
    env: { account: '123456789012', region: 'ap-south-1' },
    botName: 'PehraTestBot',
  })
  template = Template.fromStack(stack)
})

type State = {
  Type: string
  Resource?: string
  TimeoutSecondsPath?: string
  Catch?: { ErrorEquals: string[]; Next: string }[]
  Parameters?: { Payload?: Record<string, unknown> }
  Next?: string
  Default?: string
  Choices?: { Next: string }[]
}

/** The state machine's definition, with every CloudFormation reference replaced by "X". */
function definition(): { StartAt: string; States: Record<string, State> } {
  const [machine] = Object.values(template.findResources('AWS::StepFunctions::StateMachine'))
  const body = machine.Properties.DefinitionString
  const text = typeof body === 'string'
    ? body
    : (body['Fn::Join'][1] as unknown[]).map((part) => (typeof part === 'string' ? part : 'X')).join('')
  return JSON.parse(text)
}

const waits = () =>
  Object.entries(definition().States).filter(([, state]) =>
    state.Resource?.endsWith(':states:::lambda:invoke.waitForTaskToken'))

describe('the confirmation run', () => {
  test('wait comes from input', () => {
    const found = waits()
    expect(found).toHaveLength(2)
    for (const [, state] of found) expect(state.TimeoutSecondsPath).toBe('$.wait_seconds')
  })

  test('state machine has two waits with timeout catch', () => {
    const states = definition().States
    const [[callName, call], [remindName, remind]] = waits().sort(([a], [b]) => a.localeCompare(b))
    expect([callName, remindName]).toEqual(['Call', 'Remind'])
    expect(call.Catch?.[0]).toMatchObject({ ErrorEquals: ['States.Timeout'], Next: 'Remind' })
    expect(remind.Catch?.[0]).toMatchObject({ ErrorEquals: ['States.Timeout'], Next: 'TellNeighbour' })
    expect(call.Parameters?.Payload).toMatchObject({ step: 'call', 'token.$': '$$.Task.Token' })
    expect(remind.Parameters?.Payload).toMatchObject({ step: 'remind', 'token.$': '$$.Task.Token' })
    expect(states.TellNeighbour.Next).toBe('Close')
  })

  test('a tap of done closes the night and anything else tells the neighbour', () => {
    const states = definition().States
    const answered = states['Answered?']
    expect(answered.Type).toBe('Choice')
    expect(answered.Choices?.[0].Next).toBe('Close')
    expect(answered.Default).toBe('TellNeighbour')
    expect(states.Call.Next).toBe('Answered?')
    expect(states.Remind.Next).toBe('Answered?')
  })

  test('a heads-up is spoken and sent once, with nothing to wait for', () => {
    const states = definition().States
    expect(definition().StartAt).toBe('Speak')
    expect(states.HeadsUp.Parameters?.Payload).toEqual({ step: 'call', 'pk.$': '$.pk', 'sk.$': '$.sk' })
    expect(states.HeadsUp.Next).toBe('Close')
  })

  test('a failed voice still sends the words, and any other failure closes the night', () => {
    const states = definition().States
    expect(states.Speak.Catch?.map((c) => c.Next)).toEqual(['Warning or heads-up?'])
    for (const name of ['Call', 'Remind', 'TellNeighbour', 'HeadsUp']) {
      expect(states[name].Catch?.at(-1)).toMatchObject({ ErrorEquals: ['States.ALL'], Next: 'Close' })
    }
  })
})

test('schedules use India time', () => {
  const schedules = Object.values(template.findResources('AWS::Scheduler::Schedule'))
    .map((s) => [s.Properties.ScheduleExpression, s.Properties.ScheduleExpressionTimezone])
    .sort()
  // 4:30 the evening watch; 5:00 a second try for any field still without a forecast,
  // before sunset; 8:30 the morning verdict.
  expect(schedules).toEqual([['cron(0 17 * * ? *)', 'Asia/Kolkata'], ['cron(30 16 * * ? *)', 'Asia/Kolkata'],
    ['cron(30 8 * * ? *)', 'Asia/Kolkata']])
})

test('table is on demand, with the listing index', () => {
  template.hasResourceProperties('AWS::DynamoDB::Table', {
    BillingMode: 'PAY_PER_REQUEST',
    KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }, { AttributeName: 'sk', KeyType: 'RANGE' }],
    GlobalSecondaryIndexes: [{
      IndexName: 'gsi1',
      KeySchema: [{ AttributeName: 'gsi1pk', KeyType: 'HASH' }, { AttributeName: 'gsi1sk', KeyType: 'RANGE' }],
    }],
  })
})

test('no function has wildcard iam', () => {
  // Actions AWS cannot scope to a resource, and so are granted on "*".
  const unscoped = new Set(['polly:SynthesizeSpeech', 'xray:PutTraceSegments', 'xray:PutTelemetryRecords',
    'xray:GetSamplingRules', 'xray:GetSamplingTargets'])
  const statements = Object.values(template.findResources('AWS::IAM::Policy'))
    .flatMap((policy) => policy.Properties.PolicyDocument.Statement)
  expect(statements.length).toBeGreaterThan(10)
  for (const statement of statements) {
    const actions: string[] = [statement.Action].flat()
    const resources = [statement.Resource].flat()
    for (const action of actions) expect(action === '*' || /^[a-z0-9-]+:\*$/.test(action), action).toBe(false)
    if (resources.includes('*')) for (const action of actions) expect(unscoped.has(action), action).toBe(true)
  }
})

test('seven python functions, each with its handler and Powertools', () => {
  const functions = Object.values(template.findResources('AWS::Lambda::Function'))
    .filter((f) => f.Properties.Runtime?.startsWith('python'))
  expect(functions.map((f) => f.Properties.Handler).sort()).toEqual([
    'handlers.api.handler', 'handlers.decide.handler', 'handlers.harvest.handler', 'handlers.send.handler',
    'handlers.speak.handler', 'handlers.verdict.handler', 'handlers.webhook.handler'])
  for (const f of functions) {
    expect(f.Properties.Runtime).toBe('python3.13')
    expect(f.Properties.Layers).toHaveLength(1)
    expect(f.Properties.TracingConfig).toEqual({ Mode: 'Active' })
    expect(Object.keys(f.Properties.Environment.Variables)).toEqual(
      expect.arrayContaining(['TABLE_NAME', 'BUCKET_NAME', 'SITE_URL', 'BOT_NAME']))
  }
})

test('the API serves the page routes and the Telegram webhook', () => {
  const keys = Object.values(template.findResources('AWS::ApiGatewayV2::Route'))
    .map((r) => r.Properties.RouteKey).sort()
  expect(keys).toEqual([
    'GET /proof', 'GET /register', 'GET /register/public', 'GET /tonight/{token}',
    'POST /fields', 'POST /telegram', 'POST /tonight/{token}/confirm', 'POST /tonight/{token}/morning'])
  template.hasResourceProperties('AWS::ApiGatewayV2::Api', {
    ProtocolType: 'HTTP',
    CorsConfiguration: { AllowHeaders: ['content-type', 'x-pehra-helper'] },
  })
})

test('the bucket is private and the secret makes its own helper key', () => {
  template.hasResourceProperties('AWS::S3::Bucket', {
    PublicAccessBlockConfiguration: {
      BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true,
    },
  })
  template.hasResourceProperties('AWS::SecretsManager::Secret', {
    GenerateSecretString: { GenerateStringKey: 'helper_key' },
  })
})

test('the site may download a voice note to keep it for when there is no network', () => {
  const [bucket] = Object.values(template.findResources('AWS::S3::Bucket'))
  const rules = bucket.Properties.CorsConfiguration.CorsRules as { AllowedMethods: string[]; AllowedOrigins: unknown[] }[]
  expect(rules).toHaveLength(1)
  expect(rules[0].AllowedMethods).toEqual(['GET'])
  expect(JSON.stringify(rules[0].AllowedOrigins)).toContain('http://localhost:5173')
  expect(JSON.stringify(rules[0].AllowedOrigins)).toContain('https://main.')
})

test('the outputs a deploy script needs', () => {
  expect(Object.keys(template.toJSON().Outputs).sort()).toEqual(
    ['ApiUrl', 'BucketName', 'SecretArn', 'SiteAppId', 'SiteUrl', 'StateMachineArn', 'TableName'])
})

test('the web app is hosted on Amplify', () => {
  template.hasResourceProperties('AWS::Amplify::App', { Platform: 'WEB' })
  template.hasResourceProperties('AWS::Amplify::Branch', { BranchName: 'main', Stage: 'PRODUCTION' })
})

test('a function told where the secret is may read it', () => {
  // world.from_environment reads the secret whenever SECRET_ARN is set, so a function
  // given the name without the right would fail on every call.
  const policies = Object.values(template.findResources('AWS::IAM::Policy'))
  const actionsOf = (role: string) => policies
    .filter((p) => (p.Properties.Roles as { Ref: string }[]).some((r) => r.Ref === role))
    .flatMap((p) => p.Properties.PolicyDocument.Statement)
    .flatMap((s: { Action: string | string[] }) => [s.Action].flat())
  const functions = Object.values(template.findResources('AWS::Lambda::Function'))
    .filter((f) => f.Properties.Runtime?.startsWith('python'))
  const told = functions.filter((f) => 'SECRET_ARN' in f.Properties.Environment.Variables)
  expect(told.length).toBe(4)
  for (const f of functions) {
    const role = f.Properties.Role['Fn::GetAtt'][0] as string
    const hasName = 'SECRET_ARN' in f.Properties.Environment.Variables
    expect(actionsOf(role).includes('secretsmanager:GetSecretValue'), f.Properties.Handler).toBe(hasName)
  }
})
