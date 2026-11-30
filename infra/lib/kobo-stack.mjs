/* Kobo on AWS, sized for proofs of concept: everything is pay per use, nothing runs or bills by the hour.
   CloudFront serves the app (S3), uploaded pictures and models (/_blob/*, S3) and the API (/api/*, HTTP API + Lambda),
   all from one address, so the browser needs no CORS for the API. DynamoDB is on-demand. Cognito Lite handles sign-in.
   The site can also have its own address (props.domain in the Route 53 zone props.zone, with props.certificate from
   kobo-cert-stack.mjs). */
import { Stack, Duration, RemovalPolicy, CfnOutput, Fn } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cf from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ROUTES } from '../lambda/api.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export class KoboStack extends Stack {
  constructor(scope, id, props) {
    super(scope, id, props);
    const ctx = (k, d) => this.node.tryGetContext(k) ?? d;
    // PoC default: `cdk destroy` removes everything, data included. Pass -c keepData=true to keep the table and uploads.
    const keep = String(ctx('keepData', 'false')) === 'true';
    const removal = keep ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // ----- data: one on-demand table -----
    const table = new dynamodb.Table(this, 'Table', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,      // no provisioned capacity: pay per read and write
      timeToLiveAttribute: 'expiresAt',                         // invites and old versions delete themselves, free of charge
      removalPolicy: removal,
    });
    table.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });

    // ----- files: the app, and uploaded pictures and 3D models -----
    const bucketProps = { blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, enforceSSL: true, removalPolicy: removal, autoDeleteObjects: !keep };
    const site = new s3.Bucket(this, 'Site', { ...bucketProps, removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true });
    const uploads = new s3.Bucket(this, 'Uploads', {
      ...bucketProps,
      // the browser posts files straight here with a short-lived signed policy from the API
      cors: [{ allowedMethods: [s3.HttpMethods.POST], allowedOrigins: ['*'], allowedHeaders: ['*'], maxAge: 3000 }],
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(1) }],
    });

    // ----- API: one small ARM Lambda behind an HTTP API (the cheaper API Gateway type) -----
    const fn = new NodejsFunction(this, 'ApiFn', {
      entry: join(here, '..', 'lambda', 'api.mjs'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      environment: { TABLE: table.tableName, BUCKET: uploads.bucketName },
      bundling: { minify: true, target: 'node22', sourceMap: false, externalModules: [] },   // bundle the SDK too: no surprises from the runtime's copy
      logGroup: new logs.LogGroup(this, 'ApiLogs', { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }),
    });
    table.grantReadWriteData(fn);
    uploads.grantPut(fn);

    const api = new apigw.HttpApi(this, 'Api', { createDefaultStage: false });
    new apigw.HttpStage(this, 'Stage', { httpApi: api, stageName: '$default', autoDeploy: true,
      throttle: { rateLimit: Number(ctx('rateLimit', 10)), burstLimit: Number(ctx('burstLimit', 20)) } });   // caps runaway costs

    // ----- delivery: CloudFront in front of everything (cheapest price class: Europe and North America) -----
    // With its own address (props.domain, e.g. app.kobo.design), CloudFront also answers there. CloudFront's own address keeps
    // working, sign-in included; browsers keep sign-ins and saved data per address, so the two don't share them.
    const siteDomain = props.domain || '';
    const apiDomain = Fn.select(2, Fn.split('/', api.apiEndpoint));
    const dist = new cf.Distribution(this, 'Cdn', {
      ...(siteDomain ? { domainNames: [siteDomain], certificate: props.certificate } : {}),
      priceClass: cf.PriceClass.PRICE_CLASS_100,
      defaultRootObject: 'index.html',
      httpVersion: cf.HttpVersion.HTTP2_AND_3,
      defaultBehavior: { origin: origins.S3BucketOrigin.withOriginAccessControl(site), viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cf.CachePolicy.CACHING_OPTIMIZED, compress: true },
      additionalBehaviors: {
        '/_blob/*': { origin: origins.S3BucketOrigin.withOriginAccessControl(uploads), viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cf.CachePolicy.CACHING_OPTIMIZED },          // uploads never change: their names are random ids
        '/api/*': { origin: new origins.HttpOrigin(apiDomain), viewerProtocolPolicy: cf.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cf.AllowedMethods.ALLOW_ALL, cachePolicy: cf.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cf.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER },
      },
    });
    const cdnUrl = `https://${dist.distributionDomainName}`;
    const siteUrl = siteDomain ? `https://${siteDomain}` : cdnUrl;
    if (siteDomain) {             // the address in DNS, pointing at CloudFront, in the zone registering the domain made
      const zone = route53.HostedZone.fromLookup(this, 'Zone', { domainName: props.zone || siteDomain });
      const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(dist));
      new route53.ARecord(this, 'SiteA', { zone, recordName: siteDomain, target });
      new route53.AaaaRecord(this, 'SiteAaaa', { zone, recordName: siteDomain, target });   // CloudFront answers on IPv6 too
    }

    // ----- sign-in: Cognito Lite (free allowance of monthly users), its hosted sign-in page, code flow with PKCE -----
    const pool = new cognito.UserPool(this, 'Users', {
      featurePlan: cognito.FeaturePlan.LITE,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { fullname: { required: false, mutable: true } },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: removal,
    });
    const domain = pool.addDomain('Login', { cognitoDomain: { domainPrefix: ctx('authDomainPrefix', `kobo-${this.account}`) } });
    const devOrigins = String(ctx('devOrigins', '')).split(',').filter(Boolean);       // e.g. -c devOrigins=http://localhost:8080
    const appUrls = [...new Set([siteUrl, cdnUrl, ...devOrigins])].map(o => `${o}/`);  // sign-in sends people back where they were
    // Google sign-in (googleSignIn in cdk.json): the Google provider is added by hand in the Cognito console, so its secret
    // stays out of the code and the templates (infra/README.md, "Google sign-in"). The client only lists it, and Cognito's
    // sign-in page then offers Google next to the email form. Listing it here matters: a client updated without it drops it.
    const google = String(ctx('googleSignIn', 'false')) === 'true';
    const client = pool.addClient('Web', {
      generateSecret: false,
      preventUserExistenceErrors: true,
      authFlows: { userSrp: true },
      oAuth: { flows: { authorizationCodeGrant: true }, scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: appUrls, logoutUrls: appUrls },
      supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.COGNITO, ...(google ? [cognito.UserPoolClientIdentityProvider.GOOGLE] : [])],
      idTokenValidity: Duration.hours(1), accessTokenValidity: Duration.hours(1), refreshTokenValidity: Duration.days(30),
    });
    new cognito.CfnUserPoolGroup(this, 'Admins', { userPoolId: pool.userPoolId, groupName: 'admins', description: 'Can take any home out of Explore' });
    new cognito.CfnUserPoolGroup(this, 'Vendors', { userPoolId: pool.userPoolId, groupName: 'vendors', description: 'Can list products and sell pieces (a paid account)' });

    // ----- routes: public reads, signed-in writes -----
    const integration = new HttpLambdaIntegration('ApiIntegration', fn);
    const authorizer = new HttpJwtAuthorizer('Jwt', `https://cognito-idp.${this.region}.amazonaws.com/${pool.userPoolId}`, { jwtAudience: [client.userPoolClientId] });
    // the API's own list (lambda/api.mjs, ROUTES), so the two can't drift apart; signed-in ones go through Cognito
    for (const [method, path, auth] of ROUTES) api.addRoutes({ path, methods: [apigw.HttpMethod[method]], integration, ...(auth ? { authorizer } : {}) });

    // ----- the app itself, plus the config it reads to find the API and sign-in -----
    new s3deploy.BucketDeployment(this, 'DeploySite', {
      destinationBucket: site,
      sources: [s3deploy.Source.asset(join(here, '..', '..', 'dist', 'web')),
        s3deploy.Source.jsonData('config.json', { apiBase: '/api', region: this.region, userPoolId: pool.userPoolId, clientId: client.userPoolClientId, authDomain: domain.baseUrl(),
          // Google Analytics 4's measurement id (gaId in cdk.json): the app asks before loading it, and without one it never does
          ...(/^G-[A-Z0-9]{4,16}$/.test(String(ctx('gaId', ''))) ? { gaId: String(ctx('gaId', '')) } : {}) })],
      distribution: dist, distributionPaths: ['/*'],
    });

    // ----- optional: an email when spending passes a small monthly amount (budgets themselves are free) -----
    const budgetEmail = ctx('budgetEmail', '');
    if (budgetEmail) new budgets.CfnBudget(this, 'Budget', {
      budget: { budgetName: 'kobo-poc', budgetType: 'COST', timeUnit: 'MONTHLY', budgetLimit: { amount: Number(ctx('budgetUsd', 5)), unit: 'USD' } },
      notificationsWithSubscribers: [50, 100].map(threshold => ({
        notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold, thresholdType: 'PERCENTAGE' },
        subscribers: [{ subscriptionType: 'EMAIL', address: budgetEmail }] })),
    });

    new CfnOutput(this, 'SiteUrl', { value: siteUrl, description: 'Open Kobo here' });
    if (siteDomain) new CfnOutput(this, 'CdnUrl', { value: cdnUrl, description: "CloudFront's own address, which keeps working" });
    new CfnOutput(this, 'UserPoolId', { value: pool.userPoolId, description: 'Add yourself to its "admins" group to moderate Explore' });
    new CfnOutput(this, 'SignInUrl', { value: domain.baseUrl() });
  }
}
