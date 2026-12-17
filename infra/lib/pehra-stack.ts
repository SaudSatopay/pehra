/* Pehra on AWS, in one stack. See docs/design.md section 8. */

import { ArnFormat, CfnOutput, Duration, RemovalPolicy, Stack, TimeZone } from 'aws-cdk-lib'
import type { StackProps } from 'aws-cdk-lib'
import * as amplify from 'aws-cdk-lib/aws-amplify'
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as s3 from 'aws-cdk-lib/aws-s3'
import { Schedule, ScheduleExpression, ScheduleTargetInput } from 'aws-cdk-lib/aws-scheduler'
import { LambdaInvoke as ScheduledInvoke } from 'aws-cdk-lib/aws-scheduler-targets'
import * as secrets from 'aws-cdk-lib/aws-secretsmanager'
import * as ssm from 'aws-cdk-lib/aws-ssm'
import type { Construct } from 'constructs'
import { lambdaBundle } from './bundle.js'
import { nightWatch } from './night-watch.js'

export interface PehraProps extends StackProps {
  /** The Telegram bot's username, without the @. */
  botName?: string
  /** A region where Polly has Kajal's neural voice, if not this one. */
  pollyRegion?: string
  /** Where the web app runs while it is being built. */
  devOrigin?: string
}

const POWERTOOLS = '/aws/service/powertools/python/x86_64/python3.13/latest'
const PAGE_ROUTES: [apigw.HttpMethod, string][] = [
  [apigw.HttpMethod.GET, '/tonight/{token}'],
  [apigw.HttpMethod.POST, '/tonight/{token}/confirm'],
  [apigw.HttpMethod.POST, '/tonight/{token}/morning'],
  [apigw.HttpMethod.POST, '/fields'],
  [apigw.HttpMethod.GET, '/register'],
  [apigw.HttpMethod.GET, '/register/public'],
  [apigw.HttpMethod.GET, '/proof'],
]

