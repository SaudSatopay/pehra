/* cdk deploy -c botName=<bot username> [-c pollyRegion=<region>]
   The region is the one your AWS credentials point at; nothing here fixes it. */

import { App } from 'aws-cdk-lib'
import { PehraStack } from '../lib/pehra-stack.js'

const app = new App()
new PehraStack(app, 'Pehra', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
  botName: app.node.tryGetContext('botName'),
  pollyRegion: app.node.tryGetContext('pollyRegion'),
  devOrigin: app.node.tryGetContext('devOrigin'),
  description: 'Pehra: a frost-night watch for farmers',
})
