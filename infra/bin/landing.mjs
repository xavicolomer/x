#!/usr/bin/env node
// The landing page's own CDK app, apart from the app's (bin/kobo.mjs), so deploying the page can't deploy the app:
//   npx cdk deploy -a "node bin/landing.mjs"        (or: npm run deploy:landing)
// The address is `zone` in cdk.json (kobo.design); its Route 53 zone must already exist.
import { App } from 'aws-cdk-lib';
import { KoboLandingStack } from '../lib/kobo-landing-stack.mjs';

const app = new App();
const domain = app.node.tryGetContext('landingDomain') || app.node.tryGetContext('zone');
if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain || '')) throw new Error('No address for the landing page: set "zone" in cdk.json, e.g. kobo.design');

new KoboLandingStack(app, 'KoboLanding', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
  domain,
  description: `Kobo's landing page at ${domain}: pay-per-use (S3, CloudFront, a free certificate, DNS records)`,
});
