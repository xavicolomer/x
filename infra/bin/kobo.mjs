#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { KoboStack } from '../lib/kobo-stack.mjs';
import { KoboCertStack } from '../lib/kobo-cert-stack.mjs';

const app = new App();
const name = app.node.tryGetContext('stackName') || 'Kobo';
const account = process.env.CDK_DEFAULT_ACCOUNT;

// Kobo's own address, when it has one (`domain` in cdk.json, e.g. app.kobo.design), and the Route 53 zone it goes in
// (`zone`, e.g. kobo.design; the address itself when left out), which must already exist. CloudFront takes certificates
// only from us-east-1, so the certificate gets a small stack there, and the two deploy together (--all).
const domain = app.node.tryGetContext('domain') || '';
const zone = app.node.tryGetContext('zone') || domain;
const isName = s => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s);
if (domain && !(isName(domain) && isName(zone) && (domain === zone || domain.endsWith(`.${zone}`))))
  throw new Error(`domain "${domain}", zone "${zone}": the domain must be a name in the zone`);
const certificate = domain ? new KoboCertStack(app, `${name}Cert`, {
  env: { account, region: 'us-east-1' },
  crossRegionReferences: true,
  domain, zone,
  description: `Kobo: the certificate for ${domain} (CloudFront takes them only from us-east-1)`,
}).certificate : undefined;

new KoboStack(app, name, {
  env: { account, region: process.env.CDK_DEFAULT_REGION },
  crossRegionReferences: Boolean(domain),
  domain, zone, certificate,
  description: 'Kobo proof of concept: pay-per-use (CloudFront, S3, HTTP API, Lambda, DynamoDB on-demand, Cognito Lite)',
});