export class PehraStack extends Stack {
  constructor(scope: Construct, id: string, props: PehraProps = {}) {
    super(scope, id, props)

    const table = new dynamodb.Table(this, 'Table', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY,
    })
    table.addGlobalSecondaryIndex({
      indexName: 'gsi1',
      partitionKey: { name: 'gsi1pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'gsi1sk', type: dynamodb.AttributeType.STRING },
    })

    const bucket = new s3.Bucket(this, 'Bucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    })

    // The Telegram token is put in by scripts/connect_telegram.py, never by this code.
    const secret = new secrets.Secret(this, 'Secret', {
      description: 'Pehra: Telegram token, webhook secret and the helper key',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ telegram_token: '', webhook_secret: '' }),
        generateStringKey: 'helper_key',
        excludePunctuation: true,
        passwordLength: 32,
      },
    })

    const site = new amplify.CfnApp(this, 'Site', { name: 'pehra', platform: 'WEB' })
    new amplify.CfnBranch(this, 'SiteBranch', { appId: site.attrAppId, branchName: 'main', stage: 'PRODUCTION' })
    const siteUrl = `https://main.${site.attrDefaultDomain}`
    const devOrigin = props.devOrigin ?? 'http://localhost:5173'
    // The farmer's page downloads tonight's voice note (by its signed link) to keep it on the
    // phone for when there is no network.
    bucket.addCorsRule({ allowedMethods: [s3.HttpMethods.GET], allowedOrigins: [siteUrl, devOrigin], maxAge: 3600 })

    const machineName = `${this.stackName}-NightWatch`
    const machineArn = this.formatArn({
      service: 'states', resource: 'stateMachine', resourceName: machineName,
      arnFormat: ArnFormat.COLON_RESOURCE_NAME,
    })

    const code = lambda.Code.fromAsset(lambdaBundle())
    const layer = lambda.LayerVersion.fromLayerVersionArn(this, 'Powertools',
      ssm.StringParameter.valueForStringParameter(this, POWERTOOLS))
    const environment: Record<string, string> = {
      TABLE_NAME: table.tableName,
      BUCKET_NAME: bucket.bucketName,
      SITE_URL: siteUrl,
      BOT_NAME: props.botName ?? '',
      POWERTOOLS_SERVICE_NAME: 'pehra',
      ...(props.pollyRegion ? { POLLY_REGION: props.pollyRegion } : {}),
    }
    const fn = (name: string, seconds: number, extra: Record<string, string> = {}) =>
      new lambda.Function(this, name, {
        runtime: lambda.Runtime.PYTHON_3_13,
        architecture: lambda.Architecture.X86_64,
        handler: `handlers.${name.toLowerCase()}.handler`,
        code,
        layers: [layer],
        memorySize: 512,
        timeout: Duration.seconds(seconds),
        tracing: lambda.Tracing.ACTIVE,
        environment: { ...environment, ...extra },
        logGroup: new logs.LogGroup(this, `${name}Logs`, {
          retention: logs.RetentionDays.ONE_MONTH,
          removalPolicy: RemovalPolicy.DESTROY,
        }),
      })
    // Only the functions that talk to Telegram or check the helper key are told where the
    // secret is, and each of them may read it: world.from_environment reads it when told.
    const withSecret = { SECRET_ARN: secret.secretArn }
    const speakAloud = new iam.PolicyStatement({ actions: ['polly:SynthesizeSpeech'], resources: ['*'] })
    const answerRuns = new iam.PolicyStatement({ actions: ['states:SendTaskSuccess'], resources: [machineArn] })

    const speak = fn('Speak', 60)
    table.grantReadWriteData(speak)
    bucket.grantReadWrite(speak)
    speak.addToRolePolicy(speakAloud)

    const send = fn('Send', 30, withSecret)
    table.grantReadWriteData(send)
    bucket.grantRead(send)
    secret.grantRead(send)
    send.addToRolePolicy(answerRuns)

    const machine = nightWatch(this, speak, send, machineName)
    const withMachine = { STATE_MACHINE_ARN: machineArn }

    const decide = fn('Decide', 120, withMachine)
    table.grantReadWriteData(decide)
    bucket.grantRead(decide)
    machine.grantStartExecution(decide)

    const harvest = fn('Harvest', 120, { DECIDE_FUNCTION: decide.functionName })
    table.grantReadData(harvest)
    bucket.grantPut(harvest)
    decide.grantInvoke(harvest)

    const webhook = fn('Webhook', 30, { ...withMachine, ...withSecret })
    table.grantReadWriteData(webhook)
    bucket.grantRead(webhook)
    secret.grantRead(webhook)
    machine.grantStartExecution(webhook)
    webhook.addToRolePolicy(answerRuns)

    const api = fn('Api', 15, withSecret)
    table.grantReadWriteData(api)
    bucket.grantRead(api)
    secret.grantRead(api)
    api.addToRolePolicy(answerRuns)

    const verdict = fn('Verdict', 120, withSecret)
    table.grantReadWriteData(verdict)
    bucket.grantReadWrite(verdict)
    secret.grantRead(verdict)
    verdict.addToRolePolicy(speakAloud)

    const http = new apigw.HttpApi(this, 'Http', {
      corsPreflight: {
        allowOrigins: [siteUrl, devOrigin],
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST],
        allowHeaders: ['content-type', 'x-pehra-helper'],
        maxAge: Duration.hours(1),
      },
    })
    const pages = new HttpLambdaIntegration('PageIntegration', api)
    for (const [method, path] of PAGE_ROUTES) http.addRoutes({ path, methods: [method], integration: pages })
    http.addRoutes({
      path: '/telegram',
      methods: [apigw.HttpMethod.POST],
      integration: new HttpLambdaIntegration('TelegramIntegration', webhook),
    })
    const stage = http.defaultStage?.node.defaultChild as apigw.CfnStage
    stage.defaultRouteSettings = { throttlingBurstLimit: 50, throttlingRateLimit: 20 }

    new Schedule(this, 'EveningWatch', {
      description: 'Every evening at 4:30 PM India time: read the forecast and decide',
      schedule: ScheduleExpression.cron({ minute: '30', hour: '16', timeZone: TimeZone.ASIA_KOLKATA }),
      target: new ScheduledInvoke(harvest, { input: ScheduleTargetInput.fromObject({ source: 'evening-watch' }) }),
    })
    new Schedule(this, 'EveningRetry', {
      description: 'At 5:00 PM India time, before sunset: fetch what 4:30 could not, and decide those fields',
      schedule: ScheduleExpression.cron({ minute: '0', hour: '17', timeZone: TimeZone.ASIA_KOLKATA }),
      target: new ScheduledInvoke(harvest, { input: ScheduleTargetInput.fromObject({ source: 'evening-retry' }) }),
    })
    new Schedule(this, 'MorningVerdict', {
      description: 'Every morning at 8:30 AM India time: grade last night and ask whether frost fell',
      schedule: ScheduleExpression.cron({ minute: '30', hour: '8', timeZone: TimeZone.ASIA_KOLKATA }),
      target: new ScheduledInvoke(verdict, { input: ScheduleTargetInput.fromObject({ source: 'morning-verdict' }) }),
    })

    new CfnOutput(this, 'ApiUrl', { value: http.apiEndpoint })
    new CfnOutput(this, 'SiteUrl', { value: siteUrl })
    new CfnOutput(this, 'SiteAppId', { value: site.attrAppId })
    new CfnOutput(this, 'TableName', { value: table.tableName })
    new CfnOutput(this, 'BucketName', { value: bucket.bucketName })
    new CfnOutput(this, 'SecretArn', { value: secret.secretArn })
    new CfnOutput(this, 'StateMachineArn', { value: machine.stateMachineArn })
  }
}
